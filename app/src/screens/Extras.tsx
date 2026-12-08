import React, { useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { collection, deleteDoc, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { ALERT_RED, AlertModal, Avatar, Btn, Card, Chip, DateField, Empty, Icon, Sheet, TextField, useT } from '../ui';
import { Member, Network, Schedule, Unav, fmtDate, funcs, overlap, todayStr } from '../data';
import { ScheduleCard } from './Escalas';
import { addDays, alarm, canInstall, confirmar, downloadIcs, netColor, promptInstall, writeSeen } from '../extra';

/* ---------- Indisponibilidades (um dia, período ou toda semana) ---------- */
const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function Indisp(c: any) {
  const t = useT();
  const [who, setWho] = useState('');
  const [mode, setMode] = useState<'dia' | 'periodo' | 'semana'>('dia');
  const [d1, setD1] = useState(todayStr());
  const [d2, setD2] = useState(todayStr());
  const [wd, setWd] = useState<number[]>([]);
  const [weeks, setWeeks] = useState(12);
  const [timed, setTimed] = useState(false);
  const [st, setSt] = useState('18:00');
  const [en, setEn] = useState('21:00');
  const [why, setWhy] = useState('');
  const [err, setErr] = useState('');
  const [alertOpen, setAlertOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const target: Member | undefined = c.isAdmin ? c.members.find((m: Member) => m.id === who) || c.me : c.me;
  const today = todayStr();

  const dates = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d1)) return [];
    if (mode === 'dia') return [d1];
    if (mode === 'periodo') { const out: string[] = []; for (let i = 0; i < 62; i++) { const d = addDays(d1, i); if (d > d2) break; out.push(d); } return out; }
    const out: string[] = [];
    for (let i = 0; i < weeks * 7; i++) { const d = addDays(d1, i); if (wd.includes(new Date(d + 'T12:00:00').getDay())) out.push(d); }
    return out;
  }, [mode, d1, d2, wd, weeks]);

  const win = timed ? { start: st, end: en } : { start: '00:00', end: '23:59' };
  const affected = target ? c.schedules.filter((s: Schedule) => dates.includes(s.date) && (s.memberIds || []).includes(target.id) && overlap(win, s)) : [];

  const doAdd = async () => {
    if (!target || !dates.length) return;
    setBusy(true);
    try {
      const col = collection(db, 'ministries', c.ministry.id, 'unavailability');
      const group = dates.length > 1 ? doc(col).id : '';
      for (let i = 0; i < dates.length; i += 400) {
        const b = writeBatch(db);
        dates.slice(i, i + 400).forEach((d) => b.set(doc(col), { memberId: target.id, date: d, reason: why.trim(), createdBy: c.user.uid, createdAt: serverTimestamp(), ...(timed ? { start: st, end: en } : {}), ...(group ? { groupId: group } : {}) }));
        await b.commit();
      }
      setWhy(''); setAlertOpen(false); setErr('');
    } catch (e: any) { setErr(e.code === 'permission-denied' ? 'Sem permissão.' : 'Não foi possível salvar.'); }
    finally { setBusy(false); }
  };
  const add = () => {
    setErr('');
    if (!target) { setErr('Seu cadastro ainda não está ligado a este ministério.'); return; }
    if (!dates.length) { setErr(mode === 'semana' ? 'Escolha ao menos um dia da semana.' : 'Confira as datas.'); return; }
    if (timed && st >= en) { setErr('O horário final precisa ser depois do inicial.'); return; }
    if (affected.length) { alarm(); setAlertOpen(true); } else doAdd();
  };

  const mine = (c.unavs as Unav[]).filter((u) => (c.isAdmin || u.memberId === c.me?.id) && u.date >= today);
  const groups: Record<string, Unav[]> = {};
  mine.forEach((u) => { (groups[u.groupId || u.id] = groups[u.groupId || u.id] || []).push(u); });
  const rows = Object.values(groups).map((g) => g.sort((a, b) => a.date.localeCompare(b.date))).sort((a, b) => a[0].date.localeCompare(b[0].date));
  const removeGroup = async (g: Unav[]) => {
    if (!confirmar(g.length > 1 ? `Remover as ${g.length} datas desta série?` : 'Remover esta indisponibilidade?')) return;
    for (let i = 0; i < g.length; i += 400) { const b = writeBatch(db); g.slice(i, i + 400).forEach((u) => b.delete(doc(db, 'ministries', c.ministry.id, 'unavailability', u.id))); await b.commit().catch(() => {}); }
  };

  return (
    <View>
      <Card>
        <Text style={{ color: t.mut, marginBottom: 10, fontSize: 13 }}>Informe quando a pessoa não pode servir. Quem monta a escala é avisado se tentar escalá-la nesses dias.</Text>
        {c.isAdmin && (
          <View style={{ marginBottom: 8 }}>
            <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Quem</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{c.members.map((m: Member) => <Chip key={m.id} text={m.name} on={target?.id === m.id} onPress={() => setWho(m.id)} />)}</View>
          </View>
        )}
        <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Tipo</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
          <Chip icon="today-outline" text="Um dia" on={mode === 'dia'} onPress={() => setMode('dia')} />
          <Chip icon="calendar-outline" text="Período" on={mode === 'periodo'} onPress={() => setMode('periodo')} />
          <Chip icon="repeat-outline" text="Toda semana" on={mode === 'semana'} onPress={() => setMode('semana')} />
        </View>
        <DateField label={mode === 'dia' ? 'Data' : mode === 'periodo' ? 'De' : 'A partir de'} value={d1} onChange={setD1} />
        {mode === 'periodo' && <DateField label="Até (máx. 62 dias)" value={d2} onChange={setD2} />}
        {mode === 'semana' && (
          <View style={{ marginBottom: 8 }}>
            <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Dias da semana</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{WD.map((n, i) => <Chip key={n} text={n} on={wd.includes(i)} onPress={() => setWd(wd.includes(i) ? wd.filter((x) => x !== i) : [...wd, i])} />)}</View>
            <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginVertical: 6 }}>Por quanto tempo</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{[4, 8, 12, 26].map((w) => <Chip key={w} text={`${w} semanas`} on={weeks === w} onPress={() => setWeeks(w)} />)}</View>
          </View>
        )}
        <Chip icon="time-outline" text="Só em um horário específico" on={timed} onPress={() => setTimed(!timed)} />
        {timed && <View><DateField label="Das" kind="time" value={st} onChange={setSt} /><DateField label="Até" kind="time" value={en} onChange={setEn} /></View>}
        <TextField label="Motivo (opcional)" value={why} onChangeText={setWhy} placeholder="Ex.: trabalho aos sábados" autoCapitalize="sentences" />
        <Text style={{ color: t.mut, fontSize: 12, marginBottom: 6 }}>{dates.length} data(s) serão marcadas.</Text>
        {!!err && <Text style={{ color: t.err, marginBottom: 8 }}>{err}</Text>}
        <Btn icon="ban-outline" title={busy ? 'Salvando...' : 'Informar indisponibilidade'} onPress={add} disabled={busy} />
      </Card>

      {rows.length === 0 ? <Empty icon="checkmark-circle-outline" text="Nenhuma indisponibilidade futura." /> : rows.map((g) => {
        const m = c.members.find((x: Member) => x.id === g[0].memberId);
        return (
          <Card key={g[0].id}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Icon name={g.length > 1 ? 'repeat-outline' : 'ban-outline'} color={t.err} style={{ marginRight: 10 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.ink, fontWeight: '700' }}>{m?.name || 'Pessoa'}</Text>
                <Text style={{ color: t.mut, fontSize: 13 }}>{g.length > 1 ? `${g.length} datas · de ${fmtDate(g[0].date)} a ${fmtDate(g[g.length - 1].date)}` : fmtDate(g[0].date, true)}{g[0].start ? ` · ${g[0].start}–${g[0].end}` : ''}</Text>
                {!!g[0].reason && <Text style={{ color: t.mut, fontSize: 12 }}>{g[0].reason}</Text>}
              </View>
              {(c.isAdmin || g[0].createdBy === c.user.uid) && <Btn small kind="danger" title={g.length > 1 ? 'Remover série' : 'Remover'} onPress={() => removeGroup(g)} />}
            </View>
          </Card>
        );
      })}

      <AlertModal visible={alertOpen} title="JÁ EXISTE ESCALA NESSAS DATAS" subtitle={`${target?.name || ''} está escalado(a). Marcar indisponibilidade vai gerar choque.`}
        items={affected.map((s: Schedule) => ({ title: s.title, lines: [`${fmtDate(s.date)} · ${s.networkName || 'Sem área'} · ${s.start}–${s.end}`] }))}
        cancelText="Cancelar" confirmText="Informar mesmo assim" onCancel={() => setAlertOpen(false)} onConfirm={doAdd} />
    </View>
  );
}

/* ---------- Calendário mensal ---------- */
export function Calendario(c: any) {
  const t = useT();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [mineOnly, setMineOnly] = useState(false);
  const [sel, setSel] = useState(todayStr());
  const p = (n: number) => String(n).padStart(2, '0');
  const key = (d: number) => `${ym.y}-${p(ym.m + 1)}-${p(d)}`;
  const startDow = new Date(ym.y, ym.m, 1).getDay();
  const dim = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((startDow + dim) / 7) * 7 }, (_, i) => (i < startDow || i >= startDow + dim ? 0 : i - startDow + 1));
  const weeksArr = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const list: Schedule[] = c.schedules.filter((s: Schedule) => (!mineOnly || (c.me && (s.memberIds || []).includes(c.me.id))) && (!c.netFilter || s.networkId === c.netFilter));
  const clashDates = new Set(c.clashes.map((k: any) => k.date));
  const move = (n: number) => { const d = new Date(ym.y, ym.m + n, 1); setYm({ y: d.getFullYear(), m: d.getMonth() }); };
  const todayS = todayStr();
  const mineUp = c.me ? c.schedules.filter((s: Schedule) => s.date >= todayS && (s.memberIds || []).includes(c.me.id)) : [];
  const day = list.filter((s) => s.date === sel).sort((a, b) => a.start.localeCompare(b.start));

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
        <Pressable onPress={() => move(-1)} accessibilityLabel="Mês anterior" style={{ padding: 8 }}><Icon name="chevron-back" size={22} /></Pressable>
        <Text style={{ flex: 1, textAlign: 'center', color: t.ink, fontWeight: '800', fontSize: 18, textTransform: 'capitalize' }}>{new Date(ym.y, ym.m, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</Text>
        <Pressable onPress={() => move(1)} accessibilityLabel="Próximo mês" style={{ padding: 8 }}><Icon name="chevron-forward" size={22} /></Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}>
        <Chip icon="person-outline" text="Só as minhas" on={mineOnly} onPress={() => setMineOnly(!mineOnly)} />
        {Platform.OS === 'web' && mineUp.length > 0 && <Btn small kind="ghost" icon="download-outline" title="Baixar minha agenda (.ics)" onPress={() => downloadIcs(mineUp.map((s: Schedule) => ({ id: s.id, title: s.title, date: s.date, start: s.start, end: s.end, desc: c.ministry.name })), 'minhas-escalas')} />}
      </View>
      <Card style={{ padding: 6 }}>
        <View style={{ flexDirection: 'row' }}>{WD.map((n) => <Text key={n} style={{ flex: 1, textAlign: 'center', color: t.mut, fontSize: 12, fontWeight: '700', paddingVertical: 4 }}>{n}</Text>)}</View>
        {weeksArr.map((w, wi) => (
          <View key={wi} style={{ flexDirection: 'row' }}>
            {w.map((d, di) => {
              if (!d) return <View key={di} style={{ flex: 1, minHeight: 58 }} />;
              const k = key(d);
              const items = list.filter((s) => s.date === k);
              const isSel = k === sel;
              const bad = clashDates.has(k);
              return (
                <Pressable key={di} onPress={() => setSel(k)} style={{ flex: 1, minHeight: 58, margin: 1, padding: 3, borderRadius: 10, backgroundColor: isSel ? t.chip : 'transparent', borderWidth: bad ? 2 : k === todayS ? 1 : 0, borderColor: bad ? ALERT_RED : t.ac }}>
                  <Text style={{ color: t.ink, fontWeight: k === todayS ? '800' : '500', fontSize: 13 }}>{d}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 }}>
                    {items.slice(0, 4).map((s) => <View key={s.id} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: netColor(s.networkName), marginRight: 2, marginBottom: 2 }} />)}
                    {items.length > 4 && <Text style={{ color: t.mut, fontSize: 9 }}>+{items.length - 4}</Text>}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </Card>
      <Text style={{ color: t.ink, fontWeight: '800', fontSize: 16, marginVertical: 8, textTransform: 'capitalize' }}>{fmtDate(sel, true)}</Text>
      {day.length === 0 ? <Empty icon="calendar-clear-outline" text="Nenhuma escala neste dia." /> : day.map((s) => <ScheduleCard key={s.id} s={s} c={c} />)}
    </View>
  );
}

/* ---------- Central de notificações ---------- */
export function NotifSheet({ c, visible, onClose }: any) {
  const t = useT();
  const web = Platform.OS === 'web';
  const supported = web && typeof Notification !== 'undefined';
  const [perm, setPerm] = useState<string>(supported ? Notification.permission : 'denied');
  const ios = web && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = web && ((window.navigator as any).standalone || window.matchMedia('(display-mode: standalone)').matches);
  const items: any[] = c.notifs || [];
  const markRead = () => { const ts = Date.now(); writeSeen(c.user.uid, ts); c.setSeen(ts); };
  return (
    <Sheet visible={visible} title="Notificações" onClose={onClose}>
      {items.length === 0 ? <Empty icon="checkmark-circle-outline" text="Tudo em dia. Nenhuma pendência no momento." /> : items.map((n) => (
        <Pressable key={n.key} onPress={() => { c.go(n.route || 'inicio'); onClose(); }} style={{ flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 14, marginBottom: 6, backgroundColor: t.chip, borderWidth: n.urgent ? 2 : 0, borderColor: ALERT_RED }}>
          <Icon name={n.icon} size={22} color={n.urgent ? ALERT_RED : t.ac} style={{ marginRight: 10 }} />
          <View style={{ flex: 1 }}><Text style={{ color: t.ink, fontWeight: '700' }}>{n.title}</Text><Text style={{ color: t.mut, fontSize: 13 }}>{n.text}</Text></View>
          {n.kind === 'new' && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.ac, marginLeft: 8 }} />}
        </Pressable>
      ))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
        {items.some((n) => n.kind === 'new') && <Btn small kind="ghost" icon="checkmark-done-outline" title="Marcar novidades como lidas" onPress={markRead} />}
        {supported && perm === 'default' && <Btn small icon="notifications-outline" title="Ativar avisos do navegador" onPress={() => Notification.requestPermission().then(setPerm)} />}
        {web && canInstall() && <Btn small icon="phone-portrait-outline" title="Instalar app" onPress={() => promptInstall().then(onClose)} />}
      </View>
      {supported && perm === 'granted' && <Text style={{ color: t.mut, fontSize: 12, marginTop: 8 }}>Avisos do navegador ativados. Eles aparecem enquanto o app estiver aberto.</Text>}
      {supported && perm === 'denied' && <Text style={{ color: t.mut, fontSize: 12, marginTop: 8 }}>Os avisos do navegador estão bloqueados. Libere nas configurações do site, no cadeado ao lado do endereço.</Text>}
      {ios && !standalone && <Text style={{ color: t.mut, fontSize: 12, marginTop: 8 }}>No iPhone: toque em Compartilhar e depois em “Adicionar à Tela de Início” para instalar o app.</Text>}
    </Sheet>
  );
}

/* ---------- Importar membros por planilha (CSV) ---------- */
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const KEYS: Record<string, string[]> = { name: ['nome', 'name', 'nome completo'], email: ['email', 'e-mail'], phone: ['telefone', 'celular', 'whatsapp', 'fone'], bday: ['nascimento', 'aniversario', 'data de nascimento'], funcoes: ['funcoes', 'funcao', 'cargo', 'cargos'], redes: ['areas', 'area', 'redes', 'rede'] };

function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, '');
  const head = s.split(/\r?\n/)[0] || '';
  const delim = (head.match(/;/g) || []).length >= (head.match(/,/g) || []).length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

function parseBday(v: string) {
  const x = (v || '').trim();
  let m = x.match(/^(\d{1,2})[\/-](\d{1,2})([\/-]\d{2,4})?$/);
  if (m) return `${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = x.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[2]}-${m[3]}` : '';
}

export function Importar({ c }: any) {
  const t = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const existing = new Set(c.members.map((m: Member) => (m.email || '').toLowerCase()).filter(Boolean));
  const { recs, skipped } = useMemo(() => {
    const rows = parseCsv(text);
    if (rows.length < 2) return { recs: [] as any[], skipped: 0 };
    const idx: Record<string, number> = {};
    rows[0].forEach((h, i) => { const k = Object.keys(KEYS).find((key) => KEYS[key].includes(norm(h))); if (k && idx[k] === undefined) idx[k] = i; });
    const seen = new Set<string>(); let skip = 0; const out: any[] = [];
    rows.slice(1).forEach((r) => {
      const g = (k: string) => (idx[k] === undefined ? '' : (r[idx[k]] || '').trim());
      const name = g('name'); const email = g('email').toLowerCase();
      if (!name || (email && (existing.has(email) || seen.has(email)))) { skip++; return; }
      if (email) seen.add(email);
      const nets = g('redes').split(/[|;]/).map((x) => norm(x)).filter(Boolean);
      out.push({ name, email, phone: g('phone'), bday: parseBday(g('bday')), funcoes: g('funcoes').split('|').map((x) => x.trim()).filter(Boolean), networkIds: c.networks.filter((n: Network) => nets.some((x: string) => norm(n.name).includes(x) || x.includes(norm(n.name)))).map((n: Network) => n.id) });
    });
    return { recs: out, skipped: skip };
  }, [text, c.networks, c.members]);

  const template = () => {
    if (Platform.OS !== 'web') return;
    const csv = '\uFEFFnome;email;telefone;nascimento;funcoes;redes\nMaria Silva;maria@email.com;(61) 99999-0000;15/03/1990;Vocalista|Violão;Rede de Mulheres|Louvor\nJoão Souza;;(61) 98888-1111;02/11/1985;Recepção;Recepção\n';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'modelo-membros.csv';
    document.body.appendChild(a); a.click(); a.remove();
  };
  const run = async () => {
    setBusy(true); setMsg('');
    try {
      for (let i = 0; i < recs.length; i += 400) {
        const b = writeBatch(db);
        recs.slice(i, i + 400).forEach((r: any) => b.set(doc(collection(db, 'ministries', c.ministry.id, 'members')), { ...r, role: r.funcoes[0] || 'Membro', createdAt: serverTimestamp() }));
        await b.commit();
      }
      setMsg(`${recs.length} pessoa(s) importada(s).`); setText('');
    } catch (e: any) { setMsg(e.code === 'permission-denied' ? 'Sem permissão. Só administradores importam.' : 'Não foi possível importar.'); }
    finally { setBusy(false); }
  };

  return (
    <Card>
      <Text style={{ color: t.ink, fontSize: 18, fontWeight: '800', marginBottom: 6 }}>Importar membros por planilha</Text>
      <Text style={{ color: t.mut, fontSize: 13, marginBottom: 8 }}>No Excel ou Google Planilhas, salve como CSV. Colunas: nome, email, telefone, nascimento (dd/mm/aaaa), funcoes e areas (separe várias com “|”). Só o nome é obrigatório. Pessoas com e-mail já cadastrado são ignoradas.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Btn small kind="ghost" icon="download-outline" title="Baixar modelo" onPress={template} />
        {Platform.OS === 'web' && React.createElement('input', { type: 'file', accept: '.csv,text/csv,text/plain', style: { marginTop: 8 }, onChange: (e: any) => { const f = e.target.files && e.target.files[0]; if (f) f.text().then((x: string) => setText(x)); } })}
      </View>
      <TextField label="Ou cole o conteúdo aqui" value={text} onChangeText={setText} multiline numberOfLines={5} />
      {text.trim() !== '' && (
        <View style={{ marginBottom: 8 }}>
          <Text style={{ color: t.ink, fontWeight: '700' }}>{recs.length} pessoa(s) prontas para importar{skipped ? ` · ${skipped} ignorada(s)` : ''}</Text>
          {recs.slice(0, 5).map((r: any, i: number) => <Text key={i} style={{ color: t.mut, fontSize: 13 }}>• {r.name}{r.email ? ` (${r.email})` : ''}{r.funcoes.length ? ' — ' + r.funcoes.join(', ') : ''}</Text>)}
          {recs.length > 5 && <Text style={{ color: t.mut, fontSize: 12 }}>... e mais {recs.length - 5}.</Text>}
        </View>
      )}
      {!!msg && <Text style={{ color: msg.startsWith('Sem') || msg.startsWith('Não') ? t.err : t.ok, fontWeight: '700', marginBottom: 8 }}>{msg}</Text>}
      <Btn icon="cloud-upload-outline" title={busy ? 'Importando...' : `Importar ${recs.length} pessoa(s)`} onPress={run} disabled={busy || recs.length === 0} />
    </Card>
  );
}