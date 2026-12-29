import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { collection, deleteField, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { ALERT_RED, AlertModal, Avatar, Btn, Card, Chip, DateField, Empty, Icon, Pill, Sheet, MenuRow, StickyBar, SegTabs, TextField, useT } from '../ui';
import { Clash, Member, Network, Schedule, bySched, candidateClashes, candidateWarnings, daysUntil, endOf, fmtDate, funcs, muid, todayStr } from '../data';
import { addDays, alarm, confirmar, downloadIcs, first, inviteText, netColor, openUrl, scheduleLink, shareText, statusOf, takeAction, shareNative, waLink } from '../extra';
import { CultoSheet, CultoSummary, cultoText, roleLine } from './Culto';

function NetPill({ name }: { name?: string }) {
  return <View style={{ backgroundColor: netColor(name), borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 6 }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{name || 'Sem área'}</Text></View>;
}

export async function respond(c: any, s: Schedule, m: Member, status: 'yes' | 'no' | 'pending', reason = '') {
  const mid = c.ministry.id;
  const b = writeBatch(db);
  const r = (c.rsvps as any[]).find((x) => x.scheduleId === s.id && x.memberId === m.id);
  if (r) b.update(doc(db, 'ministries', mid, 'rsvp', r.id), { status, reason, respondedAt: serverTimestamp() });
  const u = muid(m);
  if (u && u === c.user.uid) b.update(doc(db, 'ministries', mid, 'schedules', s.id), { [`conf.${u}`]: status === 'yes' });
  await b.commit();
}

async function saveOne(c: any, d: any, existing?: Schedule) {
  const mid = c.ministry.id;
  const ref = existing ? doc(db, 'ministries', mid, 'schedules', existing.id) : doc(collection(db, 'ministries', mid, 'schedules'));
  const b = writeBatch(db);
  const base = { title: d.title, date: d.date, start: d.start, end: d.end, memberIds: d.memberIds, networkId: d.networkId, networkName: d.networkName };
  if (existing) b.update(ref, { ...base, updatedAt: serverTimestamp() });
  else b.set(ref, { ...base, conf: {}, createdBy: c.user.uid, createdAt: serverTimestamp() });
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

async function removeSchedule(c: any, s: Schedule) {
  const mid = c.ministry.id;
  const b = writeBatch(db);
  b.delete(doc(db, 'ministries', mid, 'schedules', s.id));
  (c.rsvps as any[]).filter((r) => r.scheduleId === s.id).forEach((r) => b.delete(doc(db, 'ministries', mid, 'rsvp', r.id)));
  await b.commit();
}

/* ---------- Trocar pessoa (mostra só quem está livre) ---------- */
function Swap({ c, s, member, onClose }: any) {
  const t = useT();
  const [showBusy, setShowBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => c.members.filter((x: Member) => !(s.memberIds || []).includes(x.id)).map((x: Member) => ({
    m: x,
    free: candidateClashes(c.schedules, c.unavs, c.members, [x.id], s.date, s.start, s.end, s.id).length === 0,
    net: !!s.networkId && (x.networkIds || []).includes(s.networkId),
    fn: funcs(x).some((f) => funcs(member).includes(f)),
  })).sort((a: any, b: any) => Number(b.free) - Number(a.free) || Number(b.fn) - Number(a.fn) || Number(b.net) - Number(a.net) || a.m.name.localeCompare(b.m.name)), [c.members, c.schedules, c.unavs, s.id, member.id]);
  const list = rows.filter((r: any) => showBusy || r.free);

  const replace = async (x: Member) => {
    setBusy(true);
    try {
      const mid = c.ministry.id;
      const b = writeBatch(db);
      const upd: any = { memberIds: (s.memberIds || []).map((id: string) => (id === member.id ? x.id : id)) };
      const u = muid(member);
      if (u) upd[`conf.${u}`] = deleteField();
      b.update(doc(db, 'ministries', mid, 'schedules', s.id), upd);
      (c.rsvps as any[]).filter((r) => r.scheduleId === s.id && r.memberId === member.id).forEach((r) => b.delete(doc(db, 'ministries', mid, 'rsvp', r.id)));
      b.set(doc(collection(db, 'ministries', mid, 'rsvp')), { ministryName: c.ministry.name, title: s.title, date: s.date, start: s.start, end: s.end, networkName: s.networkName || '', networkId: s.networkId || '', scheduleId: s.id, memberId: x.id, memberName: x.name, status: 'pending', reason: '', createdAt: serverTimestamp() });
      await b.commit();
      onClose();
    } catch {} finally { setBusy(false); }
  };

  return (
    <Sheet visible title={`Trocar ${first(member.name)}`} onClose={onClose}>
      <Text style={{ color: t.mut, fontSize: 13, marginBottom: 10 }}>{s.title} · {fmtDate(s.date)} · {s.start}–{s.end}. Aparecem primeiro as pessoas livres neste horário, da mesma função e da mesma rede.</Text>
      <Chip text={showBusy ? 'Mostrando também os ocupados' : 'Mostrar também os ocupados'} on={showBusy} onPress={() => setShowBusy(!showBusy)} />
      {list.length === 0 && <Empty icon="people-outline" text="Ninguém livre neste horário." />}
      {list.map((r: any) => (
        <View key={r.m.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: t.line, flexWrap: 'wrap' }}>
          <Avatar name={r.m.name} size={36} />
          <View style={{ flex: 1, minWidth: 140, marginLeft: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
              <Text style={{ color: t.ink, fontWeight: '700' }}>{r.m.name}</Text>
              <Pill text={r.free ? 'Livre' : 'Ocupado'} color="#fff" bg={r.free ? t.ok : ALERT_RED} />
              {r.fn && <Pill text="mesma função" />}
              {r.net && <Pill text="da área" />}
            </View>
            <Text style={{ color: t.mut, fontSize: 12 }}>{funcs(r.m).join(' · ') || 'Sem função'}</Text>
          </View>
          <View style={{ flexDirection: 'row' }}>
            <Btn small kind="ghost" icon="logo-whatsapp" title="Perguntar" onPress={() => openUrl(waLink(r.m.phone, `Olá, ${first(r.m.name)}! Você consegue cobrir ${first(member.name)} em *${s.title}* (${fmtDate(s.date, true)}, ${s.start})? Se sim, me responda por aqui 🙏`))} />
            <Btn small title="Escalar" disabled={busy || !r.free} onPress={() => replace(r.m)} />
          </View>
        </View>
      ))}
    </Sheet>
  );
}

/* ---------- Cartão de escala ---------- */
export function ScheduleCard({ s, c, onEdit, onDup }: any) {
  const t = useT();
  const [invOpen, setInvOpen] = useState(false);
  const [decOpen, setDecOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [swapFor, setSwapFor] = useState<Member | null>(null);
  const [copied, setCopied] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const team: Member[] = (s.memberIds || []).map((id: string) => c.members.find((m: Member) => m.id === id)).filter(Boolean);
  const me: Member | undefined = c.me;
  const mine = !!me && (s.memberIds || []).includes(me.id);
  const myst = mine && me ? statusOf(s, me, c.rsvps) : 'pending';
  const st = (m: Member) => statusOf(s, m, c.rsvps);
  const nYes = team.filter((m) => st(m) === 'yes').length;
  const nNo = team.filter((m) => st(m) === 'no').length;
  const d = daysUntil(s.date);
  const dt = new Date(s.date + 'T12:00:00');
  const past = d < 0;
  const ks: Clash[] = c.clashes.filter((k: Clash) => k.a.scheduleId === s.id || k.b.scheduleId === s.id);
  const bad = new Set(ks.map((k) => k.memberId));
  const manage = c.canManage(s.networkId);
  const link = (m: Member) => { const r = (c.rsvps as any[]).find((x) => x.scheduleId === s.id && x.memberId === m.id); return r ? scheduleLink(c.ministry.id, r.id) : ''; };
  const ics = () => downloadIcs([{ id: s.id, title: s.title, date: s.date, start: s.start, end: s.end, desc: c.ministry.name + (s.networkName ? ' · ' + s.networkName : '') }], 'escala');
  const copy = (m: Member) => { try { (navigator as any).clipboard.writeText(link(m)); setCopied(m.id); setTimeout(() => setCopied(''), 1800); } catch {} };

  return (
    <Card style={{ padding: 0, overflow: 'hidden', borderColor: ks.length ? ALERT_RED : t.line, borderWidth: ks.length ? 2 : 1 }}>
      {ks.length > 0 && (
        <View style={{ backgroundColor: ALERT_RED, padding: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="warning" color="#fff" size={18} /><Text style={{ color: '#fff', fontWeight: '800', marginLeft: 6 }}>CHOQUE DE ESCALA</Text></View>
          {ks.map((k) => { const o = k.a.scheduleId === s.id ? k.b : k.a; return <Text key={k.key} style={{ color: '#fff', fontSize: 13, marginTop: 2 }}>{k.name} também está em: {o.label} ({o.start}–{o.end})</Text>; })}
        </View>
      )}
      {nNo > 0 && !past && (
        <View style={{ backgroundColor: '#B45309', paddingVertical: 6, paddingHorizontal: 10 }}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>⚠ {nNo} pessoa(s) não podem — precisa de substituto</Text></View>
      )}
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: 74, backgroundColor: past ? t.chip : netColor(s.networkName), alignItems: 'center', justifyContent: 'center', paddingVertical: 14 }}>
          <Text style={{ color: past ? t.mut : '#fff', fontSize: 26, fontWeight: '800' }}>{dt.getDate()}</Text>
          <Text style={{ color: past ? t.mut : '#fff', fontSize: 12, textTransform: 'uppercase' }}>{dt.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</Text>
        </View>
        <View style={{ flex: 1, padding: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
            <Text style={{ color: t.ink, fontSize: 17, fontWeight: '700', flexShrink: 1 }}>{s.title}</Text>
            <NetPill name={s.networkName} />
            {mine && <Pill text="Você" color={t.acx} bg={t.ac} />}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
            <Icon name="time-outline" size={15} color={t.mut} />
            <Text style={{ color: t.mut, fontSize: 13, marginLeft: 4 }}>{fmtDate(s.date)} · {s.start}–{s.end} · {past ? 'já passou' : d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `daqui a ${d} dias`}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
            {team.map((m) => (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 14, marginBottom: 8 }}>
                <Avatar name={m.name} size={30} check={st(m) === 'yes'} warn={bad.has(m.id) || st(m) === 'no'} />
                <View>
                  <Text style={{ color: t.ink, fontSize: 13, fontWeight: '600' }}>{first(m.name)}</Text>
                  <Text style={{ color: st(m) === 'no' ? t.err : t.mut, fontSize: 11, fontWeight: st(m) === 'no' ? '700' : '400' }}>{st(m) === 'no' ? 'Não pode' : (s.kind === 'culto' ? roleLine(s, m) : '') || funcs(m)[0] || 'Membro'}</Text>
                </View>
                {manage && !past && <Pressable onPress={() => setSwapFor(m)} accessibilityLabel="Trocar pessoa" style={{ marginLeft: 4, padding: 3 }}><Icon name="swap-horizontal-outline" size={16} color={t.ac} /></Pressable>}
              </View>
            ))}
            {team.length === 0 && <Text style={{ color: t.mut, fontSize: 13 }}>Ninguém escalado.</Text>}
            {s.kind === 'culto' && <View style={{ width: '100%' }}><CultoSummary s={s} /></View>}
          </View>
          <Text style={{ color: t.mut, fontSize: 12 }}>{nYes}/{team.length} confirmados{nNo ? ` · ${nNo} não pode(m)` : ''}</Text>
          <View style={{ marginTop: 8 }}>
            {mine && myst === 'pending' && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                <Btn icon="thumbs-up-outline" title="Confirmar presença" onPress={() => me && respond(c, s, me, 'yes').catch(() => {})} />
                <Btn kind="danger" icon="close-circle-outline" title="Não posso" onPress={() => setDecOpen(true)} />
              </View>
            )}
            {mine && myst === 'yes' && <Btn kind="ghost" icon="checkmark-circle" title="Confirmado ✓ (toque para desfazer)" onPress={() => me && respond(c, s, me, 'pending').catch(() => {})} />}
            {mine && myst === 'no' && <Btn kind="ghost" icon="arrow-undo-outline" title="Recusado — desfazer" onPress={() => me && respond(c, s, me, 'pending').catch(() => {})} />}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {manage && !past && <Btn small icon="paper-plane-outline" title="Avisar equipe" onPress={() => setInvOpen(true)} />}
              <Btn small kind="ghost" icon="share-social-outline" title="Compartilhar" onPress={() => shareNative(s.kind === 'culto' ? cultoText(s) : shareText(s, c), s.title)} />
              <Btn small kind="ghost" icon="ellipsis-horizontal" title="Mais" onPress={() => setMenuOpen(true)} />
            </View>
          </View>
        </View>
      </View>

      <Sheet visible={menuOpen} title="Mais ações" onClose={() => setMenuOpen(false)}>
        {Platform.OS === 'web' && <MenuRow icon="alarm-outline" label="Adicionar à agenda do celular" sub="Com lembretes de 2 dias e 2 horas" onPress={() => { setMenuOpen(false); ics(); }} />}
        <MenuRow icon="logo-whatsapp" label="Enviar pelo WhatsApp" onPress={() => { setMenuOpen(false); openUrl('https://wa.me/?text=' + encodeURIComponent(s.kind === 'culto' ? cultoText(s) : shareText(s, c))); }} />
        {manage && onEdit && <MenuRow icon="create-outline" label="Editar" onPress={() => { setMenuOpen(false); onEdit(s); }} />}
        {manage && onDup && <MenuRow icon="copy-outline" label="Duplicar para a próxima semana" onPress={() => { setMenuOpen(false); onDup(s); }} />}
        {manage && <MenuRow danger icon="trash-outline" label="Excluir escala" onPress={() => { setMenuOpen(false); if (confirmar('Excluir esta escala?')) removeSchedule(c, s).catch(() => {}); }} />}
      </Sheet>
      <Sheet visible={decOpen} title="Não posso nesta escala" onClose={() => setDecOpen(false)}>
        <Text style={{ color: t.mut, marginBottom: 10 }}>{s.title} · {fmtDate(s.date)} · {s.start}. O líder será avisado e vai procurar um substituto.</Text>
        <TextField label="Motivo (opcional)" value={reason} onChangeText={setReason} placeholder="Ex.: viagem, trabalho" autoCapitalize="sentences" />
        <View style={{ flexDirection: 'row' }}>
          <Btn kind="danger" icon="close-circle-outline" title="Confirmar que não posso" onPress={async () => { if (me) await respond(c, s, me, 'no', reason.trim().slice(0, 200)).catch(() => {}); setDecOpen(false); setReason(''); }} />
          <Btn kind="ghost" title="Voltar" onPress={() => setDecOpen(false)} />
        </View>
      </Sheet>

      <Sheet visible={invOpen} title="Avisar a equipe" onClose={() => setInvOpen(false)}>
        <Text style={{ color: t.mut, fontSize: 13, marginBottom: 10 }}>Cada pessoa recebe um link único para confirmar ou recusar, sem precisar de login. O WhatsApp abre com a mensagem pronta. Toque em enviar.</Text>
        {team.map((m) => {
          const l = link(m);
          const status = st(m);
          return (
            <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: t.line, flexWrap: 'wrap' }}>
              <Avatar name={m.name} size={36} check={status === 'yes'} />
              <View style={{ flex: 1, minWidth: 130, marginLeft: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                  <Text style={{ color: t.ink, fontWeight: '700' }}>{m.name}</Text>
                  <Pill text={status === 'yes' ? 'Confirmou' : status === 'no' ? 'Não pode' : 'Sem resposta'} color={status === 'pending' ? t.ink : '#fff'} bg={status === 'yes' ? t.ok : status === 'no' ? ALERT_RED : t.chip} />
                </View>
                <Text style={{ color: t.mut, fontSize: 12 }}>{m.phone || 'Sem telefone cadastrado'}</Text>
              </View>
              {l ? (
                <View style={{ flexDirection: 'row' }}>
                  <Btn small icon="logo-whatsapp" title="WhatsApp" onPress={() => openUrl(waLink(m.phone, inviteText(m.name, s, c.ministry.name, l) + (s.kind === 'culto' && roleLine(s, m) ? '\n\nSua parte: ' + roleLine(s, m) : '')))} />
                  {Platform.OS === 'web' && <Btn small kind="ghost" icon="copy-outline" title={copied === m.id ? 'Copiado ✓' : 'Link'} onPress={() => copy(m)} />}
                </View>
              ) : <Text style={{ color: t.mut, fontSize: 12 }}>Abra Editar e salve para gerar o link.</Text>}
            </View>
          );
        })}
      </Sheet>

      {swapFor && <Swap c={c} s={s} member={swapFor} onClose={() => setSwapFor(null)} />}
    </Card>
  );
}

/* ---------- Tela de escalas ---------- */
export function Escalas(c: any) {
  const t = useT();
  const [tab, setTab] = useState<'up' | 'past'>('up');
  const [mineOnly, setMineOnly] = useState(false);
  const [cultoOpen, setCultoOpen] = useState(false);
  const [cultoEdit, setCultoEdit] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [edit, setEdit] = useState<Schedule | null>(null);
  const [title, setTitle] = useState('');
  const [netId, setNetId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [start, setStart] = useState('18:30');
  const [end, setEnd] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [repeat, setRepeat] = useState(false);
  const [weeks, setWeeks] = useState(4);
  const [onlyFree, setOnlyFree] = useState(false);
  const [fn, setFn] = useState('');
  const [conf, setConf] = useState<any[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const today = todayStr();
  const nets: Network[] = c.networks.filter((n: Network) => c.isAdmin || (n.leaderUids || []).includes(c.user.uid));
  const canCreate = c.isAdmin || nets.length > 0;
  const list = [...c.schedules].filter((s: Schedule) => (!c.netFilter || s.networkId === c.netFilter) && (!mineOnly || (c.me && (s.memberIds || []).includes(c.me.id)))).sort(bySched);
  const shown = tab === 'up' ? list.filter((s: Schedule) => s.date >= today) : list.filter((s: Schedule) => s.date < today).reverse();
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(start);
  const endV = valid ? endOf(start, end) : start;
  const busyAll = useMemo(() => (valid ? candidateClashes(c.schedules, c.unavs, c.members, c.members.map((m: Member) => m.id), date, start, endV, edit?.id, { networkId: netId }) : []), [c.schedules, c.unavs, c.members, c.networks, c.rules, netId, date, start, endV, edit?.id, valid]);
  const busyMap = new Map(busyAll.map((x) => [x.memberId, x]));
  const liveSel = busyAll.filter((x) => sel.includes(x.memberId));
  const warnSel = useMemo(() => (valid && sel.length ? candidateWarnings(c.schedules, c.unavs, c.members, sel, date, start, endV, edit?.id, { networkId: netId }) : []), [c.schedules, c.unavs, c.members, c.networks, c.rules, netId, sel, date, start, endV, edit?.id, valid]);
  const fnList = Array.from(new Set(c.members.flatMap((m: Member) => funcs(m)))) as string[];
  const ordered = [...c.members]
    .filter((m: Member) => (!fn || funcs(m).includes(fn)) && (!onlyFree || !busyMap.has(m.id) || sel.includes(m.id)))
    .sort((a: Member, b: Member) => {
      const na = netId && (a.networkIds || []).includes(netId) ? 0 : 1;
      const nb = netId && (b.networkIds || []).includes(netId) ? 0 : 1;
      return na - nb || Number(busyMap.has(a.id)) - Number(busyMap.has(b.id)) || a.name.localeCompare(b.name);
    });

  const openForm = (s?: Schedule, dup = false) => {
    const base = s || null;
    setEdit(base && !dup ? base : null);
    setTitle(base?.title || ''); setDate(base ? (dup ? addDays(base.date, 7) : base.date) : todayStr());
    setStart(base?.start || '18:30'); setEnd(base?.end || ''); setSel(base?.memberIds || []);
    setRepeat(false); setWeeks(4); setOnlyFree(false); setFn(''); setErr('');
    setNetId(base?.networkId || (c.netFilter && nets.some((n) => n.id === c.netFilter) ? c.netFilter : nets.length === 1 ? nets[0].id : ''));
    setOpen(true);
  };

  const doSave = async (dates: string[]) => {
    setBusy(true); setErr('');
    try {
      const net = c.networks.find((n: Network) => n.id === netId);
      for (let i = 0; i < dates.length; i++) {
        await saveOne(c, { title: title.trim(), date: dates[i], start, end: endV, memberIds: sel, networkId: netId, networkName: net?.name || '' }, i === 0 ? edit || undefined : undefined);
      }
      setOpen(false);
    } catch (x: any) { setErr(x.code === 'permission-denied' ? 'Sem permissão para esta área.' : x.message || 'Erro'); }
    finally { setBusy(false); setAlertOpen(false); }
  };

  useEffect(() => {
    const a = takeAction();
    if (a === 'nova' && canCreate) openForm();
    if (a === 'culto' && canCreate) { setCultoEdit(null); setCultoOpen(true); }
  }, []);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const h = () => { if (canCreate) openForm(); };
    window.addEventListener('cresgate-newsched', h);
    return () => window.removeEventListener('cresgate-newsched', h);
  });
  const dates = repeat && !edit ? Array.from({ length: weeks }, (_, i) => addDays(date, 7 * i)) : [date];
  const save = () => {
    setErr('');
    if (!title.trim() || !valid) { setErr('Preencha o nome, a data e o horário.'); return; }
    if (nets.length && !netId) { setErr('Escolha a área desta escala.'); return; }
    if (!sel.length) { setErr('Escolha ao menos uma pessoa.'); return; }
    const all = dates.flatMap((d) => candidateClashes(c.schedules, c.unavs, c.members, sel, d, start, endV, edit?.id, { networkId: netId }).map((x) => ({ ...x, d })));
    if (all.length) { alarm(); setConf(all); setAlertOpen(true); return; }
    doSave(dates);
  };
  const confItems = Object.values(conf.reduce((acc: any, x: any) => {
    (acc[x.memberId] = acc[x.memberId] || { title: x.name, lines: [] }).lines.push(...x.items.map((i: any) => `${fmtDate(x.d)} · ${i.label} (${i.start}–${i.end})`));
    return acc;
  }, {}));

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', width: '100%', marginBottom: 8 }}>
          <View style={{ flex: 1, minWidth: 240 }}><SegTabs value={tab} onChange={(v: string) => setTab(v as any)} items={[['up', 'Próximas'], ['past', 'Anteriores']]} /></View>
          <Pressable onPress={() => c.go('panorama')} accessibilityRole="button" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 }}><Icon name="grid-outline" size={18} color={t.ac} /><Text style={{ color: t.ac, fontWeight: '800', marginLeft: 6 }}>Panorama</Text></Pressable>
        </View>
        <Chip icon="person-outline" text="Só as minhas" on={mineOnly} onPress={() => setMineOnly(!mineOnly)} />
        {canCreate && <View style={{ marginLeft: 'auto', flexDirection: 'row', flexWrap: 'wrap' }}><Btn icon="sparkles-outline" title="Escala do culto" onPress={() => { setCultoEdit(null); setCultoOpen(true); }} /><Btn kind="ghost" icon="add" title="Nova escala" onPress={() => openForm()} /></View>}
      </View>
      {c.networks.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          <Chip text="Todas as áreas" on={!c.netFilter} onPress={() => c.setNetFilter('')} />
          {c.networks.map((n: Network) => <Chip key={n.id} text={n.name} on={c.netFilter === n.id} onPress={() => c.setNetFilter(n.id)} />)}
        </View>
      )}
      {!canCreate && <Text style={{ color: t.mut, marginVertical: 8 }}>Só administradores e líderes de área criam escalas. Você confirma sua presença nas suas.</Text>}
      <View style={{ height: 10 }} />
      {shown.length === 0 ? <Empty title={tab === 'up' ? 'Lista vazia.' : 'Nada por aqui.'} icon="calendar-outline" text={tab === 'up' ? (canCreate ? 'Para cadastrar uma escala, toque no botão + Escala.' : 'Quando você for escalado, a escala aparece aqui.') : 'As escalas que já passaram aparecem aqui.'} /> : shown.map((s: Schedule) => <ScheduleCard key={s.id} s={s} c={c} onEdit={(x: any) => (x.kind === 'culto' ? (setCultoEdit(x), setCultoOpen(true)) : openForm(x))} onDup={(x: any) => (x.kind === 'culto' ? (setCultoEdit({ ...x, id: undefined, __dup: true, date: addDays(x.date, 7) }), setCultoOpen(true)) : openForm(x, true))} />)}

      <Sheet visible={open} title={edit ? 'Editar escala' : 'Nova escala'} onClose={() => setOpen(false)}>
        {liveSel.length > 0 && (
          <View style={{ backgroundColor: ALERT_RED, borderRadius: 14, padding: 12, marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="warning" color="#fff" size={22} /><Text style={{ color: '#fff', fontWeight: '800', marginLeft: 8, flex: 1 }}>ATENÇÃO: {liveSel.length} pessoa(s) com choque de horário</Text></View>
            <Text style={{ color: '#fff', fontSize: 12, marginTop: 4 }}>Veja as marcações em vermelho abaixo. Ajuste a escala ou salve mesmo assim.</Text>
          </View>
        )}
        {warnSel.length > 0 && (
          <View style={{ backgroundColor: '#FEF3C7', borderColor: '#D97706', borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 12 }}>
            <Text style={{ color: '#7C2D12', fontWeight: '800' }}>⚠ Atenção (não bloqueia): {warnSel.length} pessoa(s)</Text>
            {warnSel.map((w: any) => <Text key={w.memberId} style={{ color: '#7C2D12', fontSize: 13 }}>• {w.name}: {w.notes.join('; ')}</Text>)}
          </View>
        )}
        <TextField label="Nome do compromisso" value={title} onChangeText={setTitle} placeholder="Ex.: Culto de Celebração" autoCapitalize="sentences" />
        {nets.length > 0 && (
          <View style={{ marginBottom: 8 }}>
            <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Área</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{nets.map((n) => <Chip key={n.id} text={n.name} on={netId === n.id} onPress={() => setNetId(n.id)} />)}</View>
          </View>
        )}
        <DateField label="Data" value={date} onChange={setDate} />
        <DateField label="Início" kind="time" value={start} onChange={setStart} />
        <DateField label="Término (opcional; padrão 2h)" kind="time" value={end} onChange={setEnd} />
        {!edit && (
          <View style={{ marginBottom: 8 }}>
            <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Repetição</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              <Chip text="Não repetir" on={!repeat} onPress={() => setRepeat(false)} />
              <Chip icon="repeat-outline" text="Toda semana" on={repeat} onPress={() => setRepeat(true)} />
              {repeat && [4, 8, 12].map((w) => <Chip key={w} text={`${w} semanas`} on={weeks === w} onPress={() => setWeeks(w)} />)}
            </View>
            {repeat && <Text style={{ color: t.mut, fontSize: 12 }}>Serão criadas {weeks} escalas, a primeira em {fmtDate(date)}.</Text>}
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
          <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, flex: 1 }}>Quem vai participar ({sel.length})</Text>
          <Pressable onPress={() => setSel(sel.length === c.members.length ? [] : c.members.map((m: Member) => m.id))}><Text style={{ color: t.ac, fontWeight: '700', fontSize: 13 }}>{sel.length === c.members.length ? 'Limpar' : 'Selecionar todos'}</Text></Pressable>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Chip icon="checkmark-circle-outline" text="Só quem está livre" on={onlyFree} onPress={() => setOnlyFree(!onlyFree)} />
          {fnList.slice(0, 14).map((f) => <Chip key={f} text={f} on={fn === f} onPress={() => setFn(fn === f ? '' : f)} />)}
        </View>
        {c.members.length === 0 && <Text style={{ color: t.mut, marginBottom: 8 }}>Cadastre as pessoas em Administração primeiro.</Text>}
        {ordered.map((m: Member) => {
          const on = sel.includes(m.id);
          const cl = busyMap.get(m.id);
          const inNet = !!netId && (m.networkIds || []).includes(netId);
          return (
            <Pressable key={m.id} onPress={() => setSel(on ? sel.filter((x) => x !== m.id) : [...sel, m.id])} style={{ padding: 8, borderRadius: 14, backgroundColor: on ? t.chip : 'transparent', marginBottom: 4, borderWidth: cl && on ? 2 : 0, borderColor: ALERT_RED }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Avatar name={m.name} size={34} warn={!!cl && on} />
                <View style={{ flex: 1, marginLeft: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                    <Text style={{ color: t.ink, fontWeight: '600' }}>{m.name}</Text>
                    <Pill text={cl ? 'Ocupado' : 'Livre'} color="#fff" bg={cl ? ALERT_RED : t.ok} />
                    {inNet && <Pill text="da área" />}
                  </View>
                  <Text style={{ color: t.mut, fontSize: 12 }}>{funcs(m).join(' · ') || 'Sem função'}</Text>
                </View>
                <Icon name={on ? 'checkbox' : 'square-outline'} color={on ? t.ac : t.mut} size={24} />
              </View>
              {cl && on && <Text style={{ color: t.err, fontWeight: '700', fontSize: 12, marginTop: 6 }}>⚠ Choque: {cl.items.map((i: any) => `${i.label} (${i.start}–${i.end})`).join(' | ')}</Text>}
            </Pressable>
          );
        })}
        {!!err && <Text style={{ color: t.err, marginVertical: 8 }}>{err}</Text>}
        <StickyBar>
          <Btn kind={liveSel.length ? 'danger' : 'solid'} icon={liveSel.length ? 'warning' : 'save-outline'} title={busy ? 'Salvando...' : liveSel.length ? 'Salvar com choque...' : repeat && !edit ? `Salvar ${weeks} escalas` : 'Salvar escala'} onPress={save} disabled={busy} />
          <Btn kind="ghost" title="Cancelar" onPress={() => setOpen(false)} />
        </StickyBar>
      </Sheet>

      <CultoSheet c={c} visible={cultoOpen} edit={cultoEdit} nets={nets} onClose={() => setCultoOpen(false)} />
      <AlertModal visible={alertOpen} title="CHOQUE DE ESCALA" subtitle={`${conf.length} choque(s) encontrado(s) com as pessoas escolhidas.`}
        items={confItems} onCancel={() => setAlertOpen(false)} onConfirm={() => doSave(dates)} />
    </View>
  );
}