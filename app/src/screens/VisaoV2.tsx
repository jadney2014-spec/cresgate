import { useMemo, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { ALERT_RED, Avatar, Btn, Chip, DateField, Empty, Icon, Sheet, TextField, useT } from '../ui';
import { Member, Network, Schedule, Unav, allClashes, bySched, fmtDate, funcs, todayStr } from '../data';
import { addDays, netColor, statusOf, toast } from '../extra';

const pad = (n: number) => String(n).padStart(2, '0');
const br = (s: string) => s.split('-').reverse().join('/');
const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const PRESETS: [string, string][] = [['mes', 'Este mês'], ['prox30', 'Próximos 30 dias'], ['ult30', 'Últimos 30 dias'], ['ult90', 'Últimos 90 dias'], ['ano', 'Este ano'], ['custom', 'Personalizado']];
const TITLES: Record<string, string> = { escalas: 'Escalas', choques: 'Choques de escala', membros: 'Membros escalados', escalacoes: 'Total de escalações', confirm: 'Confirmações de presença', faltas: 'Faltas', indisp: 'Indisponibilidades', funcoes: 'Funções associadas' };

function rangeOf(p: string, cs: string, ce: string): [string, string] {
  const now = new Date(); const y = now.getFullYear(); const m = now.getMonth(); const today = todayStr();
  if (p === 'mes') return [`${y}-${pad(m + 1)}-01`, `${y}-${pad(m + 1)}-${pad(new Date(y, m + 1, 0).getDate())}`];
  if (p === 'prox30') return [today, addDays(today, 30)];
  if (p === 'ult30') return [addDays(today, -30), today];
  if (p === 'ult90') return [addDays(today, -90), today];
  if (p === 'ano') return [`${y}-01-01`, `${y}-12-31`];
  const ok = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const a = ok(cs) ? cs : today; const b = ok(ce) && ce >= a ? ce : a;
  return [a, b];
}

function StatCard({ value, label, icon, pct, hero, warn, onPress }: any) {
  const t = useT();
  const fg = hero ? t.acx : t.ink;
  const sub = hero ? t.acx : t.mut;
  const hasPct = pct !== null && pct !== undefined;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Toque para ver os detalhes.`}
      style={{ flex: 1, minHeight: 176, borderRadius: 22, borderWidth: warn ? 2 : 1, borderColor: warn ? ALERT_RED : hero ? t.ac : t.line, backgroundColor: hero ? t.ac : t.card, padding: 16, justifyContent: 'space-between' }}>
      <View>
        <Text style={{ color: warn ? ALERT_RED : fg, fontSize: 34, fontWeight: '800' }}>{value}</Text>
        <Text style={{ color: fg, fontSize: 16, fontWeight: '700', marginTop: 4 }}>{label}</Text>
      </View>
      <View>
        {hasPct && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <Text style={{ color: sub, fontSize: 12, width: 38 }}>{pct}%</Text>
            <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: hero ? 'rgba(255,255,255,.3)' : t.chip }}>
              <View style={{ height: 8, borderRadius: 4, width: `${Math.min(100, pct)}%` as any, backgroundColor: warn ? ALERT_RED : hero ? t.acx : t.ac }} />
            </View>
          </View>
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Icon name={icon} size={24} color={warn ? ALERT_RED : fg} />
          <Icon name="chevron-forward" size={20} color={sub} />
        </View>
      </View>
    </Pressable>
  );
}

function Row({ left, title, sub, right, onPress, danger }: any) {
  const t = useT();
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 14, backgroundColor: t.chip, marginBottom: 6, borderWidth: danger ? 2 : 0, borderColor: ALERT_RED }}>
      {left}
      <View style={{ flex: 1, marginLeft: left ? 8 : 0 }}>
        <Text style={{ color: t.ink, fontWeight: '700' }}>{title}</Text>
        {!!sub && <Text style={{ color: t.mut, fontSize: 12 }}>{sub}</Text>}
      </View>
      {right}
      {!!onPress && <Icon name="chevron-forward" size={16} color={t.mut} />}
    </Pressable>
  );
}

function H({ text, n }: { text: string; n?: number }) {
  const t = useT();
  return <Text style={{ color: t.ink, fontWeight: '800', marginTop: 10, marginBottom: 6 }}>{text}{n !== undefined ? ` (${n})` : ''}</Text>;
}

export function VisaoV2(c: any) {
  const t = useT();
  const { width } = useWindowDimensions();
  const avail = Math.min(1000, width - (width >= 1000 ? 280 : 0) - 32);
  const cols = avail >= 760 ? 4 : 2;
  const [preset, setPreset] = useState('mes');
  const [cs, setCs] = useState(todayStr());
  const [ce, setCe] = useState(todayStr());
  const [netId, setNetId] = useState('');
  const [memId, setMemId] = useState('');
  const [fOpen, setFOpen] = useState(false);
  const [fq, setFq] = useState('');
  const [open, setOpen] = useState('');
  const today = todayStr();
  const [from, to] = rangeOf(preset, cs, ce);
  const net: Network | undefined = c.networks.find((n: Network) => n.id === netId);
  const mem: Member | undefined = c.members.find((m: Member) => m.id === memId);

  const d = useMemo(() => {
    const members: Member[] = c.members;
    const byId = new Map<string, Member>(members.map((m) => [m.id, m] as [string, Member]));
    const uniSet = new Set<string>(members.filter((m) => (!netId || (m.networkIds || []).includes(netId)) && (!memId || m.id === memId)).map((m) => m.id));
    const scheds: Schedule[] = c.schedules.filter((s: Schedule) => s.date >= from && s.date <= to && (!netId || s.networkId === netId) && (!memId || (s.memberIds || []).includes(memId))).sort(bySched);
    const pairs: { s: any; m: Member }[] = [];
    scheds.forEach((s: any) => (s.memberIds || []).forEach((id: string) => { const m = byId.get(id); if (m && (!memId || id === memId)) { pairs.push({ s, m }); uniSet.add(id); } }));
    const uni = members.filter((m) => uniSet.has(m.id));
    const escalados = new Set(pairs.map((p) => p.m.id));
    const st = (p: { s: any; m: Member }) => statusOf(p.s, p.m, c.rsvps);
    const yes = pairs.filter((p) => st(p) === 'yes');
    const no = pairs.filter((p) => st(p) === 'no');
    const pend = pairs.filter((p) => st(p) === 'pending');
    const past = pairs.filter((p) => p.s.date < today);
    const faltas = past.filter((p) => !!p.s.faltas?.[p.m.id]);
    const unavs: Unav[] = c.unavs.filter((u: Unav) => u.date >= from && u.date <= to && (!memId || u.memberId === memId) && (!netId || uniSet.has(u.memberId)));
    const clashes = allClashes(c.schedules, c.unavs, members, from).filter((k: any) => k.date <= to && (!memId || k.memberId === memId) && (!netId || uniSet.has(k.memberId)));
    const count = new Map<string, number>();
    pairs.forEach((p) => count.set(p.m.id, (count.get(p.m.id) || 0) + 1));
    const fnTotal = uni.reduce((a, m) => a + funcs(m).length, 0);
    const pc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
    return { scheds, pairs, uni, escalados, yes, no, pend, past, faltas, unavs, clashes, count, fnTotal, pc };
  }, [c.members, c.schedules, c.unavs, c.rsvps, c.networks, c.rules, netId, memId, from, to]);

  const close = () => setOpen('');
  const go = (route: string, nid = '') => { close(); c.setNetFilter(nid); c.go(route); };
  const toggleFalta = (s: any, m: Member) => updateDoc(doc(db, 'ministries', c.ministry.id, 'schedules', s.id), { [`faltas.${m.id}`]: !s.faltas?.[m.id] }).catch(() => toast('Não foi possível marcar.'));
  const clearAll = () => { setPreset('mes'); setNetId(''); setMemId(''); setFq(''); };

  const cards: any[] = [
    { k: 'escalas', value: String(d.scheds.length), label: 'Escalas', icon: 'calendar-outline', hero: true },
    { k: 'choques', value: String(d.clashes.length), label: 'Choques de escala', icon: 'warning', warn: d.clashes.length > 0 },
    { k: 'membros', value: `${d.escalados.size}/${d.uni.length}`, label: 'Membros escalados', icon: 'people-outline', pct: d.pc(d.escalados.size, d.uni.length) },
    { k: 'escalacoes', value: String(d.pairs.length), label: 'Total de escalações', icon: 'person-add-outline' },
    { k: 'confirm', value: String(d.yes.length), label: 'Confirmações de presença', icon: 'thumbs-up-outline', pct: d.pc(d.yes.length, d.pairs.length) },
    { k: 'faltas', value: String(d.faltas.length), label: 'Faltas', icon: 'person-remove-outline', pct: d.pc(d.faltas.length, d.past.length) },
    { k: 'indisp', value: String(d.unavs.length), label: 'Indisponibilidades', icon: 'ban-outline' },
    { k: 'funcoes', value: String(d.fnTotal), label: 'Funções associadas', icon: 'ribbon-outline' },
  ];

  const pill = { backgroundColor: t.ac, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9, marginRight: 8, marginBottom: 8 } as const;
  const pillText = { color: t.acx, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' } as const;

  const rows = (list: { s: any; m: Member }[], limit = 30) => (
    <View>
      {list.slice(0, limit).map((p, i) => <Row key={p.s.id + p.m.id + i} left={<Avatar name={p.m.name} size={32} />} title={p.m.name} sub={`${p.s.title} · ${fmtDate(p.s.date)} ${p.s.start}`} onPress={() => c.openProfile(p.m.id)} />)}
      {list.length > limit && <Text style={{ color: t.mut, fontSize: 12 }}>Mostrando {limit} de {list.length}. Restrinja o período ou a área para ver o resto.</Text>}
    </View>
  );

  const detail = () => {
    if (open === 'escalas') return d.scheds.length === 0 ? <Empty icon="calendar-clear-outline" text="Nenhuma escala neste período." /> : (
      <View>
        {d.scheds.map((s: any) => (
          <Row key={s.id} danger={d.clashes.some((k: any) => k.a.scheduleId === s.id || k.b.scheduleId === s.id)}
            left={<View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: netColor(s.networkName), alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{new Date(s.date + 'T12:00:00').getDate()}</Text></View>}
            title={s.title} sub={`${fmtDate(s.date)} · ${s.start}–${s.end}${s.networkName ? ' · ' + s.networkName : ''} · ${(s.memberIds || []).length} pessoa(s)`} onPress={() => go('escalas', s.networkId || '')} />
        ))}
        <Btn icon="calendar-outline" title="Abrir tela de Escalas" onPress={() => go('escalas', netId)} />
      </View>
    );

    if (open === 'choques') return d.clashes.length === 0 ? <Empty icon="checkmark-circle-outline" text="Nenhum choque neste período. Tudo certo!" /> : (
      <View>
        {d.clashes.map((k: any) => <Row key={k.key} danger left={<Icon name="warning" size={22} color={ALERT_RED} />} title={`${k.name} · ${fmtDate(k.date)}`} sub={`${k.a.label} (${k.a.start}–${k.a.end})\n${k.b.label} (${k.b.start}–${k.b.end})`} onPress={() => go('escalas', '')} />)}
        <Btn icon="calendar-number-outline" title="Abrir calendário" onPress={() => go('calendario')} />
      </View>
    );

    if (open === 'membros') {
      const yes = d.uni.filter((m) => d.escalados.has(m.id)).sort((a, b) => (d.count.get(b.id) || 0) - (d.count.get(a.id) || 0));
      const nots = d.uni.filter((m) => !d.escalados.has(m.id)).sort((a, b) => a.name.localeCompare(b.name));
      return (
        <View>
          <H text="Escalados" n={yes.length} />
          {yes.length === 0 && <Text style={{ color: t.mut }}>Ninguém escalado no período.</Text>}
          {yes.map((m) => <Row key={m.id} left={<Avatar name={m.name} size={32} />} title={m.name} sub={`${d.count.get(m.id)} escala(s)`} onPress={() => c.openProfile(m.id)} />)}
          <H text="Ainda não escalados" n={nots.length} />
          {nots.length === 0 && <Text style={{ color: t.mut }}>Todos foram escalados. 🙌</Text>}
          {nots.slice(0, 40).map((m) => <Row key={m.id} left={<Avatar name={m.name} size={32} />} title={m.name} sub={funcs(m).join(' · ') || 'Sem função'} onPress={() => c.openProfile(m.id)} />)}
        </View>
      );
    }

    if (open === 'escalacoes') {
      const rank = d.uni.filter((m) => d.count.has(m.id)).sort((a, b) => (d.count.get(b.id) || 0) - (d.count.get(a.id) || 0));
      const max = Math.max(1, ...rank.map((m) => d.count.get(m.id) || 0));
      return rank.length === 0 ? <Empty icon="bar-chart-outline" text="Nenhuma escalação neste período." /> : (
        <View>
          {rank.map((m) => (
            <View key={m.id} style={{ marginBottom: 6 }}>
              <Row left={<Avatar name={m.name} size={32} />} title={m.name} right={<Text style={{ color: t.ac, fontWeight: '800', marginRight: 6 }}>{d.count.get(m.id)}×</Text>} onPress={() => c.openProfile(m.id)} />
              <View style={{ height: 6, borderRadius: 3, backgroundColor: t.ac, width: `${Math.max(3, ((d.count.get(m.id) || 0) / max) * 100)}%` as any, marginTop: -2 }} />
            </View>
          ))}
        </View>
      );
    }

    if (open === 'confirm') return (
      <View>
        <H text="Confirmaram" n={d.yes.length} />
        {d.yes.length === 0 ? <Text style={{ color: t.mut }}>Ninguém confirmou ainda.</Text> : rows(d.yes)}
        <H text="Sem resposta" n={d.pend.length} />
        {d.pend.length === 0 ? <Text style={{ color: t.mut }}>Ninguém pendente.</Text> : rows(d.pend)}
        <H text="Não podem" n={d.no.length} />
        {d.no.length === 0 ? <Text style={{ color: t.mut }}>Ninguém recusou.</Text> : rows(d.no)}
      </View>
    );

    if (open === 'faltas') {
      const pastS = d.scheds.filter((s: any) => s.date < today).sort((a: any, b: any) => (b.date + b.start).localeCompare(a.date + a.start)).slice(0, 30);
      return (
        <View>
          <Text style={{ color: t.mut, fontSize: 13, marginBottom: 8 }}>{c.isAdmin || c.networks.some((n: Network) => (n.leaderUids || []).includes(c.user.uid)) ? 'Toque no nome de quem não compareceu para marcar a falta. Toque de novo para desmarcar.' : 'As faltas são marcadas pelos líderes depois de cada escala.'}</Text>
          {pastS.length === 0 && <Empty icon="calendar-clear-outline" text="Nenhuma escala já realizada neste período." />}
          {pastS.map((s: any) => {
            const manage = c.canManage(s.networkId);
            const people = (s.memberIds || []).map((id: string) => c.members.find((m: Member) => m.id === id)).filter((m: Member | undefined) => !!m && (!memId || m.id === memId)) as Member[];
            return (
              <View key={s.id} style={{ backgroundColor: t.chip, borderRadius: 14, padding: 10, marginBottom: 8 }}>
                <Text style={{ color: t.ink, fontWeight: '800' }}>{s.title}</Text>
                <Text style={{ color: t.mut, fontSize: 12, marginBottom: 6 }}>{fmtDate(s.date)} · {s.start}{s.networkName ? ' · ' + s.networkName : ''}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {people.map((m) => {
                    const f = !!s.faltas?.[m.id];
                    if (!manage && !f) return null;
                    return (
                      <Pressable key={m.id} disabled={!manage} onPress={() => toggleFalta(s, m)} accessibilityRole="button" accessibilityLabel={`${m.name}${f ? ', faltou' : ''}`}
                        style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: f ? ALERT_RED : t.card, borderWidth: 1, borderColor: f ? ALERT_RED : t.line, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7, marginRight: 6, marginBottom: 6 }}>
                        {f && <Icon name="close-circle" size={14} color="#fff" style={{ marginRight: 5 }} />}
                        <Text style={{ color: f ? '#fff' : t.ink, fontWeight: '600', fontSize: 13 }}>{m.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>
      );
    }

    if (open === 'indisp') return d.unavs.length === 0 ? (
      <View><Empty icon="checkmark-circle-outline" text="Nenhuma indisponibilidade neste período." /><Btn icon="ban-outline" title="Informar indisponibilidade" onPress={() => go('indisp')} /></View>
    ) : (
      <View>
        {[...d.unavs].sort((a, b) => a.date.localeCompare(b.date)).map((u) => {
          const m = c.members.find((x: Member) => x.id === u.memberId);
          return <Row key={u.id} left={<Avatar name={m?.name || '?'} size={32} />} title={m?.name || 'Pessoa'} sub={`${fmtDate(u.date, true)}${u.start ? ' · ' + u.start + '–' + u.end : ''}${u.reason ? ' — ' + u.reason : ''}`} onPress={() => go('indisp')} />;
        })}
        <Btn icon="ban-outline" title="Gerenciar indisponibilidades" onPress={() => go('indisp')} />
      </View>
    );

    if (open === 'funcoes') {
      const mp = new Map<string, Member[]>();
      d.uni.forEach((m) => funcs(m).forEach((f) => mp.set(f, [...(mp.get(f) || []), m])));
      const list = Array.from(mp.entries()).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
      const none = d.uni.filter((m) => funcs(m).length === 0);
      return (
        <View>
          {none.length > 0 && <Row danger left={<Icon name="alert-circle-outline" size={22} color={ALERT_RED} />} title={`${none.length} pessoa(s) sem função`} sub={none.slice(0, 8).map((m) => m.name).join(', ') + (none.length > 8 ? '...' : '')} onPress={c.isAdmin ? () => go('admin') : undefined} />}
          {list.length === 0 && <Empty icon="ribbon-outline" text="Nenhuma função cadastrada. Defina as funções de cada pessoa em Administração." />}
          {list.map(([f, ms]) => <Row key={f} left={<Icon name="ribbon-outline" size={20} color={t.ac} />} title={f} sub={ms.slice(0, 6).map((m) => m.name).join(', ') + (ms.length > 6 ? ` +${ms.length - 6}` : '')} right={<Text style={{ color: t.ac, fontWeight: '800', marginRight: 6 }}>{ms.length}</Text>} />)}
          {c.isAdmin && <Btn icon="person-add-outline" title="Gerenciar pessoas e funções" onPress={() => go('admin')} />}
        </View>
      );
    }
    return null;
  };

  if (!c.members.length) return <Empty icon="grid-outline" text="Cadastre as pessoas da igreja para ver a visão geral." />;

  return (
    <View>
      <Text style={{ color: t.mut, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' }}>{c.ministry.name}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 6 }}>
        <Text style={{ color: t.ink, fontSize: 18, fontWeight: '800', flex: 1 }}>Filtros</Text>
        <Pressable onPress={() => setFOpen(true)} accessibilityRole="button" accessibilityLabel="Abrir filtros" style={{ padding: 6 }}><Icon name="filter-outline" size={24} color={t.ac} /></Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Pressable onPress={() => setFOpen(true)} style={pill}><Text style={pillText}>{br(from)} a {br(to)}</Text></Pressable>
        {!!net && <Pressable onPress={() => setFOpen(true)} style={pill}><Text style={pillText}>{net.name}</Text></Pressable>}
        <Pressable onPress={() => setFOpen(true)} style={pill}><Text style={pillText}>{mem ? mem.name : 'Todos os membros'}</Text></Pressable>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, marginTop: 6 }}>
        {cards.map((x) => (
          <View key={x.k} style={{ width: `${100 / cols}%` as any, padding: 6 }}>
            <StatCard value={x.value} label={x.label} icon={x.icon} pct={x.pct} hero={x.hero} warn={x.warn} onPress={() => setOpen(x.k)} />
          </View>
        ))}
      </View>

      <Sheet visible={!!open} title={TITLES[open] || ''} onClose={close}>
        <Text style={{ color: t.mut, fontSize: 12, marginBottom: 6 }}>{br(from)} a {br(to)}{net ? ' · ' + net.name : ''}{mem ? ' · ' + mem.name : ''}</Text>
        {detail()}
      </Sheet>

      <Sheet visible={fOpen} title="Filtros" onClose={() => setFOpen(false)}>
        <H text="Período" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{PRESETS.map(([k, l]) => <Chip key={k} text={l} on={preset === k} onPress={() => setPreset(k)} />)}</View>
        {preset === 'custom' && <View><DateField label="De" value={cs} onChange={setCs} /><DateField label="Até" value={ce} onChange={setCe} /></View>}
        {c.networks.length > 0 && (
          <View>
            <H text="Área" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              <Chip text="Todas as áreas" on={!netId} onPress={() => setNetId('')} />
              {c.networks.map((n: Network) => <Chip key={n.id} text={n.name} on={netId === n.id} onPress={() => setNetId(n.id)} />)}
            </View>
          </View>
        )}
        <H text="Membro" />
        <TextField value={fq} onChangeText={setFq} placeholder="Buscar pessoa" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Chip text="Todos os membros" on={!memId} onPress={() => setMemId('')} />
          {c.members.filter((m: Member) => norm(m.name).includes(norm(fq))).slice(0, 30).map((m: Member) => <Chip key={m.id} text={m.name} on={memId === m.id} onPress={() => setMemId(m.id)} />)}
        </View>
        <View style={{ flexDirection: 'row', marginTop: 12 }}><Btn title="Concluir" onPress={() => setFOpen(false)} /><Btn kind="ghost" title="Limpar filtros" onPress={clearAll} /></View>
      </Sheet>
    </View>
  );
}