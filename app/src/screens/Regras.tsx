import { useState } from 'react';
import { Text, View } from 'react-native';
import { arrayRemove, arrayUnion, doc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Btn, Card, Chip, Empty, Icon, TextField, useT } from '../ui';
import { Member, Network } from '../data';
import { confirmar, netColor, toast } from '../extra';

const nrm = (s?: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const TYPES: [string, string, string][] = [
  ['exclusive', 'Exclusiva', 'Ocupa a pessoa durante todo o culto (ex.: Áudio, Recepção). Não pode estar em mais nada no mesmo horário.'],
  ['band', 'Banda / palco', 'Ensaio e apresentação (ex.: Louvor, Dança). Soma com funções pontuais; avisa se somar com outra de palco.'],
  ['pontual', 'Pontual', 'Só um momento do culto (ex.: oferta). Pode acumular com outras.'],
  ['flex', 'Flexível', 'Trabalho administrativo (ex.: Secretaria). Nunca gera choque.'],
];
const PREP = [0, 15, 30, 60, 90];
const LIMITS = [0, 4, 5, 6, 8];
const DEFAULTS: [string, string, number][] = [['audio', 'exclusive', 60], ['recep', 'exclusive', 60], ['midia', 'exclusive', 30], ['hospital', 'exclusive', 0], ['resgate', 'exclusive', 0], ['louvor', 'band', 90], ['danca', 'band', 30], ['teatro', 'band', 30], ['tesour', 'pontual', 0], ['secret', 'flex', 0]];

export function Regras({ c }: any) {
  const t = useT();
  const mid = c.ministry.id;
  const rules: any = c.rules || {};
  const exc: { memberId: string; a: string; b: string }[] = rules.exceptions || [];
  const [who, setWho] = useState('');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [q, setQ] = useState('');
  const nets: Network[] = c.networks;
  const name = (id: string) => nets.find((n) => n.id === id)?.name || '?';
  const person = (id: string) => c.members.find((m: Member) => m.id === id)?.name || '?';
  const setNet = (n: Network, patch: any) => updateDoc(doc(db, 'ministries', mid, 'networks', n.id), patch).catch(() => toast('Não foi possível salvar.'));
  const setLimit = (v: number) => setDoc(doc(db, 'ministries', mid, 'settings', 'rules'), { maxMonth: v }, { merge: true }).then(() => toast('Limite salvo.')).catch(() => toast('Não foi possível salvar.'));

  const applyDefaults = async () => {
    if (!confirmar('Aplicar os padrões sugeridos às áreas que combinam com o documento (Áudio, Recepção, Mídia, Hospitalidade, Missão Resgate, Louvor, Dança, Teatro, Tesouraria e Secretaria)? Você pode ajustar depois.')) return;
    let n = 0;
    for (const net of nets) {
      const d = DEFAULTS.find(([k]) => nrm(net.name).includes(k));
      if (d) { await updateDoc(doc(db, 'ministries', mid, 'networks', net.id), { occ: d[1], prep: d[2] }).catch(() => {}); n++; }
    }
    toast(`${n} área(s) configurada(s).`);
  };
  const addExc = async () => {
    if (!who || !a || !b || a === b) { toast('Escolha a pessoa e duas áreas diferentes.'); return; }
    await setDoc(doc(db, 'ministries', mid, 'settings', 'rules'), { exceptions: arrayUnion({ memberId: who, a, b }) }, { merge: true }).then(() => { toast('Exceção adicionada.'); setA(''); setB(''); }).catch(() => toast('Não foi possível salvar.'));
  };
  const people = c.members.filter((m: Member) => nrm(m.name).includes(nrm(q))).slice(0, 24);

  if (!nets.length) return <Empty icon="options-outline" text="Crie as áreas primeiro (menu Áreas) para definir as regras." />;
  return (
    <View>
      <Card>
        <Text style={{ color: t.ink, fontSize: 18, fontWeight: '800' }}>Como as regras funcionam</Text>
        <Text style={{ color: t.mut, fontSize: 13, marginTop: 4 }}>Cada área tem um tipo. Duas escalas no mesmo horário só geram choque (vermelho) quando uma delas é exclusiva. Banda com banda gera aviso (amarelo). Áreas sem tipo contam como exclusivas, como era antes.</Text>
        <Btn icon="sparkles-outline" title="Aplicar padrões do documento" onPress={applyDefaults} />
      </Card>

      {nets.map((n) => (
        <Card key={n.id} style={{ padding: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: netColor(n.name), marginRight: 8 }} />
            <Text style={{ color: t.ink, fontWeight: '800' }}>{n.name}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {TYPES.map(([k, l]) => <Chip key={k} text={l} on={(n.occ || 'exclusive') === k} onPress={() => setNet(n, { occ: k })} />)}
          </View>
          <Text style={{ color: t.mut, fontSize: 12, marginBottom: 6 }}>{TYPES.find(([k]) => k === (n.occ || 'exclusive'))?.[2]}</Text>
          <Text style={{ color: t.mut, fontSize: 12, fontWeight: '700' }}>Chega com antecedência (minutos)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {PREP.map((p) => <Chip key={p} text={p === 0 ? 'Não' : `${p} min`} on={(n.prep || 0) === p} onPress={() => setNet(n, { prep: p })} />)}
          </View>
        </Card>
      ))}

      <Card>
        <Text style={{ color: t.ink, fontSize: 16, fontWeight: '800' }}>Limite de escalas por mês</Text>
        <Text style={{ color: t.mut, fontSize: 12, marginBottom: 6 }}>Avisa (sem bloquear) quando alguém passa do limite no mês. Ajuda a distribuir melhor, principalmente com as lideranças que acumulam áreas.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {LIMITS.map((l) => <Chip key={l} text={l === 0 ? 'Sem limite' : `${l} por mês`} on={(rules.maxMonth || 0) === l} onPress={() => setLimit(l)} />)}
        </View>
      </Card>

      <Card>
        <Text style={{ color: t.ink, fontSize: 16, fontWeight: '800' }}>Exceções por pessoa</Text>
        <Text style={{ color: t.mut, fontSize: 12, marginBottom: 8 }}>Libera o acúmulo de duas áreas para uma pessoa específica, por exemplo quem consegue cobrir as duas ao mesmo tempo.</Text>
        {exc.length === 0 && <Text style={{ color: t.mut, marginBottom: 8 }}>Nenhuma exceção.</Text>}
        {exc.map((e, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
            <Icon name="swap-horizontal-outline" size={18} color={t.ac} style={{ marginRight: 8 }} />
            <Text style={{ color: t.ink, flex: 1 }}>{person(e.memberId)}: {name(e.a)} + {name(e.b)}</Text>
            <Btn small kind="danger" title="Remover" onPress={() => setDoc(doc(db, 'ministries', mid, 'settings', 'rules'), { exceptions: arrayRemove(e) }, { merge: true }).catch(() => toast('Não foi possível remover.'))} />
          </View>
        ))}
        <Text style={{ color: t.mut, fontWeight: '700', fontSize: 12, marginTop: 8 }}>Nova exceção</Text>
        <TextField value={q} onChangeText={setQ} placeholder="Buscar pessoa" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{people.map((m: Member) => <Chip key={m.id} text={m.name} on={who === m.id} onPress={() => setWho(m.id)} />)}</View>
        <Text style={{ color: t.mut, fontSize: 12, marginTop: 6 }}>Área A</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{nets.map((n) => <Chip key={n.id} text={n.name} on={a === n.id} onPress={() => setA(n.id)} />)}</View>
        <Text style={{ color: t.mut, fontSize: 12, marginTop: 6 }}>Área B</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{nets.map((n) => <Chip key={n.id} text={n.name} on={b === n.id} onPress={() => setB(n.id)} />)}</View>
        <Btn icon="add" title="Adicionar exceção" onPress={addExc} />
      </Card>
    </View>
  );
}