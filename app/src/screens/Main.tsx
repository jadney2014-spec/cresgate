import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { User, signOut } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, limit, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { APP_NAME } from '../theme';
import { Avatar, Btn, Card, DateField, Empty, Section, Sheet, TextField, useT } from '../ui';
import { Busy, Member, Ministry, Msg, Notice, Schedule, bySched, createMinistry, createSchedule, daysUntil, deleteSchedule, endOf, findConflicts, fmtDate, joinMinistry, labelBusy, overlap, removeMember, todayStr, useList } from '../data';

const NAV1 = [['inicio', 'Início', '🏠'], ['escalas', 'Escalas', '📅'], ['mensagens', 'Mensagens', '💬'], ['ministerio', 'Ministério', '👥']];
const NAV2 = [['visao', 'Visão geral', '▦'], ['avisos', 'Avisos', '📢'], ['indisp', 'Indisponibilidades', '🚫'], ['panorama', 'Panorama de escalas', '📊'], ['aniversarios', 'Aniversariantes', '🎂'], ['metronomo', 'Metrônomo', '⏱'], ['planos', 'Planos', '★']];
const NAV3 = [['config', 'Configurações', '⚙️']];
const TITLES: Record<string, string> = Object.fromEntries([...NAV1, ...NAV2, ...NAV3].map((n) => [n[0], n[1]]));

/* ---------- Escala (cartão) ---------- */
function ScheduleCard({ s, c }: any) {
  const t = useT();
  const team: Member[] = (s.memberIds || []).map((id: string) => c.members.find((m: Member) => m.id === id)).filter(Boolean);
  const mineIn = (s.memberIds || []).includes(c.user.uid);
  const ok = !!s.conf?.[c.user.uid];
  const n = Object.values(s.conf || {}).filter(Boolean).length;
  const d = daysUntil(s.date);
  const clash = mineIn ? c.myBusy.filter((b: Busy) => b.date === s.date && b.id !== `${s.id}_${c.user.uid}` && overlap(s, b)) : [];
  const confirmar = () => updateDoc(doc(db, 'ministries', c.ministry.id, 'schedules', s.id), { [`conf.${c.user.uid}`]: !ok }).catch(() => {});
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: t.mut, fontSize: 13 }}>{fmtDate(s.date)} · {s.start}–{s.end}</Text>
        <Text style={{ color: d < 0 ? t.mut : t.ac, fontSize: 13, fontWeight: '600' }}>{d < 0 ? 'já passou' : d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `daqui a ${d} dias`}</Text>
      </View>
      <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700', marginVertical: 4 }}>{s.title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginVertical: 6 }}>
        {team.map((m) => (<View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12, marginBottom: 4 }}><Avatar name={m.name} size={26} /><Text style={{ color: t.ink, fontSize: 13 }}>{m.name} <Text style={{ color: t.mut }}>· {m.role}</Text></Text></View>))}
      </View>
      <Text style={{ color: t.mut, fontSize: 13 }}>👍 {n}/{team.length} confirmados</Text>
      {clash.length > 0 && (
        <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: t.chip, borderWidth: 1, borderColor: t.err }}>
          <Text style={{ color: t.err, fontWeight: '700' }}>⚠ Choque de horário</Text>
          {clash.map((b: Busy) => <Text key={b.id} style={{ color: t.ink, fontSize: 13 }}>{labelBusy(b)} ({b.start}–{b.end})</Text>)}
        </View>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
        {mineIn && <Btn small kind={ok ? 'ghost' : 'solid'} title={ok ? 'Confirmado ✓' : 'Confirmar presença'} onPress={confirmar} />}
        {c.isLeader && <Btn small kind="danger" title="Excluir" onPress={() => { if (Platform.OS !== 'web' || window.confirm('Excluir esta escala?')) deleteSchedule(c.ministry.id, s).catch(() => {}); }} />}
      </View>
    </Card>
  );
}

/* ---------- Início ---------- */
function Home(c: any) {
  const t = useT();
  const [add, setAdd] = useState(false);
  const [tab, setTab] = useState<'new' | 'join'>('new');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const today = todayStr();
  const mine = c.schedules.filter((s: Schedule) => (s.memberIds || []).includes(c.user.uid) && s.date >= today).sort(bySched);
  const mo = String(new Date().getMonth() + 1).padStart(2, '0');
  const bd = c.members.filter((m: Member) => m.bday && m.bday.startsWith(mo)).sort((a: Member, b: Member) => (a.bday || '').localeCompare(b.bday || ''));
  const notice = [...c.notices].sort((a: Notice, b: Notice) => b.date.localeCompare(a.date))[0];

  const submit = async () => {
    setBusy(true); setErr('');
    try {
      if (tab === 'new') { if (!name.trim()) throw new Error('Digite o nome do ministério.'); c.select(await createMinistry(c.user, name.trim())); }
      else c.select(await joinMinistry(c.user, code));
      setAdd(false); setName(''); setCode('');
    } catch (e: any) { setErr(e.code === 'permission-denied' ? 'Sem permissão. Confira as regras do Firestore.' : e.message || 'Erro'); }
    finally { setBusy(false); }
  };

  return (
    <View>
      <Section title="Ministérios" count={c.ministries.length} link="+ Adicionar" onLink={() => setAdd(true)}>
        {c.ministries.length === 0 ? <Empty text="Você ainda não participa de nenhum ministério. Crie um ou entre com um código de convite." /> : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {c.ministries.map((m: Ministry) => {
              const on = m.id === c.ministry?.id;
              return (
                <Pressable key={m.id} onPress={() => c.select(m.id)} style={{ backgroundColor: on ? t.ac : t.chip, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, marginRight: 8, marginBottom: 8 }}>
                  <Text style={{ color: on ? t.acx : t.ink, fontWeight: '700' }}>{m.name}{on ? ' ✓' : ''}</Text>
                  <Text style={{ color: on ? t.acx : t.mut, fontSize: 12 }}>👥 {m.memberUids?.length || 0}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </Section>

      {c.conflicts.length > 0 && (
        <Card style={{ borderColor: t.err }}>
          <Text style={{ color: t.err, fontWeight: '700', marginBottom: 4 }}>⚠ {c.conflicts.length} choque(s) de horário nas suas escalas</Text>
          {c.conflicts.slice(0, 4).map((x: string, i: number) => <Text key={i} style={{ color: t.ink, fontSize: 13 }}>• {x}</Text>)}
        </Card>
      )}

      {c.ministry && (
        <>
          <Section title="Avisos" link="Ver todos" onLink={() => c.go('avisos')}>
            <Card><Text style={{ color: notice ? t.ink : t.mut }}>{notice ? `📢 ${notice.text}` : 'Nenhum aviso em destaque.'}</Text></Card>
          </Section>
          <Section title="Minhas escalas" count={mine.length} link="Ver todas" onLink={() => c.go('escalas')}>
            {mine.length === 0 ? <Empty text="Você não está em nenhuma escala próxima." /> : mine.slice(0, 3).map((s: Schedule) => <ScheduleCard key={s.id} s={s} c={c} />)}
          </Section>
          <Section title="Aniversariantes" count={bd.length} link="Ver todos" onLink={() => c.go('aniversarios')}>
            {bd.length === 0 ? <Text style={{ color: t.mut }}>Ninguém neste mês.</Text> : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {bd.map((m: Member) => (<View key={m.id} style={{ alignItems: 'center', marginRight: 16, marginBottom: 8 }}><Avatar name={m.name} size={52} /><Text style={{ color: t.ink, fontSize: 12 }}>{m.name.split(' ')[0]}</Text><Text style={{ color: t.mut, fontSize: 11 }}>dia {parseInt((m.bday || '').slice(3), 10)}</Text></View>))}
              </View>
            )}
          </Section>
        </>
      )}

      <Sheet visible={add} title="Adicionar ministério" onClose={() => setAdd(false)}>
        <View style={{ flexDirection: 'row', marginBottom: 12 }}>
          <Btn small kind={tab === 'new' ? 'solid' : 'ghost'} title="Criar novo" onPress={() => setTab('new')} />
          <Btn small kind={tab === 'join' ? 'solid' : 'ghost'} title="Entrar com código" onPress={() => setTab('join')} />
        </View>
        {tab === 'new' ? <TextField label="Nome do ministério" value={name} onChangeText={setName} placeholder="Ex.: Louvor – Jovens" autoCapitalize="sentences" />
          : <TextField label="Código do ministério" value={code} onChangeText={setCode} placeholder="Cole o código recebido do líder" />}
        {!!err && <Text style={{ color: t.err, marginBottom: 8 }}>{err}</Text>}
        <View style={{ flexDirection: 'row' }}><Btn title={busy ? 'Salvando...' : tab === 'new' ? 'Criar' : 'Entrar'} onPress={submit} disabled={busy} /><Btn kind="ghost" title="Cancelar" onPress={() => setAdd(false)} /></View>
      </Sheet>
    </View>
  );
}

/* ---------- Escalas ---------- */
function Escalas(c: any) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayStr());
  const [start, setStart] = useState('18:30');
  const [end, setEnd] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [warn, setWarn] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const list = [...c.schedules].sort(bySched);
  const today = todayStr();
  const reset = () => { setTitle(''); setSel([]); setWarn([]); setErr(''); setEnd(''); };

  const save = async (force: boolean) => {
    setErr('');
    if (!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start)) { setErr('Preencha o nome, a data e o horário.'); return; }
    if (!sel.length) { setErr('Escolha ao menos uma pessoa.'); return; }
    setBusy(true);
    try {
      const e = endOf(start, end);
      if (!force) {
        const w = await findConflicts(sel, date, start, e, c.members);
        if (w.length) { setWarn(w); return; }
      }
      await createSchedule(c.ministry, { title: title.trim(), date, start, end: e, memberIds: sel }, c.user.uid);
      setOpen(false); reset();
    } catch (x: any) { setErr(x.code === 'permission-denied' ? 'Sem permissão. Só líderes criam escalas.' : x.message || 'Erro'); }
    finally { setBusy(false); }
  };

  return (
    <View>
      {c.isLeader ? <Btn title="Nova escala" onPress={() => { reset(); setOpen(true); }} /> : <Text style={{ color: t.mut }}>Só líderes criam escalas. Você pode confirmar sua presença nas suas.</Text>}
      <View style={{ height: 12 }} />
      {list.length === 0 ? <Empty text="Nenhuma escala ainda." /> : list.map((s: Schedule) => <View key={s.id} style={{ opacity: s.date < today ? 0.6 : 1 }}><ScheduleCard s={s} c={c} /></View>)}

      <Sheet visible={open} title="Nova escala" onClose={() => setOpen(false)}>
        <TextField label="Nome do compromisso" value={title} onChangeText={(v: string) => { setTitle(v); setWarn([]); }} placeholder="Ex.: Culto de Celebração" autoCapitalize="sentences" />
        <DateField label="Data" value={date} onChange={(v: string) => { setDate(v); setWarn([]); }} />
        <DateField label="Início" kind="time" value={start} onChange={(v: string) => { setStart(v); setWarn([]); }} />
        <DateField label="Término (opcional, padrão 2h)" kind="time" value={end} onChange={(v: string) => { setEnd(v); setWarn([]); }} />
        <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Quem vai participar</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
          {c.members.map((m: Member) => {
            const on = sel.includes(m.id);
            return <Pressable key={m.id} onPress={() => { setSel(on ? sel.filter((x) => x !== m.id) : [...sel, m.id]); setWarn([]); }} style={{ backgroundColor: on ? t.ac : t.chip, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6, marginRight: 6, marginBottom: 6 }}><Text style={{ color: on ? t.acx : t.ink, fontWeight: '600' }}>{m.name} · {m.role}</Text></Pressable>;
          })}
        </View>
        {warn.length > 0 && (
          <View style={{ padding: 10, borderRadius: 10, borderWidth: 1, borderColor: t.err, backgroundColor: t.chip, marginBottom: 10 }}>
            <Text style={{ color: t.err, fontWeight: '700', marginBottom: 4 }}>⚠ Choques encontrados</Text>
            {warn.map((w, i) => <Text key={i} style={{ color: t.ink, fontSize: 13 }}>• {w}</Text>)}
          </View>
        )}
        {!!err && <Text style={{ color: t.err, marginBottom: 8 }}>{err}</Text>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Btn title={busy ? 'Verificando...' : warn.length ? 'Salvar mesmo assim' : 'Verificar e salvar'} onPress={() => save(warn.length > 0)} disabled={busy} />
          <Btn kind="ghost" title="Cancelar" onPress={() => setOpen(false)} />
        </View>
      </Sheet>
    </View>
  );
}

/* ---------- Ministério ---------- */
function Ministerio(c: any) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = () => { try { (navigator as any).clipboard.writeText(c.ministry.id); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  return (
    <View>
      <Card>
        <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>{c.ministry.name}</Text>
        <Text style={{ color: t.mut, marginTop: 6, fontSize: 13 }}>Código de convite (envie para quem vai participar):</Text>
        <Text selectable style={{ color: t.ac, fontWeight: '700', marginVertical: 4 }}>{c.ministry.id}</Text>
        {Platform.OS === 'web' && <Btn small kind="ghost" title={copied ? 'Copiado ✓' : 'Copiar código'} onPress={copy} />}
      </Card>
      {c.members.map((m: Member) => (
        <Card key={m.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}><Avatar name={m.name} /><View style={{ marginLeft: 8 }}><Text style={{ color: t.ink, fontWeight: '700' }}>{m.name}{m.id === c.user.uid ? ' (você)' : ''}</Text><Text style={{ color: t.mut, fontSize: 13 }}>{m.role}{m.access === 'leader' ? ' · Líder' : ''}</Text></View></View>
            {c.isLeader && m.access !== 'leader' && (
              <View style={{ flexDirection: 'row' }}>
                <Btn small kind="ghost" title="Tornar líder" onPress={() => updateDoc(doc(db, 'ministries', c.ministry.id, 'members', m.id), { access: 'leader' }).catch(() => {})} />
                <Btn small kind="danger" title="Remover" onPress={() => { if (Platform.OS !== 'web' || window.confirm('Remover esta pessoa do ministério?')) removeMember(c.ministry.id, m.id).catch(() => {}); }} />
              </View>
            )}
          </View>
        </Card>
      ))}
    </View>
  );
}

/* ---------- Avisos ---------- */
function Avisos(c: any) {
  const t = useT();
  const [txt, setTxt] = useState('');
  const list = [...c.notices].sort((a: Notice, b: Notice) => b.date.localeCompare(a.date));
  const post = async () => { if (!txt.trim()) return; await addDoc(collection(db, 'ministries', c.ministry.id, 'notices'), { text: txt.trim(), date: new Date().toISOString(), createdAt: serverTimestamp() }).catch(() => {}); setTxt(''); };
  return (
    <View>
      {c.isLeader && <Card><TextField label="Novo aviso" value={txt} onChangeText={setTxt} placeholder="Ex.: Ensaio geral na sexta, às 20h" autoCapitalize="sentences" /><Btn title="Publicar" onPress={post} /></Card>}
      {list.length === 0 ? <Empty text="Nenhum aviso publicado." /> : list.map((n: Notice) => (
        <Card key={n.id}>
          <Text style={{ color: t.ink }}>📢 {n.text}</Text>
          <Text style={{ color: t.mut, fontSize: 12, marginTop: 4 }}>{new Date(n.date).toLocaleDateString('pt-BR')}</Text>
          {c.isLeader && <Btn small kind="danger" title="Excluir" onPress={() => deleteDoc(doc(db, 'ministries', c.ministry.id, 'notices', n.id)).catch(() => {})} />}
        </Card>
      ))}
    </View>
  );
}

/* ---------- Indisponibilidades ---------- */
function Indisp(c: any) {
  const t = useT();
  const [date, setDate] = useState(todayStr());
  const [why, setWhy] = useState('');
  const mine = c.myBusy.filter((b: Busy) => b.kind === 'unavail').sort((a: Busy, b: Busy) => a.date.localeCompare(b.date));
  const add = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    await addDoc(collection(db, 'busy'), { kind: 'unavail', uid: c.user.uid, date, start: '00:00', end: '23:59', reason: why.trim() }).catch(() => {});
    setWhy('');
  };
  return (
    <View>
      <Card>
        <Text style={{ color: t.mut, marginBottom: 8, fontSize: 13 }}>Dias em que você não pode servir. Os líderes de qualquer ministério são avisados ao tentar escalar você.</Text>
        <DateField label="Data" value={date} onChange={setDate} />
        <TextField label="Motivo (opcional)" value={why} onChangeText={setWhy} placeholder="Ex.: viagem" autoCapitalize="sentences" />
        <Btn title="Informar indisponibilidade" onPress={add} />
      </Card>
      {mine.length === 0 ? <Empty text="Você não informou nenhuma indisponibilidade." /> : mine.map((b: Busy) => (
        <Card key={b.id}><Text style={{ color: t.ink, fontWeight: '700' }}>{fmtDate(b.date, true)}</Text>{!!b.reason && <Text style={{ color: t.mut }}>{b.reason}</Text>}<Btn small kind="danger" title="Remover" onPress={() => deleteDoc(doc(db, 'busy', b.id)).catch(() => {})} /></Card>
      ))}
    </View>
  );
}

/* ---------- Panorama, Visão geral, Aniversariantes ---------- */
function Panorama(c: any) {
  const t = useT();
  const today = todayStr();
  const rows = c.members.map((m: Member) => ({ m, total: c.schedules.filter((s: Schedule) => (s.memberIds || []).includes(m.id)).length, next: c.schedules.filter((s: Schedule) => (s.memberIds || []).includes(m.id) && s.date >= today).length }));
  const max = Math.max(1, ...rows.map((r: any) => r.total));
  return <View>{rows.map((r: any) => (
    <Card key={r.m.id}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: t.ink, fontWeight: '700' }}>{r.m.name}</Text><Text style={{ color: t.mut, fontSize: 13 }}>{r.total} no total · {r.next} próxima(s)</Text></View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: t.ac, width: `${Math.max(2, (r.total / max) * 100)}%`, marginTop: 8 }} />
    </Card>
  ))}</View>;
}

function Visao(c: any) {
  const t = useT();
  const today = todayStr();
  const pend = c.schedules.filter((s: Schedule) => (s.memberIds || []).includes(c.user.uid) && s.date >= today && !s.conf?.[c.user.uid]).length;
  const stats = [['Membros', c.members.length], ['Escalas', c.schedules.length], ['Próximas', c.schedules.filter((s: Schedule) => s.date >= today).length], ['Avisos', c.notices.length], ['Minhas pendentes', pend], ['Choques', c.conflicts.length]];
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{stats.map(([l, v]) => (
    <View key={String(l)} style={{ width: '48%', marginRight: '2%' }}><Card><Text style={{ color: t.ac, fontSize: 30, fontWeight: '700' }}>{v}</Text><Text style={{ color: t.ink }}>{l}</Text></Card></View>
  ))}</View>;
}

function Aniversarios(c: any) {
  const t = useT();
  const list = c.members.filter((m: Member) => m.bday).sort((a: Member, b: Member) => (a.bday || '').localeCompare(b.bday || ''));
  return list.length === 0 ? <Empty text="Ninguém cadastrou a data de aniversário. Cada pessoa informa a sua em Configurações." /> : (
    <View>{list.map((m: Member) => (
      <Card key={m.id}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Avatar name={m.name} /><Text style={{ color: t.ink, fontWeight: '700', marginLeft: 8 }}>{m.name}</Text><Text style={{ color: t.mut, marginLeft: 8 }}>{new Date('2000-' + m.bday + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</Text></View></Card>
    ))}</View>
  );
}

/* ---------- Mensagens ---------- */
function Mensagens(c: any) {
  const t = useT();
  const [txt, setTxt] = useState('');
  const ref = useRef<any>(null);
  const id = c.ministry.id;
  const msgs = useList<Msg>(() => query(collection(db, 'ministries', id, 'messages'), orderBy('createdAt', 'desc'), limit(100)), [id]);
  const list = [...msgs].reverse();
  const send = async () => {
    if (!txt.trim()) return;
    const v = txt.trim(); setTxt('');
    await addDoc(collection(db, 'ministries', id, 'messages'), { uid: c.user.uid, name: c.me?.name || c.user.email, text: v, createdAt: serverTimestamp() }).catch(() => {});
  };
  return (
    <View>
      <Card style={{ height: 380, padding: 0 }}>
        <ScrollView ref={ref} onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })} contentContainerStyle={{ padding: 12 }}>
          {list.length === 0 && <Text style={{ color: t.mut }}>Nenhuma mensagem. Comece a conversa.</Text>}
          {list.map((m) => { const mine = m.uid === c.user.uid; return (
            <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '78%', backgroundColor: mine ? t.ac : t.chip, borderRadius: 14, padding: 10, marginBottom: 8 }}>
              {!mine && <Text style={{ color: t.mut, fontSize: 11 }}>{m.name}</Text>}
              <Text style={{ color: mine ? t.acx : t.ink }}>{m.text}</Text>
            </View>); })}
        </ScrollView>
      </Card>
      <TextField value={txt} onChangeText={setTxt} placeholder="Escreva uma mensagem" autoCapitalize="sentences" onSubmitEditing={send} />
      <Btn title="Enviar" onPress={send} />
    </View>
  );
}

/* ---------- Metrônomo, Planos, Configurações ---------- */
function Metro() {
  const t = useT();
  const [bpm, setBpm] = useState(90);
  const [on, setOn] = useState(false);
  const ac = useRef<any>(null);
  useEffect(() => {
    if (!on || Platform.OS !== 'web') return;
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    ac.current = ac.current || new AC();
    const id = setInterval(() => {
      const a = ac.current; const o = a.createOscillator(); const g = a.createGain();
      o.frequency.value = 900; g.gain.value = 0.3; o.connect(g); g.connect(a.destination); o.start();
      g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.06); o.stop(a.currentTime + 0.07);
    }, 60000 / bpm);
    return () => clearInterval(id);
  }, [on, bpm]);
  const adj = (d: number) => setBpm(Math.min(220, Math.max(40, bpm + d)));
  return (
    <Card>
      <Text style={{ color: t.ac, fontSize: 56, fontWeight: '700', textAlign: 'center' }}>{bpm}</Text>
      <Text style={{ color: t.mut, textAlign: 'center', marginBottom: 12 }}>BPM</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' }}>
        <Btn kind="ghost" title="-5" onPress={() => adj(-5)} /><Btn kind="ghost" title="-1" onPress={() => adj(-1)} /><Btn kind="ghost" title="+1" onPress={() => adj(1)} /><Btn kind="ghost" title="+5" onPress={() => adj(5)} />
      </View>
      <View style={{ alignItems: 'center', marginTop: 8 }}>
        {Platform.OS === 'web' ? <Btn title={on ? 'Parar' : 'Iniciar'} onPress={() => setOn(!on)} /> : <Text style={{ color: t.mut }}>O som do metrônomo chega na versão para celular.</Text>}
      </View>
    </Card>
  );
}

function Planos() {
  const t = useT();
  const p = [['Gratuito', 'Para começar: 1 ministério e até 10 membros.'], ['Plus', 'Vários ministérios, mensagens e avisos sem limite.'], ['Completo', 'Tudo do Plus, relatórios e notificações no celular.']];
  return <View>{p.map(([n, d]) => <Card key={n}><Text style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>{n}</Text><Text style={{ color: t.mut, marginVertical: 6 }}>{d}</Text><Btn kind="ghost" small title="Em breve" onPress={() => {}} /></Card>)}</View>;
}

function Config(c: any) {
  const t = useT();
  const [name, setName] = useState(c.me?.name || '');
  const [role, setRole] = useState(c.me?.role || '');
  const [bday, setBday] = useState(c.me?.bday ? '2000-' + c.me.bday : '');
  const [ok, setOk] = useState(false);
  const save = async () => {
    if (!c.ministry || !c.me) return;
    await updateDoc(doc(db, 'ministries', c.ministry.id, 'members', c.user.uid), { name: name.trim() || c.me.name, role: role.trim() || c.me.role, bday: bday ? bday.slice(5) : '' }).catch(() => {});
    setOk(true); setTimeout(() => setOk(false), 2000);
  };
  return (
    <View>
      <Card>
        <Text style={{ color: t.ink, fontWeight: '700', marginBottom: 8 }}>Aparência</Text>
        <Btn kind="ghost" title={c.isDark ? '☀️ Usar tema claro' : '🌙 Usar tema escuro'} onPress={c.onToggle} />
      </Card>
      {c.me && (
        <Card>
          <Text style={{ color: t.ink, fontWeight: '700', marginBottom: 8 }}>Meu perfil em “{c.ministry.name}”</Text>
          <TextField label="Nome" value={name} onChangeText={setName} autoCapitalize="words" />
          <TextField label="Função (ex.: Vocal, Bateria)" value={role} onChangeText={setRole} autoCapitalize="sentences" />
          <DateField label="Aniversário" value={bday} onChange={setBday} />
          <Btn title={ok ? 'Salvo ✓' : 'Salvar'} onPress={save} />
        </Card>
      )}
      <Card><Text style={{ color: t.mut, marginBottom: 6 }}>{c.user.email}</Text><Btn kind="danger" title="Sair da conta" onPress={() => signOut(auth)} /></Card>
    </View>
  );
}

/* ---------- Estrutura principal ---------- */
export default function Main({ user, isDark, onToggle }: { user: User; isDark: boolean; onToggle: () => void }) {
  const t = useT();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [route, setRoute] = useState('inicio');
  const [mid, setMid] = useState<string | null>(null);
  const [pick, setPick] = useState(false);

  const ministries = useList<Ministry>(() => query(collection(db, 'ministries'), where('memberUids', 'array-contains', user.uid)), [user.uid]);
  const ministry = ministries.find((m) => m.id === mid) || ministries[0] || null;
  const id = ministry?.id || null;
  const members = useList<Member>(id ? () => collection(db, 'ministries', id, 'members') : null, [id]);
  const schedules = useList<Schedule>(id ? () => collection(db, 'ministries', id, 'schedules') : null, [id]);
  const notices = useList<Notice>(id ? () => collection(db, 'ministries', id, 'notices') : null, [id]);
  const myBusy = useList<Busy>(() => query(collection(db, 'busy'), where('uid', '==', user.uid)), [user.uid]);
  const me = members.find((m) => m.id === user.uid);
  const isLeader = me?.access === 'leader';

  const today = todayStr();
  const up = myBusy.filter((b) => b.date >= today);
  const conflicts: string[] = [];
  up.forEach((a, i) => up.slice(i + 1).forEach((b) => {
    if (a.date === b.date && overlap(a, b)) conflicts.push(`${fmtDate(a.date)}: ${labelBusy(a)} × ${labelBusy(b)}`);
  }));

  const c: any = { user, ministry, ministries, members, schedules, notices, myBusy, me, isLeader, conflicts, go: setRoute, select: setMid, isDark, onToggle };
  const screens: any = { inicio: Home, escalas: Escalas, mensagens: Mensagens, ministerio: Ministerio, visao: Visao, avisos: Avisos, indisp: Indisp, panorama: Panorama, aniversarios: Aniversarios, metronomo: Metro, planos: Planos, config: Config };
  const Cur = screens[route] || Home;
  const needs = !ministry && !['inicio', 'config', 'planos', 'metronomo'].includes(route);
  const display = user.displayName || user.email || '';

  const Item = ({ k, label, icon }: any) => {
    const on = route === k;
    return (
      <Pressable onPress={() => setRoute(k)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: on ? t.ac : 'transparent', marginRight: wide ? 0 : 6 }}>
        <Text style={{ width: 28, fontSize: 16 }}>{icon}</Text>
        <Text style={{ color: on ? t.acx : t.ink, fontWeight: '600' }}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', backgroundColor: t.bg }}>
      {wide ? (
        <ScrollView style={{ width: 272, borderRightWidth: 1, borderColor: t.line, backgroundColor: t.card }} contentContainerStyle={{ padding: 14 }}>
          <View style={{ backgroundColor: t.ac, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <Avatar name={display} size={46} />
            <View style={{ marginLeft: 8, flex: 1 }}><Text numberOfLines={1} style={{ color: t.acx, fontWeight: '700' }}>{display}</Text><Text numberOfLines={1} style={{ color: t.acx, opacity: 0.8, fontSize: 12 }}>{user.email}</Text></View>
          </View>
          <View style={{ backgroundColor: t.chip, borderRadius: 18, padding: 6, marginBottom: 12 }}>{NAV1.map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}</View>
          {NAV2.map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}
          <View style={{ height: 1, backgroundColor: t.line, marginVertical: 10 }} />
          {NAV3.map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}
        </ScrollView>
      ) : (
        <ScrollView horizontal style={{ flexGrow: 0, backgroundColor: t.card, borderBottomWidth: 1, borderColor: t.line }} contentContainerStyle={{ padding: 8 }} showsHorizontalScrollIndicator={false}>
          {[...NAV1, ...NAV2, ...NAV3].map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}
        </ScrollView>
      )}

      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12 }}>
          <Text style={{ color: t.ink, fontSize: 22, fontWeight: '700' }}>{TITLES[route]}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={() => setPick(true)} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.chip, borderRadius: 22, paddingHorizontal: 12, paddingVertical: 8, maxWidth: 220 }}>
              <Text numberOfLines={1} style={{ color: t.ink, fontWeight: '600', flexShrink: 1 }}>{ministry?.name || `Sem ministério`}</Text><Text style={{ color: t.ink }}>  ▾</Text>
            </Pressable>
            <Pressable onPress={() => setRoute('inicio')} accessibilityLabel="Avisos de choque" style={{ marginLeft: 12, padding: 4 }}>
              <Text style={{ fontSize: 20 }}>🔔</Text>
              {conflicts.length > 0 && <View style={{ position: 'absolute', top: 0, right: 0, width: 10, height: 10, borderRadius: 5, backgroundColor: t.err }} />}
            </Pressable>
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 60, maxWidth: 1000, width: '100%', alignSelf: 'center' }}>
          {needs ? <Empty text="Crie ou entre em um ministério na tela Início." /> : <Cur {...c} />}
        </ScrollView>
      </View>

      <Sheet visible={pick} title="Seus ministérios" onClose={() => setPick(false)}>
        {ministries.map((m) => (
          <Pressable key={m.id} onPress={() => { setMid(m.id); setPick(false); }} style={{ padding: 12, borderRadius: 12, backgroundColor: m.id === id ? t.chip : 'transparent' }}>
            <Text style={{ color: t.ink, fontWeight: '700' }}>{m.name}{m.id === id ? ' ✓' : ''}</Text>
          </Pressable>
        ))}
        <Btn kind="ghost" title="+ Adicionar ministério" onPress={() => { setPick(false); setRoute('inicio'); }} />
      </Sheet>
    </View>
  );
}