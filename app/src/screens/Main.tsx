import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { User, signOut } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, limit, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { Avatar, Btn, Card, Chip, DateField, Empty, Icon, Pill, Section, Sheet, TextField, useT } from '../ui';
import { Busy, Member, Ministry, Msg, Notice, Schedule, bySched, createMinistry, daysUntil, deleteSchedule, emailOf, endOf, findConflicts, fmtDate, joinMinistry, labelBusy, leadersOf, myPids, overlap, pidOf, removeMember, saveMember, saveSchedule, setLeader, todayStr, useList } from '../data';

const ROLES = ['Vocal', 'Violão', 'Guitarra', 'Baixo', 'Bateria', 'Teclado', 'Mídia', 'Som', 'Líder'];
const NAV1 = [['inicio', 'Início', 'home-outline'], ['escalas', 'Escalas', 'calendar-outline'], ['mensagens', 'Mensagens', 'chatbubble-ellipses-outline'], ['ministerio', 'Ministério', 'people-outline']];
const NAV2 = [['visao', 'Visão geral', 'grid-outline'], ['avisos', 'Avisos', 'megaphone-outline'], ['indisp', 'Indisponibilidades', 'ban-outline'], ['panorama', 'Panorama de escalas', 'bar-chart-outline'], ['aniversarios', 'Aniversariantes', 'gift-outline'], ['metronomo', 'Metrônomo', 'speedometer-outline'], ['planos', 'Planos', 'star-outline']];
const NAV3 = [['config', 'Configurações', 'settings-outline']];
const TITLES: Record<string, string> = Object.fromEntries([...NAV1, ...NAV2, ...NAV3].map((n) => [n[0], n[1]]));
const first = (s: string) => (s || '').split(' ')[0];
const confirmar = (msg: string) => (Platform.OS === 'web' ? window.confirm(msg) : true);
const openUrl = (u: string) => Linking.openURL(u).catch(() => {});

function Kpi({ icon, label, value, sub, warn, onPress }: any) {
  const t = useT();
  return (
    <Pressable onPress={onPress} style={{ flexGrow: 1, flexBasis: 200, marginRight: 10, marginBottom: 10, backgroundColor: t.card, borderWidth: 1, borderColor: warn ? t.err : t.line, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: warn ? t.err : t.ac, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Icon name={icon} color={t.acx} size={22} /></View>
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
  return `*${s.title}*\n${fmtDate(s.date, true)} · ${s.start}–${s.end}\n\n*Equipe*\n` + team.map((m: Member) => `• ${m.name} – ${m.role}`).join('\n') + `\n\n(${c.ministry.name})`;
}

/* ---------- Cartão de escala ---------- */
function ScheduleCard({ s, c, onEdit }: any) {
  const t = useT();
  const team: Member[] = (s.memberIds || []).map((id: string) => c.members.find((m: Member) => m.id === id)).filter(Boolean);
  const mine = !!c.me && (s.memberIds || []).includes(c.me.id);
  const ok = !!(c.me && s.conf?.[c.me.id]);
  const n = team.filter((m) => s.conf?.[m.id]).length;
  const d = daysUntil(s.date);
  const dt = new Date(s.date + 'T12:00:00');
  const clash = mine ? c.myBusy.filter((b: Busy) => b.kind === 'schedule' && b.date === s.date && b.scheduleId !== s.id && overlap(s, b)) : [];
  const toggle = () => c.me && updateDoc(doc(db, 'ministries', c.ministry.id, 'schedules', s.id), { [`conf.${c.me.id}`]: !ok }).catch(() => {});
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: 74, backgroundColor: d < 0 ? t.chip : t.ac, alignItems: 'center', justifyContent: 'center', paddingVertical: 14 }}>
          <Text style={{ color: d < 0 ? t.mut : t.acx, fontSize: 26, fontWeight: '800' }}>{dt.getDate()}</Text>
          <Text style={{ color: d < 0 ? t.mut : t.acx, fontSize: 12, textTransform: 'uppercase' }}>{dt.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</Text>
        </View>
        <View style={{ flex: 1, padding: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
            <Text style={{ color: t.ink, fontSize: 17, fontWeight: '700', flexShrink: 1 }}>{s.title}</Text>
            {mine && <Pill text="Você está nesta escala" color={t.acx} bg={t.ac} />}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
            <Icon name="time-outline" size={15} color={t.mut} />
            <Text style={{ color: t.mut, fontSize: 13, marginLeft: 4 }}>{fmtDate(s.date)} · {s.start}–{s.end} · {d < 0 ? 'já passou' : d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `daqui a ${d} dias`}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
            {team.map((m) => (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 14, marginBottom: 8 }}>
                <Avatar name={m.name} size={30} check={!!s.conf?.[m.id]} />
                <View><Text style={{ color: t.ink, fontSize: 13, fontWeight: '600' }}>{first(m.name)}</Text><Text style={{ color: t.mut, fontSize: 11 }}>{m.role}</Text></View>
              </View>
            ))}
            {team.length === 0 && <Text style={{ color: t.mut, fontSize: 13 }}>Ninguém escalado.</Text>}
          </View>
          <Text style={{ color: t.mut, fontSize: 12 }}>{n}/{team.length} confirmados</Text>
          {clash.length > 0 && (
            <View style={{ marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: t.chip, borderWidth: 1, borderColor: t.err }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="warning-outline" color={t.err} size={16} /><Text style={{ color: t.err, fontWeight: '700', marginLeft: 6 }}>Choque de horário</Text></View>
              {clash.map((b: Busy) => <Text key={b.id} style={{ color: t.ink, fontSize: 13 }}>{labelBusy(b)} ({b.start}–{b.end})</Text>)}
            </View>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {mine && <Btn small icon={ok ? 'checkmark-circle' : 'thumbs-up-outline'} kind={ok ? 'ghost' : 'solid'} title={ok ? 'Confirmado' : 'Confirmar presença'} onPress={toggle} />}
            <Btn small kind="ghost" icon="logo-whatsapp" title="Compartilhar" onPress={() => openUrl('https://wa.me/?text=' + encodeURIComponent(shareText(s, c)))} />
            {c.isLeader && <Btn small kind="ghost" icon="create-outline" title="Editar" onPress={() => onEdit && onEdit(s)} />}
            {c.isLeader && <Btn small kind="danger" icon="trash-outline" title="Excluir" onPress={() => { if (confirmar('Excluir esta escala?')) deleteSchedule(c.ministry.id, s).catch(() => {}); }} />}
          </View>
        </View>
      </View>
    </Card>
  );
}

/* ---------- Início ---------- */
function MinistrySheet({ c, visible, onClose }: any) {
  const t = useT();
  const [tab, setTab] = useState<'new' | 'join'>('new');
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
        <Chip text="Criar novo" on={tab === 'new'} onPress={() => setTab('new')} />
        <Chip text="Entrar com código" on={tab === 'join'} onPress={() => setTab('join')} />
      </View>
      {tab === 'new' ? <TextField label="Nome do ministério" value={name} onChangeText={setName} placeholder="Ex.: Louvor – Jovens" autoCapitalize="sentences" />
        : <TextField label="Código do ministério" value={code} onChangeText={setCode} placeholder="Cole o código enviado pelo líder" hint="O líder encontra o código na tela Ministério." />}
      {!!err && <Text style={{ color: t.err, marginBottom: 8 }}>{err}</Text>}
      <View style={{ flexDirection: 'row' }}><Btn title={busy ? 'Salvando...' : tab === 'new' ? 'Criar ministério' : 'Entrar'} onPress={submit} disabled={busy} /></View>
    </Sheet>
  );
}

function Home(c: any) {
  const t = useT();
  const [add, setAdd] = useState(false);
  const today = todayStr();
  const mine = c.me ? c.schedules.filter((s: Schedule) => (s.memberIds || []).includes(c.me.id) && s.date >= today).sort(bySched) : [];
  const pend = mine.filter((s: Schedule) => !s.conf?.[c.me.id]).length;
  const mo = String(new Date().getMonth() + 1).padStart(2, '0');
  const bd = c.members.filter((m: Member) => m.bday && m.bday.startsWith(mo)).sort((a: Member, b: Member) => (a.bday || '').localeCompare(b.bday || ''));
  const notice = [...c.notices].sort((a: Notice, b: Notice) => b.date.localeCompare(a.date))[0];
  const next = mine[0];

  return (
    <View>
      <Text style={{ color: t.ink, fontSize: 24, fontWeight: '800' }}>Olá, {first(c.me?.name || c.user.displayName || c.user.email)} 👋</Text>
      <Text style={{ color: t.mut, marginTop: 2 }}>Veja o que está por vir no seu ministério.</Text>

      {c.ministries.length === 0 ? (
        <View style={{ marginTop: 20 }}>
          <Empty icon="people-circle-outline" text="Você ainda não participa de nenhum ministério. Crie o seu ou entre com o código que o líder enviou." action={<View style={{ flexDirection: 'row', marginTop: 10 }}><Btn icon="add" title="Criar ou entrar" onPress={() => setAdd(true)} /></View>} />
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 }}>
            <Kpi icon="calendar-outline" label="Próxima escala" value={next ? `${fmtDate(next.date)} · ${next.start}` : 'Nenhuma'} sub={next?.title} onPress={() => c.go('escalas')} />
            <Kpi icon="thumbs-up-outline" label="Aguardando sua confirmação" value={String(pend)} sub={pend ? 'Toque para confirmar' : 'Tudo em dia'} onPress={() => c.go('escalas')} />
            <Kpi icon="warning-outline" warn={c.conflicts.length > 0} label="Choques de horário" value={String(c.conflicts.length)} sub={c.conflicts.length ? 'Veja abaixo' : 'Nenhum choque'} />
          </View>

          <Section icon="people-outline" title="Ministérios" count={c.ministries.length} link="+ Adicionar" onLink={() => setAdd(true)}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {c.ministries.map((m: Ministry) => {
                const on = m.id === c.ministry?.id;
                return (
                  <Pressable key={m.id} onPress={() => c.select(m.id)} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: on ? t.ac : t.card, borderWidth: 1, borderColor: on ? t.ac : t.line, borderRadius: 18, padding: 12, marginRight: 10, marginBottom: 10, minWidth: 220 }}>
                    <Avatar name={m.name} size={44} />
                    <View style={{ marginLeft: 6, flexShrink: 1 }}>
                      <Text numberOfLines={1} style={{ color: on ? t.acx : t.ink, fontWeight: '700' }}>{m.name}</Text>
                      <Text style={{ color: on ? t.acx : t.mut, fontSize: 12 }}>{m.memberUids?.length || 0} com acesso{on ? ' · selecionado' : ''}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </Section>

          {c.conflicts.length > 0 && (
            <Card style={{ borderColor: t.err }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}><Icon name="warning-outline" color={t.err} /><Text style={{ color: t.err, fontWeight: '700', marginLeft: 6 }}>Choques nas suas escalas</Text></View>
              {c.conflicts.slice(0, 5).map((x: string, i: number) => <Text key={i} style={{ color: t.ink, fontSize: 13 }}>• {x}</Text>)}
            </Card>
          )}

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
function Escalas(c: any) {
  const t = useT();
  const [tab, setTab] = useState<'up' | 'past'>('up');
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Schedule | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayStr());
  const [start, setStart] = useState('18:30');
  const [end, setEnd] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [warn, setWarn] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const today = todayStr();
  const list = [...c.schedules].sort(bySched);
  const shown = tab === 'up' ? list.filter((s: Schedule) => s.date >= today) : list.filter((s: Schedule) => s.date < today).reverse();

  const openForm = (s?: Schedule) => {
    setEdit(s || null); setTitle(s?.title || ''); setDate(s?.date || todayStr()); setStart(s?.start || '18:30'); setEnd(s?.end || '');
    setSel(s?.memberIds || []); setWarn([]); setErr(''); setOpen(true);
  };
  const toggle = (id: string) => { setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]); setWarn([]); };

  const save = async (force: boolean) => {
    setErr('');
    if (!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start)) { setErr('Preencha o nome, a data e o horário.'); return; }
    if (!sel.length) { setErr('Escolha ao menos uma pessoa.'); return; }
    setBusy(true);
    try {
      const e = endOf(start, end);
      if (!force) {
        const people = sel.map((id) => c.members.find((m: Member) => m.id === id)).filter(Boolean).map((m: Member) => ({ name: m.name, pid: pidOf(c.ministry.id, m) }));
        const w = await findConflicts(people, date, start, e, edit?.id);
        if (w.length) { setWarn(w); return; }
      }
      await saveSchedule(c.ministry, c.members, { title: title.trim(), date, start, end: e, memberIds: sel }, c.user.uid, edit || undefined);
      setOpen(false);
    } catch (x: any) { setErr(x.code === 'permission-denied' ? 'Sem permissão. Só líderes criam escalas.' : x.message || 'Erro'); }
    finally { setBusy(false); }
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
        <Chip text="Próximas" on={tab === 'up'} onPress={() => setTab('up')} />
        <Chip text="Anteriores" on={tab === 'past'} onPress={() => setTab('past')} />
        {c.isLeader && <View style={{ marginLeft: 'auto' }}><Btn icon="add" title="Nova escala" onPress={() => openForm()} /></View>}
      </View>
      {!c.isLeader && <Text style={{ color: t.mut, marginVertical: 8 }}>Só líderes criam escalas. Você confirma sua presença nas suas.</Text>}
      <View style={{ height: 10 }} />
      {shown.length === 0 ? <Empty icon="calendar-clear-outline" text={tab === 'up' ? 'Nenhuma escala próxima.' : 'Nenhuma escala anterior.'} /> : shown.map((s: Schedule) => <ScheduleCard key={s.id} s={s} c={c} onEdit={openForm} />)}

      <Sheet visible={open} title={edit ? 'Editar escala' : 'Nova escala'} onClose={() => setOpen(false)}>
        <TextField label="Nome do compromisso" value={title} onChangeText={(v: string) => { setTitle(v); setWarn([]); }} placeholder="Ex.: Culto de Celebração" autoCapitalize="sentences" />
        <DateField label="Data" value={date} onChange={(v: string) => { setDate(v); setWarn([]); }} />
        <DateField label="Início" kind="time" value={start} onChange={(v: string) => { setStart(v); setWarn([]); }} />
        <DateField label="Término (opcional; padrão 2h)" kind="time" value={end} onChange={(v: string) => { setEnd(v); setWarn([]); }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
          <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, flex: 1 }}>Quem vai participar ({sel.length})</Text>
          <Pressable onPress={() => { setSel(sel.length === c.members.length ? [] : c.members.map((m: Member) => m.id)); setWarn([]); }}><Text style={{ color: t.ac, fontWeight: '700', fontSize: 13 }}>{sel.length === c.members.length ? 'Limpar' : 'Selecionar todos'}</Text></Pressable>
        </View>
        {c.members.length === 0 && <Text style={{ color: t.mut, marginBottom: 8 }}>Cadastre os membros na tela Ministério primeiro.</Text>}
        {c.members.map((m: Member) => {
          const on = sel.includes(m.id);
          return (
            <Pressable key={m.id} onPress={() => toggle(m.id)} style={{ flexDirection: 'row', alignItems: 'center', padding: 8, borderRadius: 14, backgroundColor: on ? t.chip : 'transparent', marginBottom: 2 }}>
              <Avatar name={m.name} size={34} />
              <View style={{ flex: 1, marginLeft: 4 }}><Text style={{ color: t.ink, fontWeight: '600' }}>{m.name}</Text><Text style={{ color: t.mut, fontSize: 12 }}>{m.role}{m.email ? '' : ' · sem e-mail'}</Text></View>
              <Icon name={on ? 'checkbox' : 'square-outline'} color={on ? t.ac : t.mut} size={24} />
            </Pressable>
          );
        })}
        {warn.length > 0 && (
          <View style={{ padding: 10, borderRadius: 12, borderWidth: 1, borderColor: t.err, backgroundColor: t.chip, marginVertical: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}><Icon name="warning-outline" color={t.err} size={18} /><Text style={{ color: t.err, fontWeight: '700', marginLeft: 6 }}>Choques encontrados</Text></View>
            {warn.map((w, i) => <Text key={i} style={{ color: t.ink, fontSize: 13 }}>• {w}</Text>)}
          </View>
        )}
        {!!err && <Text style={{ color: t.err, marginVertical: 8 }}>{err}</Text>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          <Btn title={busy ? 'Verificando...' : warn.length ? 'Salvar mesmo assim' : 'Verificar e salvar'} onPress={() => save(warn.length > 0)} disabled={busy} />
          <Btn kind="ghost" title="Cancelar" onPress={() => setOpen(false)} />
        </View>
      </Sheet>
    </View>
  );
}

/* ---------- Ministério e cadastro de membros ---------- */
function Ministerio(c: any) {
  const t = useT();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [f, setF] = useState<any>({ name: '', role: '', email: '', phone: '', bday: '' });
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const code = c.ministry.id;
  const list = c.members.filter((m: Member) => (m.name + m.role).toLowerCase().includes(q.toLowerCase())).sort((a: Member, b: Member) => a.name.localeCompare(b.name));
  const copy = () => { try { (navigator as any).clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };

  const openForm = (m?: Member) => { setEditing(m || null); setF({ name: m?.name || '', role: m?.role || '', email: m?.email || '', phone: m?.phone || '', bday: m?.bday ? '2000-' + m.bday : '' }); setErr(''); setOpen(true); };
  const save = async () => {
    if (!f.name.trim()) { setErr('Digite o nome.'); return; }
    try {
      await saveMember(c.ministry.id, { ...f, bday: f.bday ? f.bday.slice(5) : '' }, editing?.id);
      setOpen(false);
    } catch (e: any) { setErr(e.code === 'permission-denied' ? 'Sem permissão. Só líderes cadastram membros.' : e.message || 'Erro'); }
  };

  return (
    <View>
      <Card>
        <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>{c.ministry.name}</Text>
        <Text style={{ color: t.mut, marginTop: 8, fontSize: 13 }}>Código de convite — quem entrar com ele passa a ver o ministério:</Text>
        <Text selectable style={{ color: t.ac, fontWeight: '700', marginVertical: 6 }}>{code}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {Platform.OS === 'web' && <Btn small kind="ghost" icon="copy-outline" title={copied ? 'Copiado ✓' : 'Copiar código'} onPress={copy} />}
          <Btn small icon="logo-whatsapp" title="Convidar por WhatsApp" onPress={() => openUrl('https://wa.me/?text=' + encodeURIComponent(`Entre no ministério "${c.ministry.name}". No app, toque em + Adicionar → Entrar com código e cole:\n${code}`))} />
        </View>
      </Card>

      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
        <View style={{ flex: 1, minWidth: 180, marginRight: 8 }}><TextField value={q} onChangeText={setQ} placeholder="Buscar pessoa ou função" /></View>
        {c.isLeader && <View style={{ marginBottom: 12 }}><Btn icon="person-add-outline" title="Novo membro" onPress={() => openForm()} /></View>}
      </View>

      {list.length === 0 ? <Empty icon="people-outline" text="Nenhum membro cadastrado. Toque em Novo membro para começar." /> : list.map((m: Member) => {
        const lead = !!m.uid && leadersOf(c.ministry).includes(m.uid);
        return (
          <Card key={m.id} style={{ padding: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
              <Avatar name={m.name} size={44} />
              <View style={{ flex: 1, minWidth: 160, marginLeft: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                  <Text style={{ color: t.ink, fontWeight: '700' }}>{m.name}{m.id === c.me?.id || m.uid === c.user.uid ? ' (você)' : ''}</Text>
                  {lead && <Pill text="Líder" color={t.acx} bg={t.ac} />}
                  <Pill text={m.uid ? 'Com acesso' : 'Sem conta'} />
                </View>
                <Text style={{ color: t.mut, fontSize: 13 }}>{m.role}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {!!m.email && <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}><Icon name="mail-outline" size={13} color={t.mut} /><Text style={{ color: t.mut, fontSize: 12, marginLeft: 3 }}>{m.email}</Text></View>}
                  {!!m.phone && <View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="call-outline" size={13} color={t.mut} /><Text style={{ color: t.mut, fontSize: 12, marginLeft: 3 }}>{m.phone}</Text></View>}
                </View>
              </View>
              {c.isLeader && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  <Btn small kind="ghost" icon="create-outline" title="Editar" onPress={() => openForm(m)} />
                  {!lead && !!m.uid && <Btn small kind="ghost" icon="ribbon-outline" title="Tornar líder" onPress={() => setLeader(c.ministry, m.uid).catch(() => {})} />}
                  {!lead && <Btn small kind="danger" icon="trash-outline" title="Remover" onPress={() => { if (confirmar(`Remover ${m.name} do ministério?`)) removeMember(c.ministry.id, m).catch(() => {}); }} />}
                </View>
              )}
            </View>
          </Card>
        );
      })}

      <Sheet visible={open} title={editing ? 'Editar membro' : 'Novo membro'} onClose={() => setOpen(false)}>
        <TextField label="Nome completo" value={f.name} onChangeText={(v: string) => setF({ ...f, name: v })} autoCapitalize="words" />
        <Text style={{ color: t.mut, fontWeight: '600', marginBottom: 6, fontSize: 13 }}>Função</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{ROLES.map((r) => <Chip key={r} text={r} on={f.role === r} onPress={() => setF({ ...f, role: r })} />)}</View>
        <TextField value={f.role} onChangeText={(v: string) => setF({ ...f, role: v })} placeholder="Ou digite outra função" autoCapitalize="sentences" />
        <TextField label="E-mail" value={f.email} onChangeText={(v: string) => setF({ ...f, email: v })} keyboardType="email-address"
          hint="Usado para achar choques entre ministérios e ligar a pessoa ao app quando ela entrar com este e-mail." />
        <TextField label="Telefone / WhatsApp" value={f.phone} onChangeText={(v: string) => setF({ ...f, phone: v })} keyboardType="phone-pad" />
        <DateField label="Aniversário" value={f.bday} onChange={(v: string) => setF({ ...f, bday: v })} />
        {!!err && <Text style={{ color: t.err, marginBottom: 8 }}>{err}</Text>}
        <View style={{ flexDirection: 'row' }}><Btn title="Salvar" onPress={save} /><Btn kind="ghost" title="Cancelar" onPress={() => setOpen(false)} /></View>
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
      {c.isLeader && <Card><TextField label="Novo aviso" value={txt} onChangeText={setTxt} placeholder="Ex.: Ensaio geral na sexta, às 20h" autoCapitalize="sentences" /><Btn icon="send-outline" title="Publicar" onPress={post} /></Card>}
      {list.length === 0 ? <Empty icon="megaphone-outline" text="Nenhum aviso publicado." /> : list.map((n: Notice) => (
        <Card key={n.id}>
          <View style={{ flexDirection: 'row' }}><Icon name="megaphone-outline" color={t.ac} style={{ marginRight: 10 }} /><View style={{ flex: 1 }}><Text style={{ color: t.ink }}>{n.text}</Text><Text style={{ color: t.mut, fontSize: 12, marginTop: 4 }}>{new Date(n.date).toLocaleDateString('pt-BR')}</Text></View></View>
          {c.isLeader && <Btn small kind="danger" icon="trash-outline" title="Excluir" onPress={() => deleteDoc(doc(db, 'ministries', c.ministry.id, 'notices', n.id)).catch(() => {})} />}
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
    await addDoc(collection(db, 'busy'), { kind: 'unavail', pid: emailOf(c.user), createdBy: c.user.uid, date, start: '00:00', end: '23:59', reason: why.trim() }).catch(() => {});
    setWhy('');
  };
  return (
    <View>
      <Card>
        <Text style={{ color: t.mut, marginBottom: 10, fontSize: 13 }}>Informe os dias em que você não pode servir. Os líderes de qualquer ministério são avisados ao tentar escalar você.</Text>
        <DateField label="Data" value={date} onChange={setDate} />
        <TextField label="Motivo (opcional)" value={why} onChangeText={setWhy} placeholder="Ex.: viagem" autoCapitalize="sentences" />
        <Btn icon="ban-outline" title="Informar indisponibilidade" onPress={add} />
      </Card>
      {mine.length === 0 ? <Empty icon="checkmark-circle-outline" text="Você não informou nenhuma indisponibilidade." /> : mine.map((b: Busy) => (
        <Card key={b.id}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="ban-outline" color={t.err} style={{ marginRight: 10 }} /><View style={{ flex: 1 }}><Text style={{ color: t.ink, fontWeight: '700' }}>{fmtDate(b.date, true)}</Text>{!!b.reason && <Text style={{ color: t.mut }}>{b.reason}</Text>}</View><Btn small kind="danger" title="Remover" onPress={() => deleteDoc(doc(db, 'busy', b.id)).catch(() => {})} /></View></Card>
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
  if (!rows.length) return <Empty text="Cadastre membros para ver o panorama." />;
  return <View>{rows.map((r: any) => (
    <Card key={r.m.id}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Avatar name={r.m.name} size={32} /><Text style={{ color: t.ink, fontWeight: '700', flex: 1 }}>{r.m.name}</Text><Text style={{ color: t.mut, fontSize: 13 }}>{r.total} no total · {r.next} próxima(s)</Text></View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: t.ac, width: `${Math.max(2, (r.total / max) * 100)}%`, marginTop: 8 }} />
    </Card>
  ))}</View>;
}

function Visao(c: any) {
  const t = useT();
  const today = todayStr();
  const pend = c.me ? c.schedules.filter((s: Schedule) => (s.memberIds || []).includes(c.me.id) && s.date >= today && !s.conf?.[c.me.id]).length : 0;
  const stats = [['people-outline', 'Membros', c.members.length], ['calendar-outline', 'Escalas', c.schedules.length], ['calendar-clear-outline', 'Próximas', c.schedules.filter((s: Schedule) => s.date >= today).length], ['megaphone-outline', 'Avisos', c.notices.length], ['thumbs-up-outline', 'Minhas pendentes', pend], ['warning-outline', 'Choques', c.conflicts.length]];
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{stats.map(([ic, l, v]: any) => <Kpi key={l} icon={ic} label={l} value={String(v)} warn={l === 'Choques' && v > 0} />)}</View>;
}

function Aniversarios(c: any) {
  const t = useT();
  const list = c.members.filter((m: Member) => m.bday).sort((a: Member, b: Member) => (a.bday || '').localeCompare(b.bday || ''));
  if (!list.length) return <Empty icon="gift-outline" text="Ninguém tem aniversário cadastrado. Informe a data ao cadastrar ou editar um membro." />;
  return <View>{list.map((m: Member) => (
    <Card key={m.id} style={{ padding: 12 }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Avatar name={m.name} size={40} /><Text style={{ color: t.ink, fontWeight: '700', flex: 1, marginLeft: 6 }}>{m.name}</Text><Icon name="gift-outline" color={t.ac} size={18} /><Text style={{ color: t.mut, marginLeft: 6 }}>{new Date('2000-' + m.bday + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</Text></View></Card>
  ))}</View>;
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
      <Text style={{ color: t.ac, fontSize: 64, fontWeight: '800', textAlign: 'center' }}>{bpm}</Text>
      <Text style={{ color: t.mut, textAlign: 'center', marginBottom: 12 }}>BPM</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' }}>
        <Btn kind="ghost" title="-5" onPress={() => adj(-5)} /><Btn kind="ghost" title="-1" onPress={() => adj(-1)} /><Btn kind="ghost" title="+1" onPress={() => adj(1)} /><Btn kind="ghost" title="+5" onPress={() => adj(5)} />
      </View>
      <View style={{ alignItems: 'center', marginTop: 8 }}>
        {Platform.OS === 'web' ? <Btn icon={on ? 'stop' : 'play'} title={on ? 'Parar' : 'Iniciar'} onPress={() => setOn(!on)} /> : <Text style={{ color: t.mut }}>O som do metrônomo chega na versão para celular.</Text>}
      </View>
    </Card>
  );
}

function Planos() {
  const t = useT();
  const p = [['Gratuito', 'Para começar: 1 ministério e até 10 membros.', 'leaf-outline'], ['Plus', 'Vários ministérios, mensagens e avisos sem limite.', 'rocket-outline'], ['Completo', 'Tudo do Plus, relatórios e notificações no celular.', 'diamond-outline']];
  return <View>{p.map(([n, d, ic]) => <Card key={n}><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: t.chip, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Icon name={ic} color={t.ac} /></View><View style={{ flex: 1 }}><Text style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>{n}</Text><Text style={{ color: t.mut }}>{d}</Text></View></View><Btn kind="ghost" small title="Em breve" onPress={() => {}} /></Card>)}</View>;
}

function Config(c: any) {
  const t = useT();
  const [name, setName] = useState(c.me?.name || '');
  const [role, setRole] = useState(c.me?.role || '');
  const [phone, setPhone] = useState(c.me?.phone || '');
  const [bday, setBday] = useState(c.me?.bday ? '2000-' + c.me.bday : '');
  const [ok, setOk] = useState(false);
  const save = async () => {
    if (!c.ministry || !c.me) return;
    await updateDoc(doc(db, 'ministries', c.ministry.id, 'members', c.me.id), { name: name.trim() || c.me.name, role: role.trim() || c.me.role, phone: phone.trim(), bday: bday ? bday.slice(5) : '', email: emailOf(c.user) }).catch(() => {});
    setOk(true); setTimeout(() => setOk(false), 2000);
  };
  return (
    <View>
      <Card>
        <Text style={{ color: t.ink, fontWeight: '700', marginBottom: 8 }}>Aparência</Text>
        <Btn kind="ghost" icon={c.isDark ? 'sunny-outline' : 'moon-outline'} title={c.isDark ? 'Usar tema claro' : 'Usar tema escuro'} onPress={c.onToggle} />
      </Card>
      {c.me && (
        <Card>
          <Text style={{ color: t.ink, fontWeight: '700', marginBottom: 10 }}>Meu perfil em “{c.ministry.name}”</Text>
          <TextField label="Nome" value={name} onChangeText={setName} autoCapitalize="words" />
          <TextField label="Função (ex.: Vocal, Bateria)" value={role} onChangeText={setRole} autoCapitalize="sentences" />
          <TextField label="Telefone / WhatsApp" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <DateField label="Aniversário" value={bday} onChange={setBday} />
          <Btn icon="save-outline" title={ok ? 'Salvo ✓' : 'Salvar'} onPress={save} />
        </Card>
      )}
      <Card><Text style={{ color: t.mut, marginBottom: 6 }}>{c.user.email}</Text><Btn kind="danger" icon="log-out-outline" title="Sair da conta" onPress={() => signOut(auth)} /></Card>
    </View>
  );
}

/* ---------- Estrutura principal ---------- */
export default function Main({ user, isDark, onToggle }: { user: User; isDark: boolean; onToggle: () => void }) {
  const t = useT();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const [route, setRoute] = useState('inicio');
  const [mid, setMid] = useState<string | null>(null);
  const [pick, setPick] = useState(false);
  const [more, setMore] = useState(false);
  const [addMin, setAddMin] = useState(false);

  const ministries = useList<Ministry>(() => query(collection(db, 'ministries'), where('memberUids', 'array-contains', user.uid)), [user.uid]);
  const ministry = ministries.find((m) => m.id === mid) || ministries[0] || null;
  const id = ministry?.id || null;
  const members = useList<Member>(id ? () => collection(db, 'ministries', id, 'members') : null, [id]);
  const schedules = useList<Schedule>(id ? () => collection(db, 'ministries', id, 'schedules') : null, [id]);
  const notices = useList<Notice>(id ? () => collection(db, 'ministries', id, 'notices') : null, [id]);
  const myBusy = useList<Busy>(() => query(collection(db, 'busy'), where('pid', 'in', myPids(user))), [user.uid]);
  const email = emailOf(user);
  const me = members.find((m) => m.uid === user.uid) || members.find((m) => m.id === user.uid) || members.find((m) => !!m.email && m.email.toLowerCase() === email);
  const isLeader = !!ministry && leadersOf(ministry).includes(user.uid);

  const today = todayStr();
  const up = myBusy.filter((b) => b.date >= today && b.kind === 'schedule');
  const conflicts: string[] = [];
  up.forEach((a, i) => up.slice(i + 1).forEach((b) => {
    if (a.date === b.date && overlap(a, b)) conflicts.push(`${fmtDate(a.date)}: ${labelBusy(a)} × ${labelBusy(b)}`);
  }));

  const go = (r: string) => { setRoute(r); setMore(false); };
  const c: any = { user, ministry, ministries, members, schedules, notices, myBusy, me, isLeader, conflicts, go, select: setMid, isDark, onToggle };
  const screens: any = { inicio: Home, escalas: Escalas, mensagens: Mensagens, ministerio: Ministerio, visao: Visao, avisos: Avisos, indisp: Indisp, panorama: Panorama, aniversarios: Aniversarios, metronomo: Metro, planos: Planos, config: Config };
  const Cur = screens[route] || Home;
  const needs = !ministry && !['inicio', 'config', 'planos', 'metronomo', 'indisp'].includes(route);
  const display = user.displayName || user.email || '';

  const Item = ({ k, label, icon }: any) => {
    const on = route === k;
    return (
      <Pressable onPress={() => go(k)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 12, borderRadius: 14, backgroundColor: on ? t.ac : 'transparent' }}>
        <Icon name={icon} size={20} color={on ? t.acx : t.ink} style={{ width: 30 }} />
        <Text style={{ color: on ? t.acx : t.ink, fontWeight: '600' }}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', backgroundColor: t.bg }}>
      {wide && (
        <View style={{ width: 280, flexGrow: 0, flexShrink: 0, borderRightWidth: 1, borderColor: t.line, backgroundColor: t.card }}>
          <ScrollView contentContainerStyle={{ padding: 14 }}>
            <View style={{ backgroundColor: t.ac, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <Avatar name={display} size={46} />
              <View style={{ marginLeft: 6, flex: 1 }}><Text numberOfLines={1} style={{ color: t.acx, fontWeight: '700' }}>{display}</Text><Text numberOfLines={1} style={{ color: t.acx, opacity: 0.8, fontSize: 12 }}>{user.email}</Text></View>
            </View>
            <View style={{ backgroundColor: t.chip, borderRadius: 20, padding: 6, marginBottom: 12 }}>{NAV1.map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}</View>
            {NAV2.map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}
            <View style={{ height: 1, backgroundColor: t.line, marginVertical: 10 }} />
            {NAV3.map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}
          </ScrollView>
        </View>
      )}

      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, backgroundColor: wide ? 'transparent' : t.card, borderBottomWidth: wide ? 0 : 1, borderColor: t.line }}>
          <Text style={{ color: t.ink, fontSize: 22, fontWeight: '800', flex: 1 }} numberOfLines={1}>{TITLES[route]}</Text>
          <Pressable onPress={() => (ministries.length ? setPick(true) : setAddMin(true))} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.chip, borderRadius: 22, paddingHorizontal: 12, paddingVertical: 8, maxWidth: wide ? 260 : 170 }}>
            <Text numberOfLines={1} style={{ color: t.ink, fontWeight: '600', flexShrink: 1 }}>{ministry?.name || 'Sem ministério'}</Text><Icon name="chevron-down" size={16} style={{ marginLeft: 4 }} />
          </Pressable>
          <Pressable onPress={() => go('inicio')} accessibilityLabel="Choques de horário" style={{ marginLeft: 12, padding: 4 }}>
            <Icon name="notifications-outline" size={24} />
            {conflicts.length > 0 && <View style={{ position: 'absolute', top: 2, right: 2, width: 10, height: 10, borderRadius: 5, backgroundColor: t.err }} />}
          </Pressable>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 40, maxWidth: 1000, width: '100%', alignSelf: 'center' }}>
          {needs ? <Empty icon="people-circle-outline" text="Crie ou entre em um ministério na tela Início." /> : <Cur {...c} />}
        </ScrollView>

        {!wide && (
          <View style={{ flexDirection: 'row', backgroundColor: t.card, borderTopWidth: 1, borderColor: t.line, paddingBottom: 6 }}>
            {NAV1.map((n) => {
              const on = route === n[0];
              return (
                <Pressable key={n[0]} onPress={() => go(n[0])} style={{ flex: 1, alignItems: 'center', paddingVertical: 8 }}>
                  <Icon name={on ? n[2].replace('-outline', '') : n[2]} size={22} color={on ? t.ac : t.mut} />
                  <Text style={{ color: on ? t.ac : t.mut, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{n[1]}</Text>
                </Pressable>
              );
            })}
            <Pressable onPress={() => setMore(true)} style={{ flex: 1, alignItems: 'center', paddingVertical: 8 }}>
              <Icon name="menu-outline" size={22} color={t.mut} /><Text style={{ color: t.mut, fontSize: 11, fontWeight: '600', marginTop: 2 }}>Mais</Text>
            </Pressable>
          </View>
        )}
      </View>

      <Sheet visible={more} title="Menu" onClose={() => setMore(false)}>
        {[...NAV2, ...NAV3].map((n) => <Item key={n[0]} k={n[0]} label={n[1]} icon={n[2]} />)}
      </Sheet>
      <Sheet visible={pick} title="Seus ministérios" onClose={() => setPick(false)}>
        {ministries.map((m) => (
          <Pressable key={m.id} onPress={() => { setMid(m.id); setPick(false); }} style={{ flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 14, backgroundColor: m.id === id ? t.chip : 'transparent' }}>
            <Avatar name={m.name} size={36} /><Text style={{ color: t.ink, fontWeight: '700', flex: 1 }}>{m.name}</Text>{m.id === id && <Icon name="checkmark" color={t.ac} />}
          </Pressable>
        ))}
        <Btn kind="ghost" icon="add" title="Adicionar ministério" onPress={() => { setPick(false); setAddMin(true); }} />
      </Sheet>
      <MinistrySheet c={c} visible={addMin} onClose={() => setAddMin(false)} />
    </View>
  );
}