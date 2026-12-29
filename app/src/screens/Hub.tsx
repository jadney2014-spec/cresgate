import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { arrayRemove, arrayUnion, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { ALERT_RED, Avatar, Btn, Card, Chip, Empty, Icon, Pill, Section, Sheet, TextField, useKeyboardOpen, useT } from '../ui';
import { Member, Network, Notice, SUGGESTED_NETWORKS, Schedule, bySched, createMinistry, createSuggestedNetworks, daysUntil, deleteNetwork, fmtDate, funcs, joinMinistry, muid, saveNetwork, todayStr } from '../data';
import { ScheduleCard } from './Escalas';
import { AppsBadge } from './LinkCadastro';
import { addDays, confirmar, emit, first, inviteLink, netColor, siteOrigin, openUrl, readFlag, setAction, setFlag, statusOf, toast } from '../extra';

const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const WK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const ICONS: [string, string][] = [['jovem', 'flame-outline'], ['homem', 'man-outline'], ['mulher', 'woman-outline'], ['casal', 'heart-outline'], ['kids', 'happy-outline'], ['crianc', 'happy-outline'], ['adolesc', 'rocket-outline'], ['recep', 'hand-left-outline'], ['louvor', 'musical-notes-outline'], ['midia', 'desktop-outline'], ['som', 'volume-high-outline'], ['limpeza', 'sparkles-outline'], ['interces', 'hand-right-outline'], ['cozinha', 'restaurant-outline']];
const netIcon = (name: string) => { const n = norm(name); const f = ICONS.find(([k]) => n.includes(k)); return f ? f[1] : 'git-network-outline'; };

function Tile({ icon, label, sub, onPress, tone }: any) {
  const t = useT();
  return (
    <Pressable onPress={onPress} style={{ flexGrow: 1, flexBasis: 150, marginRight: 10, marginBottom: 10, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 18, padding: 14 }}>
      <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: tone || t.ac, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}><Icon name={icon} size={20} color="#fff" /></View>
      <Text style={{ color: t.ink, fontWeight: '800' }}>{label}</Text>
      {!!sub && <Text style={{ color: t.mut, fontSize: 12 }}>{sub}</Text>}
    </Pressable>
  );
}

function Stat({ icon, label, value, warn }: any) {
  const t = useT();
  return (
    <View style={{ flexGrow: 1, flexBasis: 150, marginRight: 10, marginBottom: 10, backgroundColor: t.card, borderWidth: warn ? 2 : 1, borderColor: warn ? ALERT_RED : t.line, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: warn ? ALERT_RED : t.ac, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}><Icon name={icon} size={20} color="#fff" /></View>
      <View style={{ flex: 1 }}><Text style={{ color: t.ink, fontSize: 22, fontWeight: '800' }}>{value}</Text><Text style={{ color: t.mut, fontSize: 12 }}>{label}</Text></View>
    </View>
  );
}

/* ---------- Criar / entrar em ministério ---------- */
function AddMinistry({ c, visible, onClose }: any) {
  const t = useT();
  const [tab, setTab] = useState<'join' | 'new'>('join');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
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
      <Btn title={busy ? 'Salvando...' : tab === 'new' ? 'Criar ministério' : 'Entrar'} onPress={go} disabled={busy} />
    </Sheet>
  );
}

/* ---------- Faixa da semana ---------- */
function WeekStrip({ c }: any) {
  const t = useT();
  const today = todayStr();
  return (
    <View style={{ flexDirection: 'row' }}>
      {Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((d) => {
        const dt = new Date(d + 'T12:00:00');
        const all = c.schedules.filter((s: Schedule) => s.date === d);
        const mine = c.me ? all.filter((s: Schedule) => (s.memberIds || []).includes(c.me.id)) : [];
        const bad = c.clashes.some((k: any) => k.date === d);
        const on = mine.length > 0;
        return (
          <Pressable key={d} onPress={() => c.go('calendario')} accessibilityLabel={`Dia ${dt.getDate()}`} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, margin: 2, borderRadius: 14, backgroundColor: on ? t.ac : t.card, borderWidth: bad ? 2 : 1, borderColor: bad ? ALERT_RED : t.line }}>
            <Text style={{ color: on ? t.acx : t.mut, fontSize: 11, fontWeight: '700' }}>{d === today ? 'Hoje' : WK[dt.getDay()]}</Text>
            <Text style={{ color: on ? t.acx : t.ink, fontSize: 18, fontWeight: '800' }}>{dt.getDate()}</Text>
            <View style={{ flexDirection: 'row', height: 8, marginTop: 3 }}>{all.slice(0, 3).map((s: Schedule) => <View key={s.id} style={{ width: 7, height: 7, borderRadius: 4, marginHorizontal: 1, backgroundColor: on ? '#fff' : netColor(s.networkName) }} />)}</View>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- Primeiros passos (administrador) ---------- */
function Checklist({ c }: any) {
  const t = useT();
  const [hide, setHide] = useState(readFlag('hide-checklist'));
  const steps = [
    { ok: c.networks.length > 0, label: 'Criar as áreas da igreja', sub: 'Jovens, Mulheres, Culto de Celebração, Recepção...', icon: 'git-network-outline', go: () => c.go('redes') },
    { ok: c.members.length > 1, label: 'Cadastrar as pessoas', sub: 'Uma a uma ou por planilha', icon: 'person-add-outline', go: () => c.go('admin') },
    { ok: c.networks.some((n: Network) => (n.leaderUids || []).length > 0), label: 'Definir o líder de cada área', sub: 'Eles criam as escalas da própria área', icon: 'ribbon-outline', go: () => c.go('redes') },
    { ok: c.schedules.length > 0, label: 'Criar a primeira escala', sub: 'Manual ou com a escala do culto', icon: 'calendar-outline', go: () => { setAction('nova'); c.go('escalas'); } },
    { ok: readFlag('invited'), label: 'Convidar a equipe por link', sub: 'Pelo WhatsApp, em um toque', icon: 'share-social-outline', go: () => emit('invite') },
  ];
  const done = steps.filter((s) => s.ok).length;
  if (hide || done === steps.length) return null;
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ color: t.ink, fontSize: 17, fontWeight: '800', flex: 1 }}>Primeiros passos · {done}/{steps.length}</Text>
        <Pressable onPress={() => { setFlag('hide-checklist'); setHide(true); }}><Text style={{ color: t.mut, fontSize: 12 }}>Ocultar</Text></Pressable>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: t.chip, marginVertical: 10 }}><View style={{ height: 8, borderRadius: 4, backgroundColor: t.ok, width: `${(done / steps.length) * 100}%` }} /></View>
      {steps.map((s) => (
        <Pressable key={s.label} onPress={s.go} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
          <Icon name={s.ok ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={s.ok ? t.ok : t.mut} style={{ marginRight: 10 }} />
          <View style={{ flex: 1 }}><Text style={{ color: t.ink, fontWeight: '700', textDecorationLine: s.ok ? 'line-through' : 'none' }}>{s.label}</Text><Text style={{ color: t.mut, fontSize: 12 }}>{s.sub}</Text></View>
          {!s.ok && <Icon name="chevron-forward" size={18} color={t.mut} />}
        </Pressable>
      ))}
    </Card>
  );
}

/* ---------- Pendências (administrador e líderes) ---------- */
function Pendencias({ c }: any) {
  const t = useT();
  const today = todayStr();
  const mine: Schedule[] = c.schedules.filter((s: Schedule) => s.date >= today && c.canManage(s.networkId));
  const ids = new Set(mine.map((s) => s.id));
  const byId = new Map<string, any>(mine.map((s) => [s.id, s] as [string, any]));
  const declined = c.rsvps.filter((r: any) => r.status === 'no' && ids.has(r.scheduleId));
  const soon = c.rsvps.filter((r: any) => {
    if (r.status !== 'pending' || !ids.has(r.scheduleId)) return false;
    const s = byId.get(r.scheduleId);
    return (new Date(s.date + 'T' + s.start + ':00').getTime() - Date.now()) / 36e5 <= 48;
  });
  const noPhone = new Set(mine.flatMap((s) => (s.memberIds || []).filter((id) => !c.members.find((m: Member) => m.id === id)?.phone)));
  const items = [
    { n: c.clashes.length, icon: 'warning', text: 'choque(s) de escala', red: true, go: () => c.go('calendario') },
    { n: declined.length, icon: 'close-circle-outline', text: 'pessoa(s) não podem e precisam de substituto', red: true, go: () => c.go('escalas') },
    { n: soon.length, icon: 'help-circle-outline', text: 'sem resposta para escalas nas próximas 48h', go: () => c.go('escalas') },
    { n: noPhone.size, icon: 'call-outline', text: 'escalado(s) sem telefone cadastrado', go: () => c.go('admin') },
  ].filter((x) => x.n > 0);
  return (
    <Section icon="alert-circle-outline" title="Precisa de atenção" count={items.length}>
      {items.length === 0 ? <Card><View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="checkmark-circle" color={t.ok} size={22} style={{ marginRight: 8 }} /><Text style={{ color: t.ink, fontWeight: '700' }}>Tudo em ordem nas suas escalas.</Text></View></Card> : items.map((x) => (
        <Pressable key={x.text} onPress={x.go} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.card, borderWidth: x.red ? 2 : 1, borderColor: x.red ? ALERT_RED : t.line, borderRadius: 16, padding: 12, marginBottom: 8 }}>
          <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: x.red ? ALERT_RED : t.ac, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}><Icon name={x.icon} size={18} color="#fff" /></View>
          <Text style={{ color: t.ink, flex: 1 }}><Text style={{ fontWeight: '800' }}>{x.n} </Text>{x.text}</Text>
          <Icon name="chevron-forward" size={18} color={t.mut} />
        </Pressable>
      ))}
    </Section>
  );
}

/* ---------- Início ---------- */
export function HomeV2(c: any) {
  const t = useT();
  const [add, setAdd] = useState(false);
  const today = todayStr();
  const canCreate = c.isAdmin || c.networks.some((n: Network) => (n.leaderUids || []).includes(c.user.uid));
  const mine: Schedule[] = c.me ? c.schedules.filter((s: Schedule) => s.date >= today && (s.memberIds || []).includes(c.me.id)).sort(bySched) : [];
  const pend = c.me ? mine.filter((s) => statusOf(s, c.me, c.rsvps) === 'pending').length : 0;
  const mo = String(new Date().getMonth() + 1).padStart(2, '0');
  const bd = c.members.filter((m: Member) => m.bday && m.bday.startsWith(mo)).sort((a: Member, b: Member) => (a.bday || '').localeCompare(b.bday || ''));
  const notice = [...c.notices].sort((a: Notice, b: Notice) => b.date.localeCompare(a.date))[0];
  const dateStr = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <View>
      <Text style={{ color: t.ink, fontSize: 26, fontWeight: '800' }}>Olá, {first(c.me?.name || c.user.displayName || c.user.email)} 👋</Text>
      <Text style={{ color: t.mut, marginTop: 2, textTransform: 'capitalize' }}>{dateStr}</Text>

      {c.ministries.length === 0 ? (
        <View style={{ marginTop: 20 }}>
          <Empty icon="people-circle-outline" text="Você ainda não participa de nenhum ministério. Entre com o código ou o link enviado pelo administrador, ou crie o seu." action={<View style={{ flexDirection: 'row', marginTop: 10 }}><Btn icon="add" title="Entrar ou criar" onPress={() => setAdd(true)} /></View>} />
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 }}>
            <Stat icon="calendar-outline" value={String(mine.length)} label="Suas próximas escalas" />
            <Stat icon="thumbs-up-outline" value={String(pend)} label="Aguardando sua confirmação" warn={pend > 0} />
            <Stat icon="warning" value={String(c.clashes.length)} label="Choques de escala" warn={c.clashes.length > 0} />
          </View>

          {c.isAdmin && <Checklist c={c} />}

          <Section icon="flash-outline" title="Atalhos">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {canCreate && <Tile icon="calendar-outline" label="Nova escala" sub="Montar manualmente" onPress={() => { setAction('nova'); c.go('escalas'); }} />}
              {canCreate && <Tile icon="sparkles-outline" label="Escala do culto" sub="Com sugestão automática" tone="#7C3AED" onPress={() => { setAction('culto'); c.go('escalas'); }} />}
              {c.isAdmin && <Tile icon="person-add-outline" label="Nova pessoa" sub="Cadastrar membro" tone="#0F9D58" onPress={() => c.go('admin')} />}
              {c.isAdmin && <Tile icon="share-social-outline" label="Convidar" sub="Link pelo WhatsApp" tone="#0891B2" onPress={() => emit('invite')} />}
              <Tile icon="ban-outline" label="Indisponibilidade" sub="Dias que não posso" tone="#B45309" onPress={() => c.go('indisp')} />
              <Tile icon="calendar-number-outline" label="Calendário" sub="Visão do mês" tone="#4F46E5" onPress={() => c.go('calendario')} />
            </View>
          </Section>

          <Section icon="today-outline" title="Sua semana" link="Ver calendário" onLink={() => c.go('calendario')}><WeekStrip c={c} /></Section>

          {(c.isAdmin || canCreate) && <Pendencias c={c} />}

          <Section icon="calendar-outline" title="Minhas escalas" count={mine.length} link="Ver todas" onLink={() => c.go('escalas')}>
            {mine.length === 0 ? <Empty icon="calendar-clear-outline" text="Você não está em nenhuma escala próxima." /> : mine.slice(0, 3).map((s) => <ScheduleCard key={s.id} s={s} c={c} />)}
          </Section>

          <Section icon="git-network-outline" title="Áreas" count={c.networks.length} link="Ver todas" onLink={() => c.go('redes')}>
            {c.networks.length === 0 ? <Text style={{ color: t.mut }}>Nenhuma área criada ainda.</Text> : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {c.networks.map((n: Network) => (
                  <Pressable key={n.id} onPress={() => c.go('redes')} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12, marginRight: 8, marginBottom: 8 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: netColor(n.name), marginRight: 8 }} /><Text style={{ color: t.ink, fontWeight: '600' }}>{n.name}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </Section>

          <Section icon="megaphone-outline" title="Avisos" link="Ver todos" onLink={() => c.go('avisos')}>
            <Card><Text style={{ color: notice ? t.ink : t.mut }}>{notice ? notice.text : 'Nenhum aviso em destaque.'}</Text></Card>
          </Section>

          <Section icon="gift-outline" title="Aniversariantes do mês" count={bd.length} link="Ver todos" onLink={() => c.go('aniversarios')}>
            {bd.length === 0 ? <Text style={{ color: t.mut }}>Ninguém neste mês.</Text> : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {bd.map((m: Member) => <View key={m.id} style={{ alignItems: 'center', marginRight: 18, marginBottom: 8 }}><Avatar name={m.name} size={56} /><Text style={{ color: t.ink, fontSize: 12, marginTop: 4 }}>{first(m.name)}</Text><Text style={{ color: t.mut, fontSize: 11 }}>dia {parseInt((m.bday || '').slice(3), 10)}</Text></View>)}
              </View>
            )}
          </Section>
        </>
      )}
      <AddMinistry c={c} visible={add} onClose={() => setAdd(false)} />
    </View>
  );
}

/* ---------- Detalhe de uma rede ---------- */
export function RedeSheet({ c, net, onClose }: any) {
  const t = useT();
  const [q, setQ] = useState('');
  const [name, setName] = useState(net.name);
  const today = todayStr();
  const upc: Schedule[] = c.schedules.filter((s: Schedule) => s.networkId === net.id && s.date >= today).sort(bySched);
  const inNet = (m: Member) => (m.networkIds || []).includes(net.id);
  const list = c.members.filter((m: Member) => norm(m.name + ' ' + funcs(m).join(' ')).includes(norm(q))).sort((a: Member, b: Member) => Number(inNet(b)) - Number(inNet(a)) || a.name.localeCompare(b.name));
  const withAcc = c.members.filter((m: Member) => !!muid(m));
  const mid = c.ministry.id;
  const toggle = (m: Member) => updateDoc(doc(db, 'ministries', mid, 'members', m.id), { networkIds: inNet(m) ? arrayRemove(net.id) : arrayUnion(net.id) }).catch(() => toast('Não foi possível alterar.'));
  const toggleLeader = (u: string) => { const cur: string[] = net.leaderUids || []; saveNetwork(mid, { name: net.name, leaderUids: cur.includes(u) ? cur.filter((x) => x !== u) : [...cur, u] }, net.id).catch(() => toast('Não foi possível alterar.')); };

  return (
    <Sheet visible title={net.name} onClose={onClose}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
        <Btn small icon="add" title="Nova escala nesta área" onPress={() => { c.setNetFilter(net.id); setAction('nova'); c.go('escalas'); onClose(); }} />
        <Btn small kind="ghost" icon="calendar-outline" title="Ver escalas" onPress={() => { c.setNetFilter(net.id); c.go('escalas'); onClose(); }} />
      </View>

      <Text style={{ color: t.ink, fontWeight: '800', marginTop: 8, marginBottom: 6 }}>Próximas escalas ({upc.length})</Text>
      {upc.length === 0 ? <Text style={{ color: t.mut }}>Nenhuma escala próxima.</Text> : upc.slice(0, 4).map((s) => <Text key={s.id} style={{ color: t.ink, fontSize: 13, marginBottom: 2 }}>• {s.title} — {fmtDate(s.date)} · {s.start}</Text>)}

      <Text style={{ color: t.ink, fontWeight: '800', marginTop: 14, marginBottom: 6 }}>Líderes da área</Text>
      {c.isAdmin ? (
        withAcc.length === 0 ? <Text style={{ color: t.mut }}>Ninguém com conta ainda.</Text> : <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{withAcc.map((m: Member) => <Chip key={m.id} text={m.name} on={(net.leaderUids || []).includes(muid(m))} onPress={() => toggleLeader(muid(m))} />)}</View>
      ) : <Text style={{ color: t.mut }}>{withAcc.filter((m: Member) => (net.leaderUids || []).includes(muid(m))).map((m: Member) => m.name).join(', ') || 'Não definido'}</Text>}
      {c.isAdmin && <Text style={{ color: t.mut, fontSize: 12 }}>Líderes criam e editam as escalas desta área.</Text>}

      <Text style={{ color: t.ink, fontWeight: '800', marginTop: 14, marginBottom: 6 }}>Pessoas da área ({c.members.filter(inNet).length})</Text>
      <TextField value={q} onChangeText={setQ} placeholder="Buscar pessoa ou função" />
      {list.map((m: Member) => (
        <Pressable key={m.id} disabled={!c.isAdmin} onPress={() => toggle(m)} style={{ flexDirection: 'row', alignItems: 'center', padding: 6, borderRadius: 12, backgroundColor: inNet(m) ? t.chip : 'transparent', marginBottom: 2 }}>
          <Avatar name={m.name} size={34} />
          <View style={{ flex: 1, marginLeft: 4 }}><Text style={{ color: t.ink, fontWeight: '600' }}>{m.name}</Text><Text style={{ color: t.mut, fontSize: 12 }}>{funcs(m).join(' · ') || 'Sem função'}</Text></View>
          {c.isAdmin ? <Icon name={inNet(m) ? 'checkbox' : 'square-outline'} size={24} color={inNet(m) ? t.ac : t.mut} /> : inNet(m) ? <Icon name="checkmark" size={18} color={t.ac} /> : null}
        </Pressable>
      ))}

      {c.isAdmin && (
        <View style={{ marginTop: 16 }}>
          <TextField label="Nome da área" value={name} onChangeText={setName} autoCapitalize="words" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <Btn small icon="save-outline" title="Salvar nome" onPress={() => { if (name.trim()) saveNetwork(mid, { name, leaderUids: net.leaderUids || [] }, net.id).then(() => toast('Nome atualizado.')).catch(() => toast('Não foi possível salvar.')); }} />
            <Btn small kind="danger" icon="trash-outline" title="Excluir área" onPress={() => { if (confirmar(`Excluir a área “${net.name}”? As escalas já criadas continuam existindo.`)) deleteNetwork(mid, net.id).then(() => { toast('Área excluída.'); onClose(); }).catch(() => toast('Não foi possível excluir.')); }} />
          </View>
        </View>
      )}
    </Sheet>
  );
}

/* ---------- Redes ---------- */
export function RedesV2(c: any) {
  const t = useT();
  const [openId, setOpenId] = useState('');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const today = todayStr();
  const free = SUGGESTED_NETWORKS.filter((n) => !c.networks.some((x: Network) => norm(x.name).includes(norm(n)) || norm(n).includes(norm(x.name))));
  const semRede = c.members.filter((m: Member) => !(m.networkIds || []).length);
  const net: Network | undefined = c.networks.find((n: Network) => n.id === openId);
  const create = async () => {
    if (!name.trim()) { setErr('Digite o nome da área.'); return; }
    try { await saveNetwork(c.ministry.id, { name, leaderUids: [] }); setAdding(false); setName(''); toast('Área criada.'); }
    catch (e: any) { setErr(e.code === 'permission-denied' ? 'Só administradores criam áreas.' : 'Não foi possível criar.'); }
  };
  return (
    <View>
      {c.isAdmin && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Btn icon="add" title="Nova área" onPress={() => { setErr(''); setAdding(true); }} />
          {free.length > 0 && <Btn kind="ghost" icon="sparkles-outline" title="Criar áreas sugeridas" onPress={() => { if (confirmar(`Criar ${free.length} áreas sugeridas?\n\n${free.join(', ')}`)) createSuggestedNetworks(c.ministry.id, free).then(() => toast('Áreas criadas.')).catch(() => toast('Não foi possível criar.')); }} />}
        </View>
      )}
      <Text style={{ color: t.mut, marginVertical: 8, fontSize: 13 }}>Toque em uma área para ver as pessoas, escolher os líderes e criar escalas dela. O app avisa quando alguém é escalado em dois lugares ao mesmo tempo.</Text>
      {c.networks.length > 0 && semRede.length > 0 && (
        <Card style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="information-circle-outline" size={20} color={t.ac} style={{ marginRight: 8 }} /><Text style={{ color: t.ink, flex: 1, fontSize: 13 }}>{semRede.length} pessoa(s) ainda não estão em nenhuma área.</Text></Card>
      )}
      {c.networks.length === 0 ? <Empty icon="git-network-outline" text="Nenhuma área criada. Use “Criar áreas sugeridas” para começar." /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {c.networks.map((n: Network) => {
            const people = c.members.filter((m: Member) => (m.networkIds || []).includes(n.id));
            const upc: Schedule[] = c.schedules.filter((s: Schedule) => s.networkId === n.id && s.date >= today).sort(bySched);
            const leads = c.members.filter((m: Member) => !!muid(m) && (n.leaderUids || []).includes(muid(m)));
            return (
              <Pressable key={n.id} onPress={() => setOpenId(n.id)} style={{ flexGrow: 1, flexBasis: 300, maxWidth: '100%', marginRight: 12, marginBottom: 12 }}>
                <View style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, overflow: 'hidden' }}>
                  <View style={{ backgroundColor: netColor(n.name), padding: 14, flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: 'rgba(255,255,255,.22)', alignItems: 'center', justifyContent: 'center', marginRight: 10 }}><Icon name={netIcon(n.name)} size={22} color="#fff" /></View>
                    <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17, fontWeight: '800', flex: 1 }}>{n.name}</Text>
                    <Icon name="chevron-forward" size={20} color="#fff" />
                  </View>
                  <View style={{ padding: 14 }}>
                    <View style={{ flexDirection: 'row', marginBottom: 10 }}>
                      <View style={{ flex: 1 }}><Text style={{ color: t.ink, fontSize: 20, fontWeight: '800' }}>{people.length}</Text><Text style={{ color: t.mut, fontSize: 12 }}>pessoa(s)</Text></View>
                      <View style={{ flex: 1 }}><Text style={{ color: t.ink, fontSize: 20, fontWeight: '800' }}>{upc.length}</Text><Text style={{ color: t.mut, fontSize: 12 }}>escala(s) próxima(s)</Text></View>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 34, marginBottom: 8 }}>
                      {people.slice(0, 6).map((m: Member) => <Avatar key={m.id} name={m.name} size={30} />)}
                      {people.length > 6 && <Text style={{ color: t.mut, fontSize: 12 }}>+{people.length - 6}</Text>}
                      {people.length === 0 && <Text style={{ color: t.mut, fontSize: 12 }}>Ninguém na área ainda</Text>}
                    </View>
                    <Text style={{ color: t.mut, fontSize: 12 }}>Líder(es): {leads.length ? leads.map((m: Member) => m.name).join(', ') : 'não definido'}</Text>
                    <Text style={{ color: t.ink, fontSize: 12, marginTop: 4 }}>{upc[0] ? `Próxima: ${upc[0].title} · ${fmtDate(upc[0].date)} ${upc[0].start}` : 'Sem escalas próximas'}</Text>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      {!!net && <RedeSheet c={c} net={net} onClose={() => setOpenId('')} />}
      <Sheet visible={adding} title="Nova área" onClose={() => setAdding(false)}>
        <TextField label="Nome da área" value={name} onChangeText={setName} placeholder="Ex.: Rede de Jovens" autoCapitalize="words" />
        {free.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>{free.map((n) => <Chip key={n} text={n} onPress={() => setName(n)} />)}</View>}
        {!!err && <Text style={{ color: t.err, marginBottom: 8 }}>{err}</Text>}
        <View style={{ flexDirection: 'row' }}><Btn title="Criar área" onPress={create} /><Btn kind="ghost" title="Cancelar" onPress={() => setAdding(false)} /></View>
      </Sheet>
    </View>
  );
}

/* ---------- Relatórios ---------- */
export function Relatorios(c: any) {
  const t = useT();
  const [days, setDays] = useState(90);
  const today = todayStr();
  const from = addDays(today, -days);
  const past: Schedule[] = c.schedules.filter((s: Schedule) => s.date >= from && s.date <= today);
  const stats = c.members.map((m: Member) => {
    const mine = past.filter((s) => (s.memberIds || []).includes(m.id));
    return { m, n: mine.length, yes: mine.filter((s) => statusOf(s, m, c.rsvps) === 'yes').length, no: mine.filter((s) => statusOf(s, m, c.rsvps) === 'no').length };
  });
  const total = stats.reduce((a: number, s: any) => a + s.n, 0);
  const yesT = stats.reduce((a: number, s: any) => a + s.yes, 0);
  const noT = stats.reduce((a: number, s: any) => a + s.no, 0);
  const rate = total ? Math.round((yesT / total) * 100) : null;
  const never = c.members.filter((m: Member) => !c.schedules.some((s: Schedule) => (s.memberIds || []).includes(m.id)));
  const ranking = [...stats].filter((s: any) => s.n > 0).sort((a: any, b: any) => b.n - a.n).slice(0, 10);
  const active = stats.filter((s: any) => s.n > 0).length;
  const avg = total / Math.max(1, active);
  const heavy = stats.filter((s: any) => s.n >= 4 && s.n > avg * 1.6);
  const byNet = c.networks.map((n: Network) => ({ n, k: past.filter((s) => s.networkId === n.id).length })).sort((a: any, b: any) => b.k - a.k);
  const max = Math.max(1, ...ranking.map((r: any) => r.n));
  const maxN = Math.max(1, ...byNet.map((x: any) => x.k));

  const csv = () => {
    if (Platform.OS !== 'web') return;
    const rows = ['nome;escalas;confirmadas;recusas', ...stats.map((s: any) => `${String(s.m.name).replace(/;/g, ',')};${s.n};${s.yes};${s.no}`)];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `relatorio-${days}-dias.csv`;
    document.body.appendChild(a); a.click(); a.remove();
  };
  if (!c.members.length) return <Empty icon="bar-chart-outline" text="Cadastre pessoas para ver os relatórios." />;

  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
        {[30, 90, 365].map((d) => <Chip key={d} text={d === 365 ? '1 ano' : `${d} dias`} on={days === d} onPress={() => setDays(d)} />)}
        {Platform.OS === 'web' && <View style={{ marginLeft: 'auto' }}><Btn small kind="ghost" icon="download-outline" title="Baixar CSV" onPress={csv} /></View>}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
        <Stat icon="calendar-outline" value={String(past.length)} label="Escalas no período" />
        <Stat icon="thumbs-up-outline" value={rate === null ? '—' : rate + '%'} label="Taxa de confirmação" />
        <Stat icon="close-circle-outline" value={String(noT)} label="Recusas" warn={noT > 0} />
        <Stat icon="person-outline" value={String(never.length)} label="Nunca escalados" />
      </View>

      <Section icon="trophy-outline" title="Quem mais serviu">
        {ranking.length === 0 ? <Empty icon="bar-chart-outline" text="Nenhuma escala neste período." /> : ranking.map((r: any) => (
          <Card key={r.m.id} style={{ padding: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}><Avatar name={r.m.name} size={30} /><Text style={{ color: t.ink, fontWeight: '700', flex: 1 }}>{r.m.name}</Text><Text style={{ color: t.mut, fontSize: 12 }}>{r.n} escala(s) · {Math.round((r.yes / r.n) * 100)}% confirmou</Text></View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: t.ac, width: `${Math.max(3, (r.n / max) * 100)}%`, marginTop: 8 }} />
          </Card>
        ))}
      </Section>

      {heavy.length > 0 && (
        <Section icon="flame-outline" title="Muito escalados" count={heavy.length}>
          <Text style={{ color: t.mut, fontSize: 13, marginBottom: 6 }}>Servem bem acima da média. Vale distribuir melhor para evitar cansaço.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{heavy.map((s: any) => <Chip key={s.m.id} text={`${s.m.name} · ${s.n}×`} />)}</View>
        </Section>
      )}

      {never.length > 0 && (
        <Section icon="person-add-outline" title="Nunca escalados" count={never.length}>
          <Text style={{ color: t.mut, fontSize: 13, marginBottom: 6 }}>Pessoas que ainda não serviram em nenhuma escala.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{never.slice(0, 30).map((m: Member) => <Chip key={m.id} text={m.name} onPress={() => c.openProfile(m.id)} />)}</View>
        </Section>
      )}

      {byNet.length > 0 && (
        <Section icon="git-network-outline" title="Escalas por área">
          {byNet.map((x: any) => (
            <View key={x.n.id} style={{ marginBottom: 8 }}>
              <View style={{ flexDirection: 'row' }}><Text style={{ color: t.ink, fontWeight: '600', flex: 1 }}>{x.n.name}</Text><Text style={{ color: t.mut }}>{x.k}</Text></View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: netColor(x.n.name), width: `${Math.max(2, (x.k / maxN) * 100)}%`, marginTop: 4 }} />
            </View>
          ))}
        </Section>
      )}
    </View>
  );
}

/* ---------- Contadores no menu ---------- */
export function NavBadge({ k, c }: any) {
  if (k === 'admin' && c.isAdmin && c.ministry) return <AppsBadge c={c} />;
  let n = 0;
  const today = todayStr();
  if (k === 'escalas' && c.me) n = c.schedules.filter((s: Schedule) => s.date >= today && (s.memberIds || []).includes(c.me.id) && statusOf(s, c.me, c.rsvps) === 'pending').length;
  if (k === 'avisos') n = (c.notifs || []).filter((x: any) => x.route === 'avisos').length;
  if (k === 'calendario') n = c.clashes.length;
  if (!n) return null;
  return <View style={{ marginLeft: 'auto', minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: ALERT_RED, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{n}</Text></View>;
}

/* ---------- Camada global: botão +, busca, convite, avisos rápidos ---------- */
export function GlobalLayer({ c }: any) {
  const t = useT();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const [menu, setMenu] = useState(false);
  const kb = useKeyboardOpen();
  const [search, setSearch] = useState(false);
  const [invite, setInvite] = useState(false);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState('');
  const canCreate = c.isAdmin || c.networks.some((n: Network) => (n.leaderUids || []).includes(c.user.uid));

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let timer: any;
    const s = () => { setQ(''); setSearch(true); };
    const i = () => setInvite(true);
    const m = (e: any) => { setMsg(String(e.detail || '')); clearTimeout(timer); timer = setTimeout(() => setMsg(''), 2600); };
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); s(); } };
    window.addEventListener('cresgate-search', s); window.addEventListener('cresgate-invite', i); window.addEventListener('cresgate-toast', m); window.addEventListener('keydown', k);
    return () => { clearTimeout(timer); window.removeEventListener('cresgate-search', s); window.removeEventListener('cresgate-invite', i); window.removeEventListener('cresgate-toast', m); window.removeEventListener('keydown', k); };
  }, []);

  // Entrada por link de convite (?join=...)
  useEffect(() => {
    let code = '';
    try { code = localStorage.getItem('cresgate-join') || ''; } catch {}
    if (!code) return;
    try { localStorage.removeItem('cresgate-join'); } catch {}
    joinMinistry(c.user, code).then((id) => { c.select(id); toast('Você entrou no ministério! 🙏'); }).catch((e: any) => {
      if (String(e?.message || '').includes('já participa')) { c.select(code); toast('Você já participa deste ministério.'); }
      else toast(e?.message || 'Não foi possível entrar com este convite.');
    });
  }, [c.user.uid]);

  const n = norm(q);
  const people = n ? c.members.filter((m: Member) => norm(m.name + ' ' + (m.email || '') + ' ' + funcs(m).join(' ')).includes(n)).slice(0, 6) : [];
  const scheds = n ? [...c.schedules].filter((s: Schedule) => norm(s.title + ' ' + (s.networkName || '') + ' ' + s.date).includes(n)).sort(bySched).slice(0, 6) : [];
  const nets = n ? c.networks.filter((x: Network) => norm(x.name).includes(n)).slice(0, 5) : [];
  const nots = n ? c.notices.filter((x: Notice) => norm(x.text).includes(n)).slice(0, 4) : [];
  const none = !!n && !people.length && !scheds.length && !nets.length && !nots.length;
  const close = (fn: () => void) => () => { setSearch(false); fn(); };

  const link = c.ministry ? siteOrigin() : '';
  const wa = c.ministry ? `Olá! 🙏 Você foi convidado(a) para o ministério *${c.ministry.name}*.\n\nAbra o link, crie sua conta com o MESMO e-mail que você informou no seu cadastro, confirme o e-mail e pronto:\n${link}` : '';
  const copy = (what: string, text: string) => { try { (navigator as any).clipboard.writeText(text); setCopied(what); setFlag('invited'); setTimeout(() => setCopied(''), 1800); } catch {} };

  const items: any[] = ([
    canCreate && ['calendar-outline', 'Nova escala', 'Montar manualmente', () => { setAction('nova'); c.go('escalas'); }],
    canCreate && ['sparkles-outline', 'Escala do culto', 'Modelo de mensagem e sugestão automática', () => { setAction('culto'); c.go('escalas'); }],
    c.isAdmin && ['person-add-outline', 'Nova pessoa', 'Cadastrar membro', () => c.go('admin')],
    c.isAdmin && ['megaphone-outline', 'Novo aviso', 'Publicar para todos', () => c.go('avisos')],
    ['ban-outline', 'Indisponibilidade', 'Informar dias em que não posso servir', () => c.go('indisp')],
    c.isAdmin && ['share-social-outline', 'Convidar por link', 'Enviar o link do ministério', () => setInvite(true)],
    ['search-outline', 'Buscar', 'Pessoas, escalas, áreas e avisos', () => { setQ(''); setSearch(true); }],
  ] as any[]).filter(Boolean);

  const Row = ({ icon, title, sub, onPress }: any) => (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 14, backgroundColor: t.chip, marginBottom: 6 }}>
      <Icon name={icon} size={20} color={t.ac} style={{ marginRight: 10 }} />
      <View style={{ flex: 1 }}><Text style={{ color: t.ink, fontWeight: '700' }}>{title}</Text>{!!sub && <Text style={{ color: t.mut, fontSize: 12 }}>{sub}</Text>}</View>
      <Icon name="chevron-forward" size={16} color={t.mut} />
    </Pressable>
  );

  return (
    <>
      {!!c.ministry && !c.hideFab && (
        <Pressable onPress={() => setMenu(true)} accessibilityLabel="Criar" style={[{ display: kb ? 'none' : 'flex', position: 'absolute', right: 16, bottom: wide ? 24 : 96, width: 56, height: 56, borderRadius: 28, backgroundColor: t.ac, alignItems: 'center', justifyContent: 'center' }, (Platform.OS === 'web' ? { boxShadow: '0 4px 14px rgba(0,0,0,.28)' } : { elevation: 6 }) as any]}>
          <Icon name="add" size={30} color={t.acx} />
        </Pressable>
      )}
      {!!msg && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: wide ? 30 : 108, alignItems: 'center', pointerEvents: 'none' } as any}>
          <View style={{ backgroundColor: t.ink, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, maxWidth: 420 }}><Text style={{ color: t.bg, fontWeight: '700' }}>{msg}</Text></View>
        </View>
      )}

      <Sheet visible={menu} title="Criar" onClose={() => setMenu(false)}>
        {items.map((x) => <Row key={x[1]} icon={x[0]} title={x[1]} sub={x[2]} onPress={() => { setMenu(false); x[3](); }} />)}
      </Sheet>

      <Sheet visible={search} title="Buscar" onClose={() => setSearch(false)}>
        <TextField value={q} onChangeText={setQ} placeholder="Nome, escala, área ou aviso" autoFocus autoCapitalize="none" />
        {!n && <Text style={{ color: t.mut, fontSize: 13 }}>Dica: use Ctrl + K em qualquer tela para abrir a busca.</Text>}
        {none && <Text style={{ color: t.mut }}>Nada encontrado para “{q}”.</Text>}
        {people.length > 0 && <Text style={{ color: t.mut, fontWeight: '700', fontSize: 12, marginVertical: 6 }}>PESSOAS</Text>}
        {people.map((m: Member) => <Row key={m.id} icon="person-outline" title={m.name} sub={funcs(m).join(' · ') || m.email} onPress={close(() => c.openProfile(m.id))} />)}
        {scheds.length > 0 && <Text style={{ color: t.mut, fontWeight: '700', fontSize: 12, marginVertical: 6 }}>ESCALAS</Text>}
        {scheds.map((s: Schedule) => <Row key={s.id} icon="calendar-outline" title={s.title} sub={`${fmtDate(s.date)} · ${s.start}${s.networkName ? ' · ' + s.networkName : ''}`} onPress={close(() => { c.setNetFilter(''); c.go('escalas'); })} />)}
        {nets.length > 0 && <Text style={{ color: t.mut, fontWeight: '700', fontSize: 12, marginVertical: 6 }}>ÁREAS</Text>}
        {nets.map((x: Network) => <Row key={x.id} icon="git-network-outline" title={x.name} onPress={close(() => c.go('redes'))} />)}
        {nots.length > 0 && <Text style={{ color: t.mut, fontWeight: '700', fontSize: 12, marginVertical: 6 }}>AVISOS</Text>}
        {nots.map((x: Notice) => <Row key={x.id} icon="megaphone-outline" title={x.text} onPress={close(() => c.go('avisos'))} />)}
      </Sheet>

      <Sheet visible={invite && !!c.ministry} title="Convidar para o ministério" onClose={() => setInvite(false)}>
        {c.isAdmin ? (
          <View>
            <Text style={{ color: t.mut, fontSize: 13, marginBottom: 8 }}>Antes de convidar, cadastre a pessoa com o e-mail dela (em Administração). Depois mande este link: ela cria a conta com ESSE e-mail, confirma o e-mail e entra em “{c.ministry?.name}” automaticamente. Quem não estiver cadastrado não entra, mesmo com o link.</Text>
            <View style={{ backgroundColor: t.chip, borderRadius: 14, padding: 12 }}><Text selectable style={{ color: t.ac, fontWeight: '700' }}>{link || 'Nenhum código ativo. Gere um em Administração > Ministério.'}</Text></View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
              <Btn icon="logo-whatsapp" title="Enviar no WhatsApp" onPress={() => { if (!link) return; setFlag('invited'); openUrl('https://wa.me/?text=' + encodeURIComponent(wa)); }} />
              {Platform.OS === 'web' && <Btn kind="ghost" icon="copy-outline" title={copied === 'l' ? 'Copiado ✓' : 'Copiar link'} onPress={() => copy('l', link)} />}
              {Platform.OS === 'web' && <Btn kind="ghost" icon="key-outline" title={copied === 'c' ? 'Copiado ✓' : 'Copiar só o código'} onPress={() => copy('c', c.ministry.inviteCode || '')} />}
            </View>
            <Text style={{ color: t.mut, fontSize: 12, marginTop: 10 }}>Mesmo com o link, só entra quem estiver cadastrado com e-mail confirmado.</Text>
          </View>
        ) : <Text style={{ color: t.mut }}>Só administradores enviam convites.</Text>}
      </Sheet>
    </>
  );
}