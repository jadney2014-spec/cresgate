import { useEffect, useMemo, useRef, useState } from 'react';
import Admin from './Admin';
import { Fab } from '../ui';
import { MinisterioV2 } from './Ministerio2';
import { MensagensV2 } from './Mensagens2';
import { AccessCard, useAllowedSync, useAutoJoin } from '../access';
import { InstallBanner } from '../Install';
import { setRuleCtx } from '../data';
import { HomeV2, RedesV2, Relatorios, GlobalLayer, NavBadge } from './Hub';
import { RedesV3 } from './RedesV3';
import { askDeleteAccount } from '../account';
import { VisaoV2 } from './VisaoV2';
import { ScheduleCard, Escalas } from './Escalas';
import { Calendario, Indisp, NotifSheet } from './Extras';
import { buildNotifs, notifyNew, openSearch, readSeen, sortNets } from '../extra';
import { Linking, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { User, signOut } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, limit, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { ALERT_RED, AlertModal, Avatar, Btn, Card, Chip, DateField, Empty, Icon, Pill, Section, Sheet, StickyBar, TextField, useKeyboardOpen, useT } from '../ui';
import { CATALOG, Clash, Member, Ministry, Msg, Network, Notice, SUGGESTED_NETWORKS, Schedule, Unav, addUnav, allClashes, bySched, candidateClashes, createMinistry, createSuggestedNetworks, daysUntil, deleteNetwork, emailOf, endOf, fmtDate, funcs, joinMinistry, leaveMinistry, leadersOf, muid, removeMember, saveMember, saveNetwork, saveSchedule, setAdmin, todayStr, useList } from '../data';

const NAV1 = [['inicio', 'Início', 'home-outline'], ['escalas', 'Escalas', 'calendar-outline'], ['redes', 'Áreas', 'git-network-outline'], ['mensagens', 'Mensagens', 'chatbubble-ellipses-outline'], ['ministerio', 'Ministério', 'people-outline']];
const NAV2 = [['visao', 'Visão geral', 'grid-outline'], ['avisos', 'Avisos', 'megaphone-outline'], ['indisp', 'Indisponibilidades', 'ban-outline'], ['panorama', 'Panorama de escalas', 'bar-chart-outline'], ['aniversarios', 'Aniversariantes', 'gift-outline'], ['calendario', 'Calendário', 'calendar-number-outline'], ['admin', 'Administração', 'shield-checkmark-outline']];
const NAV3 = [['config', 'Configurações', 'settings-outline']];
const BAR = ['inicio', 'escalas', 'redes', 'ministerio'];
const TITLES: Record<string, string> = { perfil: 'Perfil', ...Object.fromEntries([...NAV1, ...NAV2, ...NAV3].map((n) => [n[0], n[1]])) };

const first = (s?: string) => (s || '').split(' ')[0];
const confirmar = (msg: string) => (Platform.OS === 'web' ? window.confirm(msg) : true);
const openUrl = (u: string) => Linking.openURL(u).catch(() => {});
const hue = (s: string) => { let h = 0; for (const ch of s || 'x') h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
const netColor = (name?: string) => `hsl(${hue(name || 'sem área')}, 55%, 42%)`;
const groupIcon = (f: string) => CATALOG.find((g) => g.items.includes(f))?.icon || 'ribbon-outline';

// Som e vibração para chamar atenção no choque de escala.
function alarm() {
  if (Platform.OS !== 'web') return;
  try {
    (navigator as any).vibrate && (navigator as any).vibrate([200, 100, 200]);
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    const a = new AC();
    [0, 0.25].forEach((d) => {
      const o = a.createOscillator(); const g = a.createGain();
      o.type = 'square'; o.frequency.value = 880; g.gain.value = 0.12;
      o.connect(g); g.connect(a.destination);
      o.start(a.currentTime + d); o.stop(a.currentTime + d + 0.18);
    });
  } catch {}
}

function NetPill({ name }: { name?: string }) {
  return <View style={{ backgroundColor: netColor(name), borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 6 }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{name || 'Sem área'}</Text></View>;
}

function Kpi({ icon, label, value, sub, warn, onPress }: any) {
  const t = useT();
  return (
    <Pressable onPress={onPress} style={{ flexGrow: 1, flexBasis: 200, marginRight: 10, marginBottom: 10, backgroundColor: t.card, borderWidth: warn ? 2 : 1, borderColor: warn ? ALERT_RED : t.line, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: warn ? ALERT_RED : t.ac, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Icon name={icon} color="#fff" size={22} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.mut, fontSize: 12 }}>{label}</Text>
        <Text numberOfLines={1} style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>{value}</Text>
        {!!sub && <Text numberOfLines={1} style={{ color: t.mut, fontSize: 12 }}>{sub}</Text>}
      </View>
    </Pressable>
  );
}

function shareText(s: Schedule, c: any) {
  const team = (s.memberIds || []).map((id) => c.members.find((m: Member) => m.id === id)).filter(Boolean);
  return `*${s.title}*${s.networkName ? ' (' + s.networkName + ')' : ''}\n${fmtDate(s.date, true)} · ${s.start}–${s.end}\n\n*Equipe*\n` + team.map((m: Member) => `• ${m.name}${funcs(m).length ? ' – ' + funcs(m).join(', ') : ''}`).join('\n') + `\n\n(${c.ministry.name})`;
}

/* ---------- Cartão de escala ---------- */
function OldScheduleCard({ s, c, onEdit }: any) {
  const t = useT();
  const team: Member[] = (s.memberIds || []).map((id: string) => c.members.find((m: Member) => m.id === id)).filter(Boolean);
  const mine = !!c.me && (s.memberIds || []).includes(c.me.id);
  const ok = !!s.conf?.[c.user.uid];
  const n = team.filter((m) => !!s.conf?.[muid(m)]).length;
  const d = daysUntil(s.date);
  const dt = new Date(s.date + 'T12:00:00');
  const ks: Clash[] = c.clashes.filter((k: Clash) => k.a.scheduleId === s.id || k.b.scheduleId === s.id);
  const bad = new Set(ks.map((k) => k.memberId));
  const manage = c.canManage(s.networkId);
  const toggle = () => updateDoc(doc(db, 'ministries', c.ministry.id, 'schedules', s.id), { [`conf.${c.user.uid}`]: !ok }).catch(() => {});
  const past = d < 0;
  return (
    <Card style={{ padding: 0, overflow: 'hidden', borderColor: ks.length ? ALERT_RED : t.line, borderWidth: ks.length ? 2 : 1 }}>
      {ks.length > 0 && (
        <View style={{ backgroundColor: ALERT_RED, padding: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="warning" color="#fff" size={18} /><Text style={{ color: '#fff', fontWeight: '800', marginLeft: 6 }}>CHOQUE DE ESCALA</Text></View>
          {ks.map((k) => { const o = k.a.scheduleId === s.id ? k.b : k.a; return <Text key={k.key} style={{ color: '#fff', fontSize: 13, marginTop: 2 }}>{k.name} também está em: {o.label} ({o.start}–{o.end})</Text>; })}
        </View>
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
                <Avatar name={m.name} size={30} check={!!s.conf?.[muid(m)]} warn={bad.has(m.id)} />
                <View><Text style={{ color: t.ink, fontSize: 13, fontWeight: '600' }}>{first(m.name)}</Text><Text style={{ color: t.mut, fontSize: 11 }}>{funcs(m)[0] || 'Membro'}</Text></View>
              </View>
            ))}
            {team.length === 0 && <Text style={{ color: t.mut, fontSize: 13 }}>Ninguém escalado.</Text>}
          </View>
          <Text style={{ color: t.mut, fontSize: 12 }}>{n}/{team.length} confirmados</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {mine && <Btn small icon={ok ? 'checkmark-circle' : 'thumbs-up-outline'} kind={ok ? 'ghost' : 'solid'} title={ok ? 'Confirmado' : 'Confirmar presença'} onPress={toggle} />}
            <Btn small kind="ghost" icon="logo-whatsapp" title="Compartilhar" onPress={() => openUrl('https://wa.me/?text=' + encodeURIComponent(shareText(s, c)))} />
            {manage && <Btn small kind="ghost" icon="create-outline" title="Editar" onPress={() => onEdit && onEdit(s)} />}
            {manage && <Btn small kind="danger" icon="trash-outline" title="Excluir" onPress={() => { if (confirmar('Excluir esta escala?')) deleteDoc(doc(db, 'ministries', c.ministry.id, 'schedules', s.id)).catch(() => {}); }} />}
          </View>
        </View>
      </View>
    </Card>
  );
}

/* ---------- Adicionar ministério (criar ou entrar com código) ---------- */
function MinistrySheet({ c, visible, onClose }: any) {
  const t = useT();
  const [tab, setTab] = useState<'new' | 'join'>('join');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setErr('');
    try {
      if (tab === 'new') { if (!name.trim()) throw new Error('Digite o nome do ministério.'); c.select(await createMinistry(c.user, name.trim())); }
      else c.select(await joinMinistry(c.user, code));
      onClose(); setName(''); setCode('');
    } catch (e: any) { setErr(e.code === 'permission-denied' ? 'Sem permissão. Confira as regras do Firestore.' : e.message || 'Erro'); }
    finally { setBusy(false); }
  };
  return (
    <Sheet visible={visible} title="Adicionar ministério" onClose={onClose}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 }}>
        <Chip text="Entrar na minha igreja" on={tab === 'join'} onPress={() => setTab('join')} />
        <Chip text="Criar novo" on={tab === 'new'} onPress={() => setTab('new')} />
      </View>
      {tab === 'new' ? <TextField label="Nome do ministério" value={name} onChangeText={setName} placeholder="Ex.: Comunidade Cristã Resgate" autoCapitalize="words" />
        : <Text style={{ color: t.mut, fontSize: 13, marginBottom: 8 }}>Use o mesmo e-mail que a liderança cadastrou para você. Se ele estiver cadastrado e confirmado, você entra direto.</Text>}
      {!!err && <Text style={{ color: t.err, marginBottom: 8 }}>{err}</Text>}
      <View style={{ flexDirection: 'row' }}><Btn title={busy ? 'Salvando...' : tab === 'new' ? 'Criar ministério' : 'Entrar'} onPress={submit} disabled={busy} /></View>
    </Sheet>
  );
}

/* ---------- Início ---------- */
function Home(c: any) {
  const t = useT();
  const [add, setAdd] = useState(false);
  const today = todayStr();
  const mine = c.me ? c.schedules.filter((s: Schedule) => (s.memberIds || []).includes(c.me.id) && s.date >= today).sort(bySched) : [];
  const pend = mine.filter((s: Schedule) => !s.conf?.[c.user.uid]).length;
  const mo = String(new Date().getMonth() + 1).padStart(2, '0');
  const bd = c.members.filter((m: Member) => m.bday && m.bday.startsWith(mo)).sort((a: Member, b: Member) => (a.bday || '').localeCompare(b.bday || ''));
  const notice = [...c.notices].sort((a: Notice, b: Notice) => b.date.localeCompare(a.date))[0];
  const next = mine[0];
  return (
    <View>
      <Text style={{ color: t.ink, fontSize: 24, fontWeight: '800' }}>Olá, {first(c.me?.name || c.user.displayName || c.user.email)} 👋</Text>
      <Text style={{ color: t.mut, marginTop: 2 }}>Veja o que está por vir.</Text>

      {c.ministries.length === 0 ? (
        <View style={{ marginTop: 20 }}>
          <Empty icon="people-circle-outline" text="Você ainda não participa de nenhum ministério. Entre com o código enviado pelo administrador ou crie o seu." action={<View style={{ flexDirection: 'row', marginTop: 10 }}><Btn icon="add" title="Entrar ou criar" onPress={() => setAdd(true)} /></View>} />
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 }}>
            <Kpi icon="calendar-outline" label="Próxima escala" value={next ? `${fmtDate(next.date)} · ${next.start}` : 'Nenhuma'} sub={next?.title} onPress={() => c.go('escalas')} />
            <Kpi icon="thumbs-up-outline" label="Aguardando sua confirmação" value={String(pend)} sub={pend ? 'Toque para confirmar' : 'Tudo em dia'} onPress={() => c.go('escalas')} />
            <Kpi icon="warning" warn={c.clashes.length > 0} label="Choques de escala" value={String(c.clashes.length)} sub={c.clashes.length ? 'Toque para ver' : 'Nenhum choque'} onPress={() => c.showClashes()} />
          </View>

          <Card style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center' }}>
            <Avatar name={c.ministry.name} size={50} />
            <View style={{ flex: 1, marginLeft: 6 }}>
              <Text style={{ color: t.ink, fontSize: 17, fontWeight: '800' }}>{c.ministry.name}</Text>
              <Text style={{ color: t.mut, fontSize: 13 }}>{c.members.length} pessoas · {c.networks.length} redes</Text>
            </View>
            <Btn small kind="ghost" title="+ Ministério" onPress={() => setAdd(true)} />
          </Card>

          <Section icon="git-network-outline" title="Áreas" count={c.networks.length} link="Ver todas" onLink={() => c.go('redes')}>
            {c.networks.length === 0 ? (
              <Empty icon="git-network-outline" text={c.isAdmin ? 'Crie as redes da igreja (Jovens, Mulheres, Culto de Celebração, Recepção...) para organizar as escalas.' : 'Nenhuma área criada ainda.'} action={c.isAdmin ? <View style={{ flexDirection: 'row', marginTop: 8 }}><Btn small icon="add" title="Criar áreas" onPress={() => c.go('redes')} /></View> : undefined} />
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {c.networks.map((n: Network) => (
                  <Pressable key={n.id} onPress={() => { c.setNetFilter(n.id); c.go('escalas'); }} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12, marginRight: 8, marginBottom: 8 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: netColor(n.name), marginRight: 8 }} />
                    <Text style={{ color: t.ink, fontWeight: '600' }}>{n.name}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </Section>

          <Section icon="megaphone-outline" title="Avisos" link="Ver todos" onLink={() => c.go('avisos')}>
            <Card><Text style={{ color: notice ? t.ink : t.mut }}>{notice ? notice.text : 'Nenhum aviso em destaque.'}</Text></Card>
          </Section>

          <Section icon="calendar-outline" title="Minhas escalas" count={mine.length} link="Ver todas" onLink={() => c.go('escalas')}>
            {mine.length === 0 ? <Empty icon="calendar-clear-outline" text="Você não está em nenhuma escala próxima." /> : mine.slice(0, 3).map((s: Schedule) => <ScheduleCard key={s.id} s={s} c={c} />)}
          </Section>

          <Section icon="gift-outline" title="Aniversariantes do mês" count={bd.length} link="Ver todos" onLink={() => c.go('aniversarios')}>
            {bd.length === 0 ? <Text style={{ color: t.mut }}>Ninguém neste mês.</Text> : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {bd.map((m: Member) => (<View key={m.id} style={{ alignItems: 'center', marginRight: 18, marginBottom: 8 }}><Avatar name={m.name} size={56} /><Text style={{ color: t.ink, fontSize: 12, marginTop: 4 }}>{first(m.name)}</Text><Text style={{ color: t.mut, fontSize: 11 }}>dia {parseInt((m.bday || '').slice(3), 10)}</Text></View>))}
              </View>
            )}
          </Section>
        </>
      )}
      <MinistrySheet c={c} visible={add} onClose={() => setAdd(false)} />
    </View>
  );
}

/* ---------- Escalas ---------- */
function OldEscalas(c: any) {
  const t = useT();
  const [tab, setTab] = useState<'up' | 'past'>('up');
  const [open, setOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [edit, setEdit] = useState<Schedule | null>(null);
  const [title, setTitle] = useState('');
  const [netId, setNetId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [start, setStart] = useState('18:30');
  const [end, setEnd] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const today = todayStr();
  const nets: Network[] = c.networks.filter((n: Network) => c.isAdmin || (n.leaderUids || []).includes(c.user.uid));
  const canCreate = c.isAdmin || nets.length > 0;
  const list = [...c.schedules].filter((s: Schedule) => !c.netFilter || s.networkId === c.netFilter).sort(bySched);
  const shown = tab === 'up' ? list.filter((s: Schedule) => s.date >= today) : list.filter((s: Schedule) => s.date < today).reverse();
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(start);
  const endV = valid ? endOf(start, end) : start;
  const live = useMemo(() => (valid && sel.length ? candidateClashes(c.schedules, c.unavs, c.members, sel, date, start, endV, edit?.id) : []), [c.schedules, c.unavs, c.members, sel, date, start, endV, edit?.id, valid]);
  const ordered = [...c.members].sort((a: Member, b: Member) => {
    const ia = netId && (a.networkIds || []).includes(netId) ? 0 : 1;
    const ib = netId && (b.networkIds || []).includes(netId) ? 0 : 1;
    return ia - ib || a.name.localeCompare(b.name);
  });

  const openForm = (s?: Schedule) => {
    setEdit(s || null); setTitle(s?.title || ''); setDate(s?.date || todayStr()); setStart(s?.start || '18:30'); setEnd(s?.end || '');
    setSel(s?.memberIds || []); setErr('');
    setNetId(s?.networkId || (c.netFilter && nets.some((n) => n.id === c.netFilter) ? c.netFilter : nets.length === 1 ? nets[0].id : ''));
    setOpen(true);
  };

  const doSave = async () => {
    setBusy(true); setErr('');
    try {
      const net = c.networks.find((n: Network) => n.id === netId);
      await saveSchedule(c.ministry, { title: title.trim(), date, start, end: endV, memberIds: sel, networkId: netId, networkName: net?.name || '' }, c.user.uid, edit || undefined);
      setOpen(false);
    } catch (x: any) { setErr(x.code === 'permission-denied' ? 'Sem permissão para esta área.' : x.message || 'Erro'); }
    finally { setBusy(false); setAlertOpen(false); }
  };

  const save = () => {
    setErr('');
    if (!title.trim() || !valid) { setErr('Preencha o nome, a data e o horário.'); return; }
    if (nets.length && !netId) { setErr('Escolha a área desta escala.'); return; }
    if (!sel.length) { setErr('Escolha ao menos uma pessoa.'); return; }
    if (live.length) { alarm(); setAlertOpen(true); return; }
    doSave();
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
        <Chip text="Próximas" on={tab === 'up'} onPress={() => setTab('up')} />
        <Chip text="Anteriores" on={tab === 'past'} onPress={() => setTab('past')} />
        {canCreate && <View style={{ marginLeft: 'auto' }}><Btn icon="add" title="Nova escala" onPress={() => openForm()} /></View>}
      </View>
      {c.networks.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          <Chip text="Todas as áreas" on={!c.netFilter} onPress={() => c.setNetFilter('')} />
          {c.networks.map((n: Network) => <Chip key={n.id} text={n.name} on={c.netFilter === n.id} onPress={() => c.setNetFilter(n.id)} />)}
        </View>
      )}
      {!canCreate && <Text style={{ color: t.mut, marginVertical: 8 }}>Só administradores e líderes de área criam escalas. Você confirma sua presença nas suas.</Text>}
      <View style={{ height: 10 }} />
      {shown.length === 0 ? <Empty icon="calendar-clear-outline" text={tab === 'up' ? 'Nenhuma escala próxima.' : 'Nenhuma escala anterior.'} /> : shown.map((s: Schedule) => <ScheduleCard key={s.id} s={s} c={c} onEdit={openForm} />)}

      <Sheet visible={open} title={edit ? 'Editar escala' : 'Nova escala'} onClose={() => setOpen(false)}>
        {live.length > 0 && (
          <View style={{ backgroundColor: ALERT_RED, borderRadius: 14, padding: 12, marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="warning" color="#fff" size={22} /><Text style={{ color: '#fff', fontWeight: '800', marginLeft: 8, flex: 1 }}>ATENÇÃO: {live.length} pessoa(s) com choque de horário</Text></View>
            <Text style={{ color: '#fff', fontSize: 12, marginTop: 4 }}>Veja as marcações em vermelho abaixo. Ajuste a escala ou salve mesmo assim.</Text>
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
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
          <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, flex: 1 }}>Quem vai participar ({sel.length})</Text>
          <Pressable onPress={() => setSel(sel.length === c.members.length ? [] : c.members.map((m: Member) => m.id))}><Text style={{ color: t.ac, fontWeight: '700', fontSize: 13 }}>{sel.length === c.members.length ? 'Limpar' : 'Selecionar todos'}</Text></Pressable>
        </View>
        {c.members.length === 0 && <Text style={{ color: t.mut, marginBottom: 8 }}>Cadastre as pessoas na tela Ministério primeiro.</Text>}
        {ordered.map((m: Member) => {
          const on = sel.includes(m.id);
          const cl = live.find((x) => x.memberId === m.id);
          const inNet = !!netId && (m.networkIds || []).includes(netId);
          return (
            <Pressable key={m.id} onPress={() => setSel(on ? sel.filter((x) => x !== m.id) : [...sel, m.id])} style={{ padding: 8, borderRadius: 14, backgroundColor: on ? t.chip : 'transparent', marginBottom: 4, borderWidth: cl ? 2 : 0, borderColor: ALERT_RED }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Avatar name={m.name} size={34} warn={!!cl} />
                <View style={{ flex: 1, marginLeft: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}><Text style={{ color: t.ink, fontWeight: '600' }}>{m.name}</Text>{inNet && <Pill text="da área" />}</View>
                  <Text style={{ color: t.mut, fontSize: 12 }}>{funcs(m).join(' · ') || 'Sem função'}</Text>
                </View>
                <Icon name={on ? 'checkbox' : 'square-outline'} color={on ? t.ac : t.mut} size={24} />
              </View>
              {cl && <Text style={{ color: t.err, fontWeight: '700', fontSize: 12, marginTop: 6 }}>⚠ Choque: {cl.items.map((i) => `${i.label} (${i.start}–${i.end})`).join(' | ')}</Text>}
            </Pressable>
          );
        })}
        {!!err && <Text style={{ color: t.err, marginVertical: 8 }}>{err}</Text>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          <Btn kind={live.length ? 'danger' : 'solid'} icon={live.length ? 'warning' : 'save-outline'} title={busy ? 'Salvando...' : live.length ? 'Salvar com choque...' : 'Salvar escala'} onPress={save} disabled={busy} />
          <Btn kind="ghost" title="Cancelar" onPress={() => setOpen(false)} />
        </View>
      </Sheet>

      <AlertModal visible={alertOpen} title="CHOQUE DE ESCALA" subtitle={`${live.length} pessoa(s) já estão ocupadas em ${fmtDate(date)}, neste horário.`}
        items={live.map((x) => ({ title: x.name, lines: x.items.map((i) => `${i.label} · ${i.start}–${i.end}`) }))}
        onCancel={() => setAlertOpen(false)} onConfirm={doSave} />
    </View>
  );
}

/* ---------- Redes ---------- */
function Redes(c: any) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Network | null>(null);
  const [name, setName] = useState('');
  const [leaders, setLeaders] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const today = todayStr();
  const free = SUGGESTED_NETWORKS.filter((n) => !c.networks.some((x: Network) => x.name.toLowerCase() === n.toLowerCase()));
  const withAccount = c.members.filter((m: Member) => !!muid(m));
  const openForm = (n?: Network) => { setEdit(n || null); setName(n?.name || ''); setLeaders(n?.leaderUids || []); setErr(''); setOpen(true); };
  const save = async () => {
    if (!name.trim()) { setErr('Digite o nome da área.'); return; }
    try { await saveNetwork(c.ministry.id, { name, leaderUids: leaders }, edit?.id); setOpen(false); }
    catch (e: any) { setErr(e.code === 'permission-denied' ? 'Só administradores gerenciam redes.' : e.message || 'Erro'); }
  };
  return (
    <View>
      {c.isAdmin && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Btn icon="add" title="Nova área" onPress={() => openForm()} />
          {free.length > 0 && <Btn kind="ghost" icon="sparkles-outline" title="Criar áreas sugeridas" onPress={() => { if (confirmar(`Criar ${free.length} áreas sugeridas?\n\n${free.join(', ')}`)) createSuggestedNetworks(c.ministry.id, free).catch(() => {}); }} />}
        </View>
      )}
      <Text style={{ color: t.mut, marginVertical: 8, fontSize: 13 }}>Cada rede tem suas próprias escalas. O app avisa quando uma pessoa é escalada em duas redes ao mesmo tempo.</Text>
      {c.networks.length === 0 ? <Empty icon="git-network-outline" text="Nenhuma área criada. Use “Criar áreas sugeridas” para começar." /> : c.networks.map((n: Network) => {
        const people = c.members.filter((m: Member) => (m.networkIds || []).includes(n.id)).length;
        const upc = c.schedules.filter((s: Schedule) => s.networkId === n.id && s.date >= today).length;
        const lead = c.members.filter((m: Member) => muid(m) && (n.leaderUids || []).includes(muid(m)));
        return (
          <Card key={n.id} style={{ padding: 0, overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ width: 8, backgroundColor: netColor(n.name) }} />
              <View style={{ flex: 1, padding: 14 }}>
                <Text style={{ color: t.ink, fontSize: 17, fontWeight: '800' }}>{n.name}</Text>
                <Text style={{ color: t.mut, fontSize: 13, marginTop: 2 }}>{people} pessoa(s) · {upc} escala(s) próxima(s)</Text>
                <Text style={{ color: t.mut, fontSize: 13 }}>Líder(es): {lead.length ? lead.map((m: Member) => m.name).join(', ') : 'não definido'}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  <Btn small icon="calendar-outline" title="Ver escalas" onPress={() => { c.setNetFilter(n.id); c.go('escalas'); }} />
                  {c.isAdmin && <Btn small kind="ghost" icon="create-outline" title="Editar" onPress={() => openForm(n)} />}
                  {c.isAdmin && <Btn small kind="danger" icon="trash-outline" title="Excluir" onPress={() => { if (confirmar(`Excluir a área “${n.name}”? As escalas já criadas continuam existindo.`)) deleteNetwork(c.ministry.id, n.id).catch(() => {}); }} />}
                </View>
              </View>
            </View>
          </Card>
        );
      })}
      <Sheet visible={open} title={edit ? 'Editar rede' : 'Nova área'} onClose={() => setOpen(false)}>
        <TextField label="Nome da área" value={name} onChangeText={setName} placeholder="Ex.: Rede de Jovens" autoCapitalize="words" />
        {!edit && free.length > 0 && (<View style={{ marginBottom: 8 }}><Text style={{ color: t.mut, fontSize: 12, marginBottom: 6 }}>Sugestões:</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{free.map((n) => <Chip key={n} text={n} onPress={() => setName(n)} />)}</View></View>)}
        <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Líderes da área (podem criar e editar as escalas dela)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {withAccount.map((m: Member) => { const u = muid(m); const on = leaders.includes(u); return <Chip key={m.id} text={m.name} on={on} onPress={() => setLeaders(on ? leaders.filter((x) => x !== u) : [...leaders, u])} />; })}
        </View>
        <Text style={{ color: t.mut, fontSize: 12, marginBottom: 8 }}>Só aparecem pessoas que já entraram no app (têm conta).</Text>
        {!!err && <Text style={{ color: t.err, marginBottom: 8 }}>{err}</Text>}
        <View style={{ flexDirection: 'row' }}><Btn title="Salvar" onPress={save} /><Btn kind="ghost" title="Cancelar" onPress={() => setOpen(false)} /></View>
      </Sheet>
    </View>
  );
}

/* ---------- Seletor de funções (cargos e áreas da igreja) ---------- */
function FuncPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const t = useT();
  const [custom, setCustom] = useState('');
  const toggle = (x: string) => onChange(value.includes(x) ? value.filter((v) => v !== x) : [...value, x]);
  const extras = value.filter((v) => !CATALOG.some((g) => g.items.includes(v)));
  const addCustom = () => { const v = custom.trim(); if (v && !value.includes(v)) onChange([...value, v]); setCustom(''); };
  return (
    <View style={{ marginBottom: 8 }}>
      <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Funções e cargos ({value.length})</Text>
      {CATALOG.map((g) => (
        <View key={g.group} style={{ marginBottom: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}><Icon name={g.icon} size={15} color={t.ac} /><Text style={{ color: t.ink, fontWeight: '700', fontSize: 13, marginLeft: 6 }}>{g.group}</Text></View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{g.items.map((it) => <Chip key={it} text={it} on={value.includes(it)} onPress={() => toggle(it)} />)}</View>
        </View>
      ))}
      {extras.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{extras.map((it) => <Chip key={it} icon="create-outline" text={it} on onPress={() => toggle(it)} />)}</View>}
      <TextField value={custom} onChangeText={setCustom} placeholder="Outra função (digite e toque em Adicionar)" autoCapitalize="sentences" onSubmitEditing={addCustom} />
      <Btn small kind="ghost" icon="add" title="Adicionar função" onPress={addCustom} />
    </View>
  );
}

/* ---------- Cadastro / edição de pessoa ---------- */
function MemberSheet({ c, member, visible, onClose }: any) {
  const t = useT();
  const [f, setF] = useState<any>({ name: '', email: '', phone: '', bday: '', funcoes: [], networkIds: [] });
  const [err, setErr] = useState('');
  useEffect(() => {
    if (visible) {
      setF({ name: member?.name || '', email: member?.email || '', phone: member?.phone || '', bday: member?.bday ? '2000-' + member.bday : '', funcoes: member ? funcs(member) : [], networkIds: member?.networkIds || [] });
      setErr('');
    }
  }, [visible, member?.id]);
  const save = async () => {
    if (!f.name.trim()) { setErr('Digite o nome.'); return; }
    try {
      const data: any = { name: f.name, phone: f.phone, bday: f.bday ? f.bday.slice(5) : '', funcoes: f.funcoes };
      if (c.isAdmin) { data.email = f.email; data.networkIds = f.networkIds; }
      await saveMember(c.ministry.id, data, member?.id);
      onClose();
    } catch (e: any) { setErr(e.code === 'permission-denied' ? 'Sem permissão para esta alteração.' : e.message || 'Erro'); }
  };
  return (
    <Sheet visible={visible} title={member ? 'Editar pessoa' : 'Nova pessoa'} onClose={onClose}>
      <TextField label="Nome completo" value={f.name} onChangeText={(v: string) => setF({ ...f, name: v })} autoCapitalize="words" />
      {c.isAdmin && <TextField label="E-mail" value={f.email} onChangeText={(v: string) => setF({ ...f, email: v })} keyboardType="email-address" hint="Quando a pessoa entrar no app com este e-mail, ela é ligada a este cadastro automaticamente." />}
      <TextField label="Telefone / WhatsApp" value={f.phone} onChangeText={(v: string) => setF({ ...f, phone: v })} keyboardType="phone-pad" />
      <DateField label="Aniversário" value={f.bday} onChange={(v: string) => setF({ ...f, bday: v })} />
      <FuncPicker value={f.funcoes} onChange={(v) => setF({ ...f, funcoes: v })} />
      {c.isAdmin && c.networks.length > 0 && (
        <View style={{ marginBottom: 8 }}>
          <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Áreas em que participa</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {c.networks.map((n: Network) => { const on = f.networkIds.includes(n.id); return <Chip key={n.id} text={n.name} on={on} onPress={() => setF({ ...f, networkIds: on ? f.networkIds.filter((x: string) => x !== n.id) : [...f.networkIds, n.id] })} />; })}
          </View>
        </View>
      )}
      {!!err && <Text style={{ color: t.err, marginBottom: 8 }}>{err}</Text>}
      <StickyBar><Btn title="Salvar" onPress={save} /><Btn kind="ghost" title="Cancelar" onPress={onClose} /></StickyBar>
    </Sheet>
  );
}

/* ---------- Ministério (pessoas) ---------- */
function Ministerio(c: any) {
  const t = useT();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [copied, setCopied] = useState(false);
  const code = c.ministry.inviteCode || '(peça ao administrador para gerar o código)';
  const list = c.members.filter((m: Member) => (m.name + funcs(m).join(' ')).toLowerCase().includes(q.toLowerCase())).sort((a: Member, b: Member) => a.name.localeCompare(b.name));
  const copy = () => { try { (navigator as any).clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  return (
    <View>
      <Card>
        <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>{c.ministry.name}</Text>
        {c.isAdmin ? (
          <>
            <Text style={{ color: t.mut, marginTop: 8, fontSize: 13 }}>Código de convite — quem entrar com ele passa a ver o ministério:</Text>
            <Text selectable style={{ color: t.ac, fontWeight: '700', marginVertical: 6 }}>{code}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Platform.OS === 'web' && <Btn small kind="ghost" icon="copy-outline" title={copied ? 'Copiado ✓' : 'Copiar código'} onPress={copy} />}
              <Btn small icon="logo-whatsapp" title="Convidar por WhatsApp" onPress={() => openUrl('https://wa.me/?text=' + encodeURIComponent(`Entre no ministério "${c.ministry.name}". No app, toque em + Ministério → Entrar com código e cole:\n${code}`))} />
            </View>
          </>
        ) : <Text style={{ color: t.mut, marginTop: 6, fontSize: 13 }}>{c.members.length} pessoas cadastradas.</Text>}
      </Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
        <View style={{ flex: 1, minWidth: 180, marginRight: 8 }}><TextField value={q} onChangeText={setQ} placeholder="Buscar por nome ou função" /></View>
        {c.isAdmin && <View style={{ marginBottom: 12 }}><Btn icon="person-add-outline" title="Nova pessoa" onPress={() => { setEditing(null); setOpen(true); }} /></View>}
      </View>
      {list.length === 0 ? <Empty icon="people-outline" text="Nenhuma pessoa cadastrada. Toque em Nova pessoa para começar." /> : list.map((m: Member) => {
        const u = muid(m);
        const adm = !!u && leadersOf(c.ministry).includes(u);
        const led = !!u && c.networks.some((n: Network) => (n.leaderUids || []).includes(u));
        const fs = funcs(m);
        return (
          <Pressable key={m.id} onPress={() => c.openProfile(m.id)}>
            <Card style={{ padding: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                <Avatar name={m.name} size={46} />
                <View style={{ flex: 1, minWidth: 160, marginLeft: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                    <Text style={{ color: t.ink, fontWeight: '700' }}>{m.name}{m.id === c.me?.id ? ' (você)' : ''}</Text>
                    {adm && <Pill text="Administrador" color={t.acx} bg={t.ac} />}
                    {!adm && led && <Pill text="Líder de área" color={t.acx} bg={t.ac} />}
                    {!u && <Pill text="Sem conta" />}
                  </View>
                  <Text style={{ color: t.mut, fontSize: 13 }}>{fs.length ? fs.slice(0, 3).join(' · ') + (fs.length > 3 ? ` +${fs.length - 3}` : '') : 'Sem função definida'}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {(m.networkIds || []).map((id) => { const n = c.networks.find((x: Network) => x.id === id); return n ? <NetPill key={id} name={n.name} /> : null; })}
                  </View>
                  {!!m.phone && <Text style={{ color: t.mut, fontSize: 12, marginTop: 2 }}>{m.phone}</Text>}
                </View>
                <View style={{ flexDirection: 'row' }}>
                  {c.isAdmin && <Btn small kind="ghost" icon="create-outline" title="Editar" onPress={() => { setEditing(m); setOpen(true); }} />}
                  <Icon name="chevron-forward" color={t.mut} />
                </View>
              </View>
            </Card>
          </Pressable>
        );
      })}
      <MemberSheet c={c} member={editing} visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

/* ---------- Perfil ---------- */
function Action({ icon, label, sub, danger, onPress }: any) {
  const t = useT();
  const col = danger ? t.err : t.ink;
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', padding: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: danger ? t.chip : t.chip, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Icon name={icon} color={danger ? t.err : t.ac} size={22} /></View>
      <View style={{ flex: 1 }}><Text style={{ color: col, fontWeight: '700' }}>{label}</Text>{!!sub && <Text style={{ color: t.mut, fontSize: 12 }}>{sub}</Text>}</View>
      <Icon name="chevron-forward" color={t.mut} />
    </Pressable>
  );
}

function Perfil(c: any) {
  const t = useT();
  const m: Member | undefined = c.members.find((x: Member) => x.id === c.profileId) || c.me;
  const [edit, setEdit] = useState(false);
  const [fnOpen, setFnOpen] = useState(false);
  const [fv, setFv] = useState<string[]>([]);
  if (!m) return <Empty icon="person-outline" text="Seu cadastro ainda não está ligado a este ministério. Peça ao administrador para cadastrar seu e-mail." />;
  const today = todayStr();
  const uid = muid(m);
  const self = (!!uid && uid === c.user.uid) || m.id === c.me?.id;
  const canEdit = c.isAdmin || self;
  const mine = c.schedules.filter((s: Schedule) => (s.memberIds || []).includes(m.id));
  const conf = uid ? mine.filter((s: Schedule) => s.conf?.[uid]).length : 0;
  const pct = uid && mine.length ? Math.round((conf / mine.length) * 100) : null;
  const pend = uid ? mine.filter((s: Schedule) => s.date >= today && !s.conf?.[uid]).length : 0;
  const un = c.unavs.filter((u: Unav) => u.memberId === m.id).length;
  const admins = leadersOf(c.ministry);
  const adm = !!uid && admins.includes(uid);
  const led: Network[] = c.networks.filter((n: Network) => !!uid && (n.leaderUids || []).includes(uid));
  const role = adm ? 'Administrador' : led.length ? 'Líder de área' : 'Membro';
  const desc = adm ? 'Gerencia tudo no ministério.' : led.length ? `Gerencia as escalas de: ${led.map((n) => n.name).join(', ')}.` : 'Vê as escalas, confirma presença e informa indisponibilidade.';
  const fs = funcs(m);
  const onlyAdmin = adm && admins.length <= 1;

  const leave = async () => {
    if (onlyAdmin) return;
    if (!confirmar(`Sair do ministério “${c.ministry.name}”?`)) return;
    try { await leaveMinistry(c.ministry, c.user.uid); c.select(null); c.go('inicio'); } catch {}
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
        <Pressable onPress={() => c.go(self ? 'inicio' : 'ministerio')} accessibilityLabel="Voltar" style={{ padding: 6, marginRight: 6 }}><Icon name="arrow-back" size={24} /></Pressable>
        <Avatar name={m.name} size={46} />
        <View style={{ flex: 1, marginLeft: 6 }}><Text numberOfLines={1} style={{ color: t.ink, fontSize: 18, fontWeight: '800' }}>{m.name}</Text><Text numberOfLines={1} style={{ color: t.mut, fontSize: 12 }}>{m.email || 'Sem e-mail cadastrado'}</Text></View>
        {canEdit && <Pressable onPress={() => setEdit(true)}><Text style={{ color: t.ac, fontWeight: '800' }}>Editar</Text></Pressable>}
      </View>

      <View style={{ flexDirection: 'row', marginBottom: 12 }}><View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.ac, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 }}><Avatar name={c.ministry.name} size={22} /><Text style={{ color: t.acx, fontWeight: '700' }}>{c.ministry.name}</Text></View></View>

      <Card>
        <Text style={{ color: t.ink, fontSize: 20, fontWeight: '800' }}>{c.ministry.name}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 14 }}>
          {[[String(mine.length), 'Escalas'], [pct === null ? '—' : pct + '%', 'Confirmação'], [String(pend), 'Pendentes'], [String(un), 'Indisp.']].map(([v, l]) => (
            <View key={l} style={{ flexGrow: 1, flexBasis: 90, marginBottom: 8 }}><Text style={{ color: l === 'Confirmação' ? t.ac : t.ink, fontSize: 24, fontWeight: '800' }}>{v}</Text><Text style={{ color: t.mut, fontSize: 12 }}>{l}</Text></View>
          ))}
        </View>
        {canEdit && <Btn kind="ghost" icon="stats-chart-outline" title="Ver relatórios" onPress={() => c.go('panorama')} />}

        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18, marginBottom: 8 }}>
          <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>Funções</Text>
          <View style={{ backgroundColor: t.chip, borderRadius: 10, paddingHorizontal: 8, marginLeft: 8 }}><Text style={{ color: t.ink, fontWeight: '700', fontSize: 12 }}>{fs.length}</Text></View>
          {canEdit && <Pressable onPress={() => { setFv(fs); setFnOpen(true); }} style={{ marginLeft: 12 }}><Text style={{ color: t.ac, fontWeight: '700', fontSize: 13 }}>Editar</Text></Pressable>}
        </View>
        {fs.length === 0 ? <Text style={{ color: t.mut }}>Nenhuma função definida.</Text> : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {fs.map((f) => <View key={f} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.chip, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, marginRight: 8, marginBottom: 8 }}><Icon name={groupIcon(f)} size={16} color={t.ac} style={{ marginRight: 6 }} /><Text style={{ color: t.ink, fontWeight: '600' }}>{f}</Text></View>)}
          </View>
        )}

        {(m.networkIds || []).length > 0 && (
          <View style={{ marginTop: 6 }}>
            <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700', marginBottom: 8 }}>Áreas</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{(m.networkIds || []).map((id) => { const n = c.networks.find((x: Network) => x.id === id); return n ? <View key={id} style={{ marginBottom: 8, marginRight: 4 }}><NetPill name={n.name} /></View> : null; })}</View>
          </View>
        )}

        <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700', marginTop: 12, marginBottom: 8 }}>Permissões</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.ac, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, marginRight: 10 }}><Icon name="shield-checkmark" size={16} color={t.acx} style={{ marginRight: 6 }} /><Text style={{ color: t.acx, fontWeight: '700' }}>{role}</Text></View>
          <Text style={{ color: t.mut, flexShrink: 1 }}>{desc}</Text>
        </View>
        {!uid && <Text style={{ color: t.mut, fontSize: 12, marginTop: 8 }}>Esta pessoa ainda não tem conta. Ela é ligada a este cadastro quando entrar no app com o e-mail cadastrado.</Text>}
      </Card>

      {(c.isAdmin || self) && (
        <Card style={{ padding: 0 }}>
          {c.isAdmin && !!uid && !adm && <Action icon="shield-checkmark-outline" label="Tornar administrador" sub="Poderá gerenciar tudo no ministério." onPress={() => { if (confirmar(`Tornar ${m.name} administrador?`)) setAdmin(c.ministry, uid, true).catch(() => {}); }} />}
          {c.isAdmin && !!uid && adm && admins.length > 1 && <Action icon="shield-outline" label="Remover admin" sub="Volta a ser membro comum." onPress={() => { if (confirmar(`Remover ${m.name} da administração?`)) setAdmin(c.ministry, uid, false).catch(() => {}); }} />}
          {c.isAdmin && !self && !adm && <Action danger icon="person-remove-outline" label="Remover do ministério" sub="Retira a pessoa e as escalas dela." onPress={() => { if (confirmar(`Remover ${m.name} do ministério?`)) removeMember(c.ministry, m).then(() => c.go('ministerio')).catch(() => {}); }} />}
          {self && <Action danger icon="exit-outline" label="Sair do ministério" sub={onlyAdmin ? 'Você é o único administrador. Torne outra pessoa admin antes de sair.' : c.ministry.name} onPress={leave} />}
        </Card>
      )}

      <MemberSheet c={c} member={m} visible={edit} onClose={() => setEdit(false)} />
      <Sheet visible={fnOpen} title="Funções e cargos" onClose={() => setFnOpen(false)}>
        <FuncPicker value={fv} onChange={setFv} />
        <View style={{ flexDirection: 'row' }}><Btn title="Salvar" onPress={async () => { await saveMember(c.ministry.id, { funcoes: fv }, m.id).catch(() => {}); setFnOpen(false); }} /><Btn kind="ghost" title="Cancelar" onPress={() => setFnOpen(false)} /></View>
      </Sheet>
    </View>
  );
}

/* ---------- Avisos ---------- */
function Avisos(c: any) {
  const t = useT();
  const [txt, setTxt] = useState('');
  const list = [...c.notices].sort((a: Notice, b: Notice) => b.date.localeCompare(a.date));
  const post = async () => {
    if (!txt.trim()) return;
    await addDoc(collection(db, 'ministries', c.ministry.id, 'notices'), { text: txt.trim(), date: new Date().toISOString(), createdAt: serverTimestamp() }).catch(() => {});
    setTxt('');
  };
  return (
    <View>
      {c.isAdmin && <Card><TextField label="Novo aviso" value={txt} onChangeText={setTxt} placeholder="Ex.: Ensaio geral na sexta, às 20h" autoCapitalize="sentences" /><Btn icon="send-outline" title="Publicar" onPress={post} /></Card>}
      {list.length === 0 ? <Empty icon="megaphone-outline" text="Nenhum aviso publicado." /> : list.map((n: Notice) => (
        <Card key={n.id}>
          <View style={{ flexDirection: 'row' }}><Icon name="megaphone-outline" color={t.ac} style={{ marginRight: 10 }} /><View style={{ flex: 1 }}><Text style={{ color: t.ink }}>{n.text}</Text><Text style={{ color: t.mut, fontSize: 12, marginTop: 4 }}>{new Date(n.date).toLocaleDateString('pt-BR')}</Text></View></View>
          {c.isAdmin && <Btn small kind="danger" icon="trash-outline" title="Excluir" onPress={() => deleteDoc(doc(db, 'ministries', c.ministry.id, 'notices', n.id)).catch(() => {})} />}
        </Card>
      ))}
    </View>
  );
}

/* ---------- Indisponibilidades ---------- */
function OldIndisp(c: any) {
  const t = useT();
  const [who, setWho] = useState('');
  const [date, setDate] = useState(todayStr());
  const [why, setWhy] = useState('');
  const [alertOpen, setAlertOpen] = useState(false);
  const target: Member | undefined = c.isAdmin ? c.members.find((m: Member) => m.id === who) || c.me : c.me;
  const sch = target ? c.schedules.filter((s: Schedule) => s.date === date && (s.memberIds || []).includes(target.id)) : [];
  const list = [...c.unavs].filter((u: Unav) => c.isAdmin || u.memberId === c.me?.id).sort((a: Unav, b: Unav) => a.date.localeCompare(b.date));
  const doAdd = async () => {
    if (!target || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    await addUnav(c.ministry.id, target.id, date, why.trim(), c.user.uid).catch(() => {});
    setWhy(''); setAlertOpen(false);
  };
  const add = () => { if (sch.length) { alarm(); setAlertOpen(true); } else doAdd(); };
  return (
    <View>
      <Card>
        <Text style={{ color: t.mut, marginBottom: 10, fontSize: 13 }}>Informe os dias em que a pessoa não pode servir. Quem monta a escala é avisado se tentar escalá-la nesse dia.</Text>
        {c.isAdmin && (
          <View style={{ marginBottom: 8 }}>
            <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Quem</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{c.members.map((m: Member) => <Chip key={m.id} text={m.name} on={(target?.id) === m.id} onPress={() => setWho(m.id)} />)}</View>
          </View>
        )}
        {!target && <Text style={{ color: t.err, marginBottom: 8 }}>Seu cadastro ainda não está ligado a este ministério.</Text>}
        <DateField label="Data" value={date} onChange={setDate} />
        <TextField label="Motivo (opcional)" value={why} onChangeText={setWhy} placeholder="Ex.: viagem" autoCapitalize="sentences" />
        <Btn icon="ban-outline" title="Informar indisponibilidade" onPress={add} disabled={!target} />
      </Card>
      {list.length === 0 ? <Empty icon="checkmark-circle-outline" text="Nenhuma indisponibilidade informada." /> : list.map((u: Unav) => {
        const m = c.members.find((x: Member) => x.id === u.memberId);
        const can = c.isAdmin || u.createdBy === c.user.uid;
        return (
          <Card key={u.id}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="ban-outline" color={t.err} style={{ marginRight: 10 }} /><View style={{ flex: 1 }}><Text style={{ color: t.ink, fontWeight: '700' }}>{m?.name || 'Pessoa'} · {fmtDate(u.date, true)}</Text>{!!u.reason && <Text style={{ color: t.mut }}>{u.reason}</Text>}</View>{can && <Btn small kind="danger" title="Remover" onPress={() => deleteDoc(doc(db, 'ministries', c.ministry.id, 'unavailability', u.id)).catch(() => {})} />}</View></Card>
        );
      })}
      <AlertModal visible={alertOpen} title="VOCÊ JÁ ESTÁ ESCALADO" subtitle={`${target?.name || ''} tem escala em ${fmtDate(date)}. Se marcar indisponibilidade, isso vira um choque.`}
        items={sch.map((s: Schedule) => ({ title: s.title, lines: [`${s.networkName || 'Sem área'} · ${s.start}–${s.end}`] }))}
        cancelText="Cancelar" confirmText="Informar mesmo assim" onCancel={() => setAlertOpen(false)} onConfirm={doAdd} />
    </View>
  );
}

/* ---------- Panorama, Visão geral, Aniversariantes ---------- */
function Panorama(c: any) {
  const t = useT();
  const today = todayStr();
  const rows = c.members.map((m: Member) => ({ m, total: c.schedules.filter((s: Schedule) => (s.memberIds || []).includes(m.id)).length, next: c.schedules.filter((s: Schedule) => (s.memberIds || []).includes(m.id) && s.date >= today).length }));
  const max = Math.max(1, ...rows.map((r: any) => r.total));
  if (!rows.length) return <Empty text="Cadastre pessoas para ver o panorama." />;
  return (
    <View>
      {c.networks.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
          {c.networks.map((n: Network) => <View key={n.id} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.chip, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, marginRight: 8, marginBottom: 8 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: netColor(n.name), marginRight: 6 }} /><Text style={{ color: t.ink, fontSize: 12, fontWeight: '600' }}>{n.name}: {c.schedules.filter((s: Schedule) => s.networkId === n.id).length}</Text></View>)}
        </View>
      )}
      {rows.map((r: any) => (
        <Card key={r.m.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Avatar name={r.m.name} size={32} /><Text style={{ color: t.ink, fontWeight: '700', flex: 1 }}>{r.m.name}</Text><Text style={{ color: t.mut, fontSize: 13 }}>{r.total} no total · {r.next} próxima(s)</Text></View>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: t.ac, width: `${Math.max(2, (r.total / max) * 100)}%`, marginTop: 8 }} />
        </Card>
      ))}
    </View>
  );
}

function Visao(c: any) {
  const today = todayStr();
  const pend = c.me ? c.schedules.filter((s: Schedule) => (s.memberIds || []).includes(c.me.id) && s.date >= today && !s.conf?.[c.user.uid]).length : 0;
  const stats = [['people-outline', 'Pessoas', c.members.length], ['git-network-outline', 'Redes', c.networks.length], ['calendar-outline', 'Escalas', c.schedules.length], ['calendar-clear-outline', 'Próximas', c.schedules.filter((s: Schedule) => s.date >= today).length], ['thumbs-up-outline', 'Minhas pendentes', pend], ['warning', 'Choques', c.clashes.length]];
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{stats.map(([ic, l, v]: any) => <Kpi key={l} icon={ic} label={l} value={String(v)} warn={l === 'Choques' && v > 0} onPress={l === 'Choques' ? () => c.showClashes() : undefined} />)}</View>;
}

function Aniversarios(c: any) {
  const t = useT();
  const list = c.members.filter((m: Member) => m.bday).sort((a: Member, b: Member) => (a.bday || '').localeCompare(b.bday || ''));
  if (!list.length) return <Empty icon="gift-outline" text="Ninguém tem aniversário cadastrado." />;
  return <View>{list.map((m: Member) => (
    <Card key={m.id} style={{ padding: 12 }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Avatar name={m.name} size={40} /><Text style={{ color: t.ink, fontWeight: '700', flex: 1, marginLeft: 6 }}>{m.name}</Text><Icon name="gift-outline" color={t.ac} size={18} /><Text style={{ color: t.mut, marginLeft: 6 }}>{new Date('2000-' + m.bday + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</Text></View></Card>
  ))}</View>;
}

/* ---------- Mensagens, Planos, Configurações ---------- */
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
      <Card style={{ height: 400, padding: 0 }}>
        <ScrollView ref={ref} onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })} contentContainerStyle={{ padding: 12 }}>
          {list.length === 0 && <Text style={{ color: t.mut }}>Nenhuma mensagem. Comece a conversa.</Text>}
          {list.map((m) => { const mine = m.uid === c.user.uid; return (
            <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '78%', backgroundColor: mine ? t.ac : t.chip, borderRadius: 16, padding: 10, marginBottom: 8 }}>
              {!mine && <Text style={{ color: t.mut, fontSize: 11 }}>{m.name}</Text>}
              <Text style={{ color: mine ? t.acx : t.ink }}>{m.text}</Text>
            </View>); })}
        </ScrollView>
      </Card>
      <TextField value={txt} onChangeText={setTxt} placeholder="Escreva uma mensagem" autoCapitalize="sentences" onSubmitEditing={send} />
      <Btn icon="send-outline" title="Enviar" onPress={send} />
    </View>
  );
}

function Planos() {
  const t = useT();
  const p = [['Gratuito', 'Para começar: 1 ministério e até 10 pessoas.', 'leaf-outline'], ['Plus', 'Várias redes, mensagens e avisos sem limite.', 'rocket-outline'], ['Completo', 'Tudo do Plus, relatórios e notificações no celular.', 'diamond-outline']];
  return <View>{p.map(([n, d, ic]) => <Card key={n}><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: t.chip, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Icon name={ic} color={t.ac} /></View><View style={{ flex: 1 }}><Text style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>{n}</Text><Text style={{ color: t.mut }}>{d}</Text></View></View><Btn kind="ghost" small title="Em breve" onPress={() => {}} /></Card>)}</View>;
}

function Config(c: any) {
  const t = useT();
  return (
    <View>
      <Card>
        <Text style={{ color: t.ink, fontWeight: '700', marginBottom: 8 }}>Aparência</Text>
        <Btn kind="ghost" icon={c.isDark ? 'sunny-outline' : 'moon-outline'} title={c.isDark ? 'Usar tema claro' : 'Usar tema escuro'} onPress={c.onToggle} />
      </Card>
      <Card>
        <Text style={{ color: t.ink, fontWeight: '700', marginBottom: 8 }}>Minha conta</Text>
        <Text style={{ color: t.mut, marginBottom: 6 }}>{c.user.email}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {!!c.me && <Btn icon="person-outline" title="Abrir meu perfil" onPress={() => c.openProfile(c.me.id)} />}
          <Btn kind="danger" icon="log-out-outline" title="Sair da conta" onPress={() => signOut(auth)} />
        </View>
      </Card>
    </View>
  );
}

/* ---------- Estrutura principal ---------- */
export default function Main({ user, isDark, onToggle }: { user: User; isDark: boolean; onToggle: () => void }) {
  const t = useT();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const [route, setRoute] = useState('inicio');
  const kb = useKeyboardOpen();
  const [mid, setMid] = useState<string | null>(null);
  const [pick, setPick] = useState(false);
  const [more, setMore] = useState(false);
  const [addMin, setAddMin] = useState(false);
  const [clashOpen, setClashOpen] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [netFilter, setNetFilter] = useState('');

  const ministries = useList<Ministry>(() => query(collection(db, 'ministries'), where('memberUids', 'array-contains', user.uid)), [user.uid]);
  const ministry = ministries.find((m) => m.id === mid) || ministries[0] || null;
  const id = ministry?.id || null;
  const members = useList<Member>(id ? () => collection(db, 'ministries', id, 'members') : null, [id]);
  const rsvps = useList<any>(id ? () => collection(db, 'ministries', id, 'rsvp') : null, [id]);
  const networksRaw = useList<Network>(id ? () => collection(db, 'ministries', id, 'networks') : null, [id]);
  const networks = useMemo(() => sortNets(networksRaw), [networksRaw]);
  const settingsRaw = useList<any>(id ? () => collection(db, 'ministries', id, 'settings') : null, [id]);
  const rulesDoc: any = settingsRaw.find((x: any) => x.id === 'rules');
  setRuleCtx({ networks, maxMonth: Number(rulesDoc?.maxMonth) || 0, exceptions: rulesDoc?.exceptions || [] });
  const schedules = useList<Schedule>(id ? () => collection(db, 'ministries', id, 'schedules') : null, [id]);
  const notices = useList<Notice>(id ? () => collection(db, 'ministries', id, 'notices') : null, [id]);
  const unavs = useList<Unav>(id ? () => collection(db, 'ministries', id, 'unavailability') : null, [id]);
  const email = emailOf(user);
  const me = members.find((m) => m.uid === user.uid) || members.find((m) => m.id === user.uid) || members.find((m) => !!m.email && m.email.toLowerCase() === email);
  const isAdmin = !!ministry && leadersOf(ministry).includes(user.uid);
  useAllowedSync(ministry ? ministry.id : null, isAdmin);
  const acc = useAutoJoin(user, ministries, (jid: string) => setMid(jid));
  const canManage = (nid?: string) => isAdmin || (!!nid && (networks.find((n) => n.id === nid)?.leaderUids || []).includes(user.uid));

  // Liga o cadastro feito pelo administrador à conta, pelo e-mail.
  useEffect(() => {
    if (ministry && me && !me.uid && !me.access && me.email && me.email.toLowerCase() === email) {
      updateDoc(doc(db, 'ministries', ministry.id, 'members', me.id), { uid: user.uid }).catch(() => {});
    }
  }, [me?.id, me?.uid, ministry?.id]);

  const today = todayStr();
  const ledNets = networks.filter((n) => (n.leaderUids || []).includes(user.uid)).map((n) => n.id);
  const clashes = useMemo(() => {
    const all = allClashes(schedules, unavs, members, today);
    if (isAdmin) return all;
    return all.filter((k) => k.memberId === me?.id || [k.a, k.b].some((i) => !!i.networkId && ledNets.includes(i.networkId)));
  }, [schedules, unavs, members, today, isAdmin, me?.id, ledNets.join(','), networks, rulesDoc]);

  const [seen, setSeen] = useState(() => readSeen(user.uid));
  const [notifOpen, setNotifOpen] = useState(false);
  const notifs = useMemo(() => buildNotifs({ user, me, members, schedules, rsvps, notices, clashes, networks, isAdmin, seen }), [user.uid, me?.id, members, schedules, rsvps, notices, clashes, networks, isAdmin, seen]);
  useEffect(() => { notifyNew(notifs); }, [notifs.map((n) => n.key).join('|')]);
  const go = (r: string) => { setRoute(r); setMore(false); };
  const openProfile = (pid?: string | null) => { setProfileId(pid || null); setRoute('perfil'); setMore(false); };
  const c: any = { hideFab: route === 'escalas', rules: rulesDoc, rsvps, notifs, seen, setSeen, user, ministry, ministries, members, networks, schedules, notices, unavs, me, isAdmin, canManage, clashes, go, select: setMid, isDark, onToggle, openProfile, profileId, netFilter, setNetFilter, showClashes: () => setClashOpen(true) };
  const screens: any = { inicio: HomeV2, escalas: Escalas, redes: RedesV3, mensagens: MensagensV2, ministerio: MinisterioV2, perfil: Perfil, visao: VisaoV2, avisos: Avisos, indisp: Indisp, panorama: Relatorios, aniversarios: Aniversarios, admin: Admin, calendario: Calendario, config: Config };
  const Cur = screens[route] || Home;
  const needs = !ministry && !['inicio', 'config'].includes(route);
  const display = user.displayName || user.email || '';

  const Item = ({ k, label, icon }: any) => {
    const on = route === k;
    const grp = NAV1.some((x) => x[0] === k);
    return (
      <Pressable onPress={() => go(k)} accessibilityRole="button" accessibilityState={{ selected: on }}
        style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 24, backgroundColor: on ? t.soft : 'transparent', marginBottom: 2 }}>
        <Icon name={on ? String(icon).replace('-outline', '') : icon} size={22} color={on ? t.ac : t.ink} style={{ width: 32 }} />
        <Text style={{ color: t.ink, fontWeight: on ? '800' : '600', flex: 1 }}>{label}</Text>
        <NavBadge k={k} c={c} />
        {grp && <Icon name="chevron-forward" size={16} color={t.mut} />}
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', backgroundColor: t.bg }}>
      {wide && (
        <View style={{ width: 280, flexGrow: 0, flexShrink: 0, borderRightWidth: 1, borderColor: t.line, backgroundColor: t.card }}>
          <ScrollView contentContainerStyle={{ padding: 14 }}>
            <Pressable onPress={() => openProfile(me?.id)} accessibilityLabel="Abrir meu perfil" style={{ backgroundColor: t.ac, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <Avatar name={display} size={46} />
              <View style={{ marginLeft: 6, flex: 1 }}><Text numberOfLines={1} style={{ color: t.acx, fontWeight: '700' }}>{display}</Text><Text numberOfLines={1} style={{ color: t.acx, opacity: 0.8, fontSize: 12 }}>{user.email}</Text></View>
              <Icon name="chevron-forward" color={t.acx} size={18} />
            </Pressable>
            <View style={{ backgroundColor: t.chip, borderRadius: 20, padding: 6, marginBottom: 12 }}>{NAV1.map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}</View>
            {NAV2.filter((n) => n[0] !== 'admin' || isAdmin).map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}
            <View style={{ height: 1, backgroundColor: t.line, marginVertical: 10 }} />
            {NAV3.map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}
          </ScrollView>
        </View>
      )}

      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, backgroundColor: wide ? 'transparent' : t.card, borderBottomWidth: wide ? 0 : 1, borderColor: t.line }}>
          <Text style={{ color: t.ink, fontSize: 22, fontWeight: '800', flex: 1, textAlign: wide ? 'center' : 'left' }} numberOfLines={1}>{TITLES[route]}</Text>
          <Pressable onPress={() => (ministries.length ? setPick(true) : setAddMin(true))} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.chip, borderRadius: 22, paddingHorizontal: 12, paddingVertical: 8, maxWidth: wide ? 260 : 150 }}>
            {!!ministry && <Avatar name={ministry.name} size={28} />}<Text numberOfLines={1} style={{ color: t.ink, fontWeight: '600', flexShrink: 1 }}>{ministry?.name || 'Sem ministério'}</Text><Icon name="chevron-down" size={16} style={{ marginLeft: 4 }} />
          </Pressable>
          <Pressable onPress={() => openSearch()} accessibilityLabel="Buscar" style={{ marginLeft: 6, padding: 10 }}><Icon name="search-outline" size={24} /></Pressable>
          <Pressable onPress={() => setNotifOpen(true)} accessibilityLabel="Notificações" style={{ marginLeft: 6, padding: 10 }}>
            <Icon name="notifications-outline" size={24} />
            {notifs.length > 0 && <View style={{ position: 'absolute', top: 0, right: 0, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: ALERT_RED, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{notifs.length}</Text></View>}
          </Pressable>
          {!wide && <Pressable onPress={() => openProfile(me?.id)} accessibilityLabel="Abrir meu perfil" style={{ marginLeft: 8 }}><Avatar name={display} size={32} /></Pressable>}
        </View>

        {clashes.length > 0 && (
          <Pressable onPress={() => setClashOpen(true)} style={{ backgroundColor: ALERT_RED, paddingVertical: 10, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' }}>
            <Icon name="warning" color="#fff" size={20} />
            <Text style={{ color: '#fff', fontWeight: '800', marginLeft: 8, flex: 1 }}>ATENÇÃO: {clashes.length} choque(s) de escala — toque para ver</Text>
            <Icon name="chevron-forward" color="#fff" size={18} />
          </Pressable>
        )}

        <InstallBanner />
        <AccessCard acc={acc} user={user} />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 120, maxWidth: 1000, width: '100%', alignSelf: 'center' }}>
          {needs ? <Empty icon="people-circle-outline" text="Entre ou crie um ministério na tela Início." /> : <Cur {...c} />}
        </ScrollView>

        {!wide && (
          <View style={{ display: kb ? 'none' : 'flex', flexDirection: 'row', backgroundColor: t.card, borderTopWidth: 1, borderColor: t.line, paddingBottom: (Platform.OS === 'web' ? 'max(8px, env(safe-area-inset-bottom))' : 8) as any }}>
            {NAV1.filter((n) => BAR.includes(n[0])).map((n) => {
              const on = route === n[0];
              return (
                <Pressable key={n[0]} onPress={() => go(n[0])} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 56, paddingVertical: 8 }}>
                  <Icon name={on ? n[2].replace('-outline', '') : n[2]} size={22} color={on ? t.ac : t.mut} />
                  <Text style={{ color: on ? t.ac : t.mut, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{n[1]}</Text>
                </Pressable>
              );
            })}
            <Pressable onPress={() => setMore(true)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 56, paddingVertical: 8 }}>
              <Icon name="menu-outline" size={22} color={t.mut} /><Text style={{ color: t.mut, fontSize: 11, fontWeight: '600', marginTop: 2 }}>Mais</Text>
            </Pressable>
          </View>
        )}
      </View>

      <Sheet visible={more} title="Menu" onClose={() => setMore(false)}>
        {[...NAV1.filter((n) => !BAR.includes(n[0])), ...NAV2.filter((n) => n[0] !== 'admin' || isAdmin), ...NAV3].map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}
      </Sheet>
      <Sheet visible={pick} title="Seus ministérios" onClose={() => setPick(false)}>
        {ministries.map((m) => (
          <Pressable key={m.id} onPress={() => { setMid(m.id); setPick(false); }} style={{ flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 14, backgroundColor: m.id === id ? t.chip : 'transparent' }}>
            <Avatar name={m.name} size={36} /><Text style={{ color: t.ink, fontWeight: '700', flex: 1 }}>{m.name}</Text>{m.id === id && <Icon name="checkmark" color={t.ac} />}
          </Pressable>
        ))}
        <Btn kind="ghost" icon="add" title="Adicionar ministério" onPress={() => { setPick(false); setAddMin(true); }} />
      </Sheet>
      <Sheet visible={clashOpen} title="Choques de escala" onClose={() => setClashOpen(false)}>
        {clashes.length === 0 ? <Empty icon="checkmark-circle-outline" text="Nenhum choque de escala. Tudo certo!" /> : (
          <View>
            <Text style={{ color: t.mut, fontSize: 13, marginBottom: 10 }}>Para resolver, abra Escalas e edite uma das duas escalas (ou apague a indisponibilidade).</Text>
            {clashes.map((k) => (
              <View key={k.key} style={{ borderWidth: 2, borderColor: ALERT_RED, borderRadius: 14, padding: 12, marginBottom: 10 }}>
                <Text style={{ color: t.ink, fontWeight: '800' }}>⚠ {k.name} · {fmtDate(k.date)}</Text>
                <Text style={{ color: t.ink, fontSize: 13, marginTop: 4 }}>• {k.a.label} ({k.a.start}–{k.a.end})</Text>
                <Text style={{ color: t.ink, fontSize: 13 }}>• {k.b.label} ({k.b.start}–{k.b.end})</Text>
              </View>
            ))}
          </View>
        )}
      </Sheet>
      <NotifSheet c={c} visible={notifOpen} onClose={() => setNotifOpen(false)} />
      {route === 'escalas' && !!ministry && (isAdmin || networks.some((n) => (n.leaderUids || []).includes(user.uid))) && <Fab label="Escala" onPress={() => { if (Platform.OS === 'web') window.dispatchEvent(new Event('cresgate-newsched')); }} />}
      <GlobalLayer c={c} />
      <MinistrySheet c={c} visible={addMin} onClose={() => setAddMin(false)} />
    </View>
  );
}