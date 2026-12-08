import { useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { arrayUnion, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Avatar, Btn, Chip, Empty, Icon, Sheet, TextField, useT } from '../ui';
import { Member, Network, SUGGESTED_NETWORKS, Schedule, bySched, createSuggestedNetworks, fmtDate, funcs, muid, saveNetwork, todayStr } from '../data';
import { confirmar, netColor, netIcon, toast } from '../extra';
import { RedeSheet } from './Hub';

const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function Sum({ icon, value, label, warn, onPress }: any) {
  const t = useT();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flexGrow: 1, flexBasis: 150, marginRight: 10, marginBottom: 10, backgroundColor: t.card, borderWidth: warn ? 2 : 1, borderColor: warn ? '#C62828' : t.line, borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center' }}>
      <Icon name={icon} size={22} color={warn ? '#C62828' : t.ac} style={{ marginRight: 10 }} />
      <View style={{ flex: 1 }}><Text style={{ color: t.ink, fontSize: 20, fontWeight: '800' }}>{value}</Text><Text style={{ color: t.mut, fontSize: 12 }}>{label}</Text></View>
      {!!onPress && <Icon name="chevron-forward" size={16} color={t.mut} />}
    </Pressable>
  );
}

export function RedesV3(c: any) {
  const t = useT();
  const { width } = useWindowDimensions();
  const avail = Math.min(1000, width - (width >= 1000 ? 280 : 0) - 32);
  const cols = avail >= 880 ? 3 : avail >= 560 ? 2 : 1;
  const [openId, setOpenId] = useState('');
  const [adding, setAdding] = useState(false);
  const [loose, setLoose] = useState(false);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const today = todayStr();
  const free = SUGGESTED_NETWORKS.filter((n) => !c.networks.some((x: Network) => norm(x.name).includes(norm(n)) || norm(n).includes(norm(x.name))));
  const semRede: Member[] = c.members.filter((m: Member) => !(m.networkIds || []).length);
  const net: Network | undefined = c.networks.find((n: Network) => n.id === openId);
  const upcoming = c.schedules.filter((s: Schedule) => s.date >= today && s.networkId).length;

  const create = async () => {
    if (!name.trim()) { setErr('Digite o nome da área.'); return; }
    try { await saveNetwork(c.ministry.id, { name, leaderUids: [] }); setAdding(false); setName(''); toast('Área criada.'); }
    catch (e: any) { setErr(e.code === 'permission-denied' ? 'Só administradores criam áreas.' : 'Não foi possível criar.'); }
  };
  const assign = (m: Member, n: Network) => updateDoc(doc(db, 'ministries', c.ministry.id, 'members', m.id), { networkIds: arrayUnion(n.id) }).then(() => toast(`${m.name.split(' ')[0]} entrou em ${n.name}.`)).catch(() => toast('Não foi possível alterar.'));

  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginRight: -10 }}>
        <Sum icon="git-network-outline" value={String(c.networks.length)} label="Áreas" />
        <Sum icon="people-outline" value={String(c.members.length - semRede.length)} label="Pessoas em alguma área" />
        <Sum icon="calendar-outline" value={String(upcoming)} label="Escalas próximas nas áreas" />
        <Sum icon="alert-circle-outline" value={String(semRede.length)} label="Pessoas sem área" warn={semRede.length > 0 && c.networks.length > 0} onPress={c.isAdmin && c.networks.length > 0 && semRede.length > 0 ? () => setLoose(true) : undefined} />
      </View>

      {c.isAdmin && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Btn icon="add" title="Nova área" onPress={() => { setErr(''); setAdding(true); }} />
          {free.length > 0 && <Btn kind="ghost" icon="sparkles-outline" title="Criar áreas sugeridas" onPress={() => { if (confirmar(`Criar ${free.length} áreas sugeridas?\n\n${free.join(', ')}`)) createSuggestedNetworks(c.ministry.id, free).then(() => toast('Áreas criadas.')).catch(() => toast('Não foi possível criar.')); }} />}
        </View>
      )}
      <Text style={{ color: t.mut, marginVertical: 8, fontSize: 13 }}>Toque em uma área para ver as pessoas, escolher os líderes e criar escalas dela. O app avisa quando alguém é escalado em dois lugares ao mesmo tempo.</Text>

      {c.networks.length === 0 ? <Empty icon="git-network-outline" text="Nenhuma área criada. Use “Criar áreas sugeridas” para começar." /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 }}>
          {c.networks.map((n: Network) => {
            const people: Member[] = c.members.filter((m: Member) => (m.networkIds || []).includes(n.id));
            const upc: Schedule[] = c.schedules.filter((s: Schedule) => s.networkId === n.id && s.date >= today).sort(bySched);
            const leads: Member[] = c.members.filter((m: Member) => !!muid(m) && (n.leaderUids || []).includes(muid(m)));
            return (
              <View key={n.id} style={{ width: `${100 / cols}%` as any, padding: 6 }}>
                <Pressable onPress={() => setOpenId(n.id)} accessibilityLabel={`Abrir ${n.name}`} style={{ flex: 1, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, overflow: 'hidden' }}>
                  <View style={{ height: 64, backgroundColor: netColor(n.name), paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: 'rgba(255,255,255,.22)', alignItems: 'center', justifyContent: 'center', marginRight: 10 }}><Icon name={netIcon(n.name)} size={22} color="#fff" /></View>
                    <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17, fontWeight: '800', flex: 1 }}>{n.name}</Text>
                    <Icon name="chevron-forward" size={20} color="#fff" />
                  </View>
                  <View style={{ padding: 14 }}>
                    <View style={{ flexDirection: 'row', marginBottom: 10 }}>
                      <View style={{ flex: 1 }}><Text style={{ color: t.ink, fontSize: 22, fontWeight: '800' }}>{people.length}</Text><Text style={{ color: t.mut, fontSize: 12 }}>pessoa(s)</Text></View>
                      <View style={{ flex: 1 }}><Text style={{ color: t.ink, fontSize: 22, fontWeight: '800' }}>{upc.length}</Text><Text style={{ color: t.mut, fontSize: 12 }}>escala(s) próxima(s)</Text></View>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', height: 36 }}>
                      {people.length === 0 ? <Text style={{ color: t.mut, fontSize: 12 }}>Ninguém na área ainda</Text> : (
                        <>
                          {people.slice(0, 5).map((m) => <Avatar key={m.id} name={m.name} size={30} />)}
                          {people.length > 5 && <Text style={{ color: t.mut, fontSize: 12, marginLeft: 4 }}>+{people.length - 5}</Text>}
                        </>
                      )}
                    </View>
                    <View style={{ height: 1, backgroundColor: t.line, marginVertical: 10 }} />
                    <View style={{ flexDirection: 'row', alignItems: 'center', height: 20 }}>
                      <Icon name="ribbon-outline" size={14} color={t.mut} style={{ marginRight: 6 }} />
                      <Text numberOfLines={1} style={{ color: leads.length ? t.ink : t.mut, fontSize: 12, flex: 1 }}>{leads.length ? leads.map((m) => m.name).join(', ') : 'Líder não definido'}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', height: 20, marginTop: 4 }}>
                      <Icon name="calendar-outline" size={14} color={t.mut} style={{ marginRight: 6 }} />
                      <Text numberOfLines={1} style={{ color: upc[0] ? t.ink : t.mut, fontSize: 12, flex: 1 }}>{upc[0] ? `${upc[0].title} · ${fmtDate(upc[0].date)} ${upc[0].start}` : 'Sem escalas próximas'}</Text>
                    </View>
                  </View>
                </Pressable>
              </View>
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

      <Sheet visible={loose} title={`Pessoas sem área (${semRede.length})`} onClose={() => setLoose(false)}>
        <Text style={{ color: t.mut, fontSize: 13, marginBottom: 8 }}>Toque na área para colocar a pessoa nela. Quem entrar sai desta lista.</Text>
        {semRede.length === 0 && <Empty icon="checkmark-circle-outline" text="Todas as pessoas já estão em alguma área." />}
        {semRede.slice(0, 40).map((m) => (
          <View key={m.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: t.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
              <Avatar name={m.name} size={32} />
              <View style={{ flex: 1, marginLeft: 4 }}><Text style={{ color: t.ink, fontWeight: '700' }}>{m.name}</Text><Text style={{ color: t.mut, fontSize: 12 }}>{funcs(m).join(' · ') || 'Sem função'}</Text></View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{c.networks.map((n: Network) => <Chip key={n.id} text={n.name} onPress={() => assign(m, n)} />)}</View>
          </View>
        ))}
        {semRede.length > 40 && <Text style={{ color: t.mut, fontSize: 12, marginTop: 8 }}>Mostrando 40 de {semRede.length}. Ao encaixar estes, o restante aparece.</Text>}
      </Sheet>
    </View>
  );
}