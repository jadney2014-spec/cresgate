import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { ALERT_RED, AlertModal, Btn, Chip, DateField, Icon, Pill, Sheet, TextField, useT } from '../ui';
import { Member, Network, candidateClashes, endOf, fmtDate, funcs, todayStr } from '../data';
import { alarm, openUrl } from '../extra';

export type Slot = { id: string; label: string; text: string; memberIds: string[]; why?: string };

const DEF_SLOTS = ['Início do Culto', 'Oração Profética', 'Louvor', 'Momento de Oferta', 'Oração Kids', 'Oração pelo Ministrante', 'Ministração da Palavra'];
const DEF = {
  title: 'ESCALA DO CULTO DE CELEBRAÇÃO',
  intro: 'Prezados irmãos,\nSegue a escala de participação para o culto:',
  closing: 'Que o Senhor abençoe a cada um que estará servindo nesta noite. Pedimos a gentileza de que todos estejam presentes com antecedência, contribuindo para a organização e excelência do culto.',
  verse: '"Tudo, porém, seja feito com decência e ordem." (1 Coríntios 14:40)',
  bless: '🙏 Deus abençoe a todos.',
};

const sid = () => Math.random().toString(36).slice(2, 8);
const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Palavras que ligam cada momento do culto às funções/cargos das pessoas.
const KW: Record<string, string[]> = {
  inicio: ['lider', 'diacono', 'diaconisa', 'presbitero', 'cooperador', 'auxiliar', 'recepcao'],
  oracao: ['pastor', 'pastora', 'pr.', 'pra.', 'intercess', 'presbitero', 'evangelista', 'missionari'],
  profetic: ['pastor', 'pastora', 'pr.', 'pra.', 'apostolo', 'bispo', 'evangelista', 'intercess'],
  louvor: ['louvor', 'vocal', 'violao', 'guitarra', 'baixo', 'bateria', 'teclado', 'percuss'],
  oferta: ['tesour', 'ofert', 'diacono', 'diaconisa', 'secretaria'],
  kids: ['crianca', 'kids', 'infantil', 'bercario'],
  ministrante: ['pastor', 'pastora', 'pr.', 'pra.', 'apostolo', 'bispo', 'intercess', 'presbitero'],
  palavra: ['apostolo', 'bispo', 'pastor', 'pastora', 'pr.', 'pra.', 'pregador', 'evangelista', 'ministracao'],
};

export function cultoText(s: any) {
  const slots = (s.slots || []).filter((x: any) => (x.label || '').trim());
  const L: string[] = [];
  L.push('*' + (s.title || 'ESCALA DO CULTO').trim() + '*');
  if (s.date) L.push('📅 ' + fmtDate(s.date, true) + (s.start ? ' · ' + s.start : ''));
  L.push('');
  if ((s.intro || '').trim()) L.push(s.intro.trim());
  slots.forEach((x: any) => L.push('• ' + x.label.trim() + ': ' + ((x.text || '').trim() || '—')));
  if ((s.closing || '').trim()) { L.push(''); L.push(s.closing.trim()); }
  if ((s.verse || '').trim()) { L.push(''); L.push(s.verse.trim()); }
  if ((s.bless || '').trim()) L.push(s.bless.trim());
  return L.join('\n');
}

// Resumo mostrado dentro do cartão da escala.
export function CultoSummary({ s }: any) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const slots = (s.slots || []).filter((x: Slot) => (x.label || '').trim());
  const copy = () => { try { (navigator as any).clipboard.writeText(cultoText(s)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {} };
  return (
    <View style={{ backgroundColor: t.chip, borderRadius: 14, padding: 10, marginBottom: 8 }}>
      {slots.map((x: Slot) => (
        <View key={x.id} style={{ flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 2 }}>
          <Text style={{ color: t.mut, fontSize: 13 }}>{x.label}: </Text>
          <Text style={{ color: t.ink, fontSize: 13, fontWeight: '700' }}>{(x.text || '').trim() || '—'}</Text>
        </View>
      ))}
      {Platform.OS === 'web' && <Btn small kind="ghost" icon="copy-outline" title={copied ? 'Copiado ✓' : 'Copiar mensagem'} onPress={copy} />}
    </View>
  );
}

/* ---------- Sugestão automática (regras: histórico + função + rotatividade + disponibilidade) ---------- */
function suggest(slots: Slot[], o: { c: any; date: string; busy: Set<string>; existingId?: string; redo: boolean }): Slot[] {
  const { c, date, busy, existingId, redo } = o;
  const members: Member[] = c.members;
  const past = (c.schedules as any[]).filter((s) => s.kind === 'culto' && s.id !== existingId && Array.isArray(s.slots));
  const days = (a: string, b: string) => Math.abs(Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 864e5));
  const used = new Set<string>();
  if (!redo) slots.forEach((s) => { if (s.text.trim() || s.memberIds.length) s.memberIds.forEach((id) => used.add(id)); });

  return slots.map((sl) => {
    const filled = sl.text.trim() !== '' || sl.memberIds.length > 0;
    if (filled && !redo) return sl;
    const key = norm(sl.label);
    const hist = past.flatMap((p) => { const x = p.slots.find((y: any) => norm(y.label) === key); return x ? [{ date: p.date as string, text: (x.text || '') as string, ids: (x.memberIds || []) as string[] }] : []; });

    // Momento que sempre é preenchido com o mesmo texto (ex.: Louvor = Resgate): repete.
    const textOnly = hist.filter((h) => !h.ids.length && h.text.trim());
    if (hist.length && textOnly.length / hist.length >= 0.5) {
      const freq = new Map<string, number>();
      textOnly.forEach((h) => freq.set(h.text.trim(), (freq.get(h.text.trim()) || 0) + 1));
      const best = Array.from(freq.entries()).sort((a, b) => b[1] - a[1])[0][0];
      return { ...sl, text: best, memberIds: [], why: 'Repetido dos cultos anteriores' };
    }

    const kws = Object.keys(KW).filter((k) => key.includes(k)).flatMap((k) => KW[k]);
    const cands = members.map((m) => {
      if (busy.has(m.id) || used.has(m.id)) return null;
      const hay = norm(m.name + ' ' + funcs(m).join(' '));
      const fm = kws.some((k) => hay.includes(k));
      const mine = hist.filter((h) => h.ids.includes(m.id));
      const count = mine.length;
      const last = mine.map((h) => h.date).sort().pop();
      if (!fm && !count) return null;
      const since = last ? days(last, date) : 60;
      const score = (fm ? 4 : 0) + (count ? 2 : 0) + Math.min(since, 56) / 14 - count * 0.15;
      return { m, score, count, since, last };
    }).filter(Boolean) as any[];
    cands.sort((a, b) => b.score - a.score);
    const top = cands[0];
    if (!top) return { ...sl, why: 'Sem sugestão: nenhuma pessoa livre e compatível. Preencha à mão.' };
    used.add(top.m.id);
    return { ...sl, memberIds: [top.m.id], text: top.m.name, why: top.last ? `Última vez há ${top.since} dia(s) · já fez ${top.count}×` : 'Função compatível · ainda não fez este momento' };
  });
}

async function saveCulto(c: any, d: any, existing?: any) {
  const mid = c.ministry.id;
  const ref = existing ? doc(db, 'ministries', mid, 'schedules', existing.id) : doc(collection(db, 'ministries', mid, 'schedules'));
  const b = writeBatch(db);
  if (existing) b.update(ref, { ...d, updatedAt: serverTimestamp() });
  else b.set(ref, { ...d, conf: {}, createdBy: c.user.uid, createdAt: serverTimestamp() });
  const cur = (c.rsvps as any[]).filter((r) => r.scheduleId === ref.id);
  const snap = { ministryName: c.ministry.name, title: d.title, date: d.date, start: d.start, end: d.end, networkName: d.networkName || '', networkId: d.networkId || '' };
  cur.forEach((r) => {
    if (!d.memberIds.includes(r.memberId)) b.delete(doc(db, 'ministries', mid, 'rsvp', r.id));
    else b.update(doc(db, 'ministries', mid, 'rsvp', r.id), snap);
  });
  d.memberIds.filter((id: string) => !cur.some((r) => r.memberId === id)).forEach((id: string) => {
    const m = c.members.find((x: Member) => x.id === id);
    if (!m) return;
    b.set(doc(collection(db, 'ministries', mid, 'rsvp')), { ...snap, scheduleId: ref.id, memberId: id, memberName: m.name, status: 'pending', reason: '', createdAt: serverTimestamp() });
  });
  await b.commit();
}

/* ---------- Formulário da escala do culto ---------- */
export function CultoSheet({ c, visible, edit, onClose, nets }: any) {
  const t = useT();
  const existing = edit && edit.id ? edit : undefined;
  const [title, setTitle] = useState(DEF.title);
  const [netId, setNetId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [start, setStart] = useState('18:30');
  const [end, setEnd] = useState('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [intro, setIntro] = useState(DEF.intro);
  const [closing, setClosing] = useState(DEF.closing);
  const [verse, setVerse] = useState(DEF.verse);
  const [bless, setBless] = useState(DEF.bless);
  const [pick, setPick] = useState('');
  const [texts, setTexts] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busyS, setBusyS] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const last = [...(c.schedules as any[])].filter((s) => s.kind === 'culto').sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start))[0];
    const src = edit || null;
    const base: any[] = src?.slots || last?.slots || DEF_SLOTS.map((l) => ({ label: l }));
    setTitle(src?.title || last?.title || DEF.title);
    setDate(src?.date || todayStr()); setStart(src?.start || last?.start || '18:30'); setEnd(src?.end || '');
    setSlots(base.map((x: any) => ({ id: sid(), label: x.label, text: src?.slots ? x.text || '' : '', memberIds: src?.slots ? x.memberIds || [] : [] })));
    setIntro(src?.intro ?? last?.intro ?? DEF.intro); setClosing(src?.closing ?? last?.closing ?? DEF.closing);
    setVerse(src?.verse ?? last?.verse ?? DEF.verse); setBless(src?.bless ?? last?.bless ?? DEF.bless);
    setNetId(src?.networkId || last?.networkId || (nets.length === 1 ? nets[0].id : ''));
    setPick(''); setErr(''); setNote(''); setTexts(false);
  }, [visible]);

  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(start);
  const endV = valid ? endOf(start, end) : start;
  const busyAll = useMemo(() => (valid ? candidateClashes(c.schedules, c.unavs, c.members, c.members.map((m: Member) => m.id), date, start, endV, existing?.id) : []), [c.schedules, c.unavs, c.members, date, start, endV, existing?.id, valid, visible]);
  const busy = useMemo(() => new Set<string>(busyAll.map((x: any) => x.memberId)), [busyAll]);
  const chosen = Array.from(new Set(slots.flatMap((s) => s.memberIds)));
  const live = busyAll.filter((x: any) => chosen.includes(x.memberId));
  const preview = cultoText({ title, date, start, slots, intro, closing, verse, bless });

  const setSlot = (id: string, patch: Partial<Slot>) => setSlots(slots.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= slots.length) return; const a = [...slots]; [a[i], a[j]] = [a[j], a[i]]; setSlots(a); };
  const toggleMember = (sl: Slot, m: Member) => {
    const ids = sl.memberIds.includes(m.id) ? sl.memberIds.filter((x) => x !== m.id) : [...sl.memberIds, m.id];
    const names = ids.map((id) => c.members.find((x: Member) => x.id === id)?.name).filter(Boolean).join(', ');
    setSlot(sl.id, { memberIds: ids, text: ids.length ? names : sl.text, why: undefined });
  };
  const auto = (redo: boolean) => {
    const next = suggest(slots, { c, date, busy, existingId: existing?.id, redo });
    setSlots(next);
    const filled = next.filter((s) => s.why && !s.why.startsWith('Sem sugestão')).length;
    setNote(`${filled} momento(s) sugerido(s). Revise e ajuste antes de salvar.`);
  };

  const doSave = async () => {
    setBusyS(true); setErr('');
    try {
      const net = c.networks.find((n: Network) => n.id === netId);
      const clean = slots.filter((s) => s.label.trim()).map((s) => ({ id: s.id, label: s.label.trim(), text: s.text.trim(), memberIds: s.memberIds }));
      const ids = Array.from(new Set(clean.flatMap((s) => s.memberIds)));
      await saveCulto(c, { kind: 'culto', title: title.trim(), date, start, end: endV, memberIds: ids, networkId: netId, networkName: net?.name || '', slots: clean, intro: intro.trim(), closing: closing.trim(), verse: verse.trim(), bless: bless.trim() }, existing);
      onClose();
    } catch (x: any) { setErr(x.code === 'permission-denied' ? 'Sem permissão para esta rede.' : x.message || 'Erro ao salvar'); }
    finally { setBusyS(false); setAlertOpen(false); }
  };
  const save = () => {
    setErr('');
    if (!title.trim() || !valid) { setErr('Preencha o título, a data e o horário.'); return; }
    if (nets.length && !netId) { setErr('Escolha a rede desta escala.'); return; }
    if (!slots.some((s) => s.label.trim() && s.text.trim())) { setErr('Preencha ao menos um momento do culto.'); return; }
    if (live.length) { alarm(); setAlertOpen(true); return; }
    doSave();
  };
  const copy = () => { try { (navigator as any).clipboard.writeText(preview); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {} };

  return (
    <Sheet visible={visible} title={existing ? 'Editar escala do culto' : 'Escala do culto'} onClose={onClose}>
      {live.length > 0 && (
        <View style={{ backgroundColor: ALERT_RED, borderRadius: 14, padding: 12, marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="warning" color="#fff" size={22} /><Text style={{ color: '#fff', fontWeight: '800', marginLeft: 8, flex: 1 }}>ATENÇÃO: {live.length} pessoa(s) com choque de horário</Text></View>
        </View>
      )}
      <TextField label="Título da mensagem" value={title} onChangeText={setTitle} autoCapitalize="characters" />
      {nets.length > 0 && (
        <View style={{ marginBottom: 8 }}>
          <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Rede</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{nets.map((n: Network) => <Chip key={n.id} text={n.name} on={netId === n.id} onPress={() => setNetId(n.id)} />)}</View>
        </View>
      )}
      <DateField label="Data" value={date} onChange={setDate} />
      <DateField label="Início" kind="time" value={start} onChange={setStart} />
      <DateField label="Término (opcional; padrão 2h)" kind="time" value={end} onChange={setEnd} />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginVertical: 6 }}>
        <Btn icon="sparkles-outline" title="Gerar escala automática" onPress={() => auto(false)} />
        <Btn kind="ghost" icon="refresh-outline" title="Refazer tudo" onPress={() => auto(true)} />
        <Btn kind="ghost" icon="trash-bin-outline" title="Limpar" onPress={() => { setSlots(slots.map((s) => ({ ...s, text: '', memberIds: [], why: undefined }))); setNote(''); }} />
      </View>
      <Text style={{ color: t.mut, fontSize: 12, marginBottom: 8 }}>A sugestão usa o histórico dos cultos anteriores, a função de cada pessoa, a rotatividade e a disponibilidade. Só preenche o que está vazio (use “Refazer tudo” para recomeçar).</Text>
      {!!note && <Text style={{ color: t.ok, fontWeight: '700', marginBottom: 8 }}>✨ {note}</Text>}

      {slots.map((sl, i) => {
        const bad = sl.memberIds.some((id) => busy.has(id));
        const cl = busyAll.find((x: any) => sl.memberIds.includes(x.memberId));
        const opts = [...c.members].sort((a: Member, b: Member) => Number(busy.has(a.id)) - Number(busy.has(b.id)) || a.name.localeCompare(b.name));
        return (
          <View key={sl.id} style={{ borderWidth: bad ? 2 : 1, borderColor: bad ? ALERT_RED : t.line, borderRadius: 14, padding: 10, marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}><TextField value={sl.label} onChangeText={(v: string) => setSlot(sl.id, { label: v })} placeholder="Momento (ex.: Louvor)" autoCapitalize="sentences" /></View>
              <Pressable onPress={() => move(i, -1)} accessibilityLabel="Subir" style={{ padding: 8 }}><Icon name="arrow-up" size={18} color={t.mut} /></Pressable>
              <Pressable onPress={() => move(i, 1)} accessibilityLabel="Descer" style={{ padding: 8 }}><Icon name="arrow-down" size={18} color={t.mut} /></Pressable>
              <Pressable onPress={() => setSlots(slots.filter((x) => x.id !== sl.id))} accessibilityLabel="Remover momento" style={{ padding: 8 }}><Icon name="trash-outline" size={18} color={t.err} /></Pressable>
            </View>
            <TextField value={sl.text} onChangeText={(v: string) => setSlot(sl.id, { text: v, why: undefined })} placeholder="Quem participa (digite ou escolha pessoas)" autoCapitalize="words" />
            {!!sl.why && <Text style={{ color: t.mut, fontSize: 12, marginBottom: 4 }}>✨ {sl.why}</Text>}
            {bad && cl && <Text style={{ color: t.err, fontWeight: '700', fontSize: 12, marginBottom: 4 }}>⚠ Choque: {cl.items.map((x: any) => `${x.label} (${x.start}–${x.end})`).join(' | ')}</Text>}
            <Btn small kind="ghost" icon="people-outline" title={pick === sl.id ? 'Fechar lista' : 'Escolher pessoas'} onPress={() => setPick(pick === sl.id ? '' : sl.id)} />
            {pick === sl.id && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
                {opts.map((m: Member) => <Chip key={m.id} text={`${m.name}${busy.has(m.id) ? ' ⚠' : ''}`} on={sl.memberIds.includes(m.id)} onPress={() => toggleMember(sl, m)} />)}
                {opts.length === 0 && <Text style={{ color: t.mut }}>Cadastre pessoas em Administração.</Text>}
              </View>
            )}
          </View>
        );
      })}
      <Btn small kind="ghost" icon="add" title="Adicionar momento" onPress={() => setSlots([...slots, { id: sid(), label: '', text: '', memberIds: [] }])} />

      <View style={{ marginTop: 12 }}>
        <Pressable onPress={() => setTexts(!texts)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
          <Icon name={texts ? 'chevron-down' : 'chevron-forward'} size={18} color={t.ac} />
          <Text style={{ color: t.ac, fontWeight: '700', marginLeft: 6 }}>Textos da mensagem (abertura, encerramento, versículo)</Text>
        </Pressable>
        {texts && (
          <View>
            <TextField label="Abertura" value={intro} onChangeText={setIntro} multiline numberOfLines={3} autoCapitalize="sentences" />
            <TextField label="Encerramento" value={closing} onChangeText={setClosing} multiline numberOfLines={4} autoCapitalize="sentences" />
            <TextField label="Versículo" value={verse} onChangeText={setVerse} multiline numberOfLines={2} autoCapitalize="sentences" />
            <TextField label="Bênção final" value={bless} onChangeText={setBless} autoCapitalize="sentences" />
          </View>
        )}
      </View>

      <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginTop: 8, marginBottom: 6 }}>Prévia da mensagem</Text>
      <View style={{ backgroundColor: t.chip, borderRadius: 14, padding: 12 }}><Text selectable style={{ color: t.ink, fontSize: 13, lineHeight: 19 }}>{preview}</Text></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {Platform.OS === 'web' && <Btn small kind="ghost" icon="copy-outline" title={copied ? 'Copiado ✓' : 'Copiar'} onPress={copy} />}
        <Btn small kind="ghost" icon="logo-whatsapp" title="Enviar no WhatsApp" onPress={() => openUrl('https://wa.me/?text=' + encodeURIComponent(preview))} />
      </View>

      {!!err && <Text style={{ color: t.err, marginVertical: 8 }}>{err}</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
        <Btn kind={live.length ? 'danger' : 'solid'} icon={live.length ? 'warning' : 'save-outline'} title={busyS ? 'Salvando...' : live.length ? 'Salvar com choque...' : 'Salvar escala'} onPress={save} disabled={busyS} />
        <Btn kind="ghost" title="Cancelar" onPress={onClose} />
      </View>

      <AlertModal visible={alertOpen} title="CHOQUE DE ESCALA" subtitle={`${live.length} pessoa(s) já estão ocupadas em ${fmtDate(date)}, neste horário.`}
        items={live.map((x: any) => ({ title: x.name, lines: x.items.map((i: any) => `${i.label} · ${i.start}–${i.end}`) }))}
        onCancel={() => setAlertOpen(false)} onConfirm={doSave} />
    </Sheet>
  );
}