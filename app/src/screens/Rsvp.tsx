import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Btn, Card, Icon, TextField, useT } from '../ui';
import { fmtDate } from '../data';

export default function Rsvp({ mid, token }: { mid: string; token: string }) {
  const t = useT();
  const [r, setR] = useState<any>(null);
  const [state, setState] = useState<'load' | 'ok' | 'bad'>('load');
  const [no, setNo] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ref = doc(db, 'ministries', mid, 'rsvp', token);

  useEffect(() => {
    getDoc(ref).then((s) => { if (s.exists()) { setR(s.data()); setState('ok'); } else setState('bad'); }).catch(() => setState('bad'));
  }, []);

  const send = async (status: 'yes' | 'no') => {
    setBusy(true); setErr('');
    try {
      const why = status === 'no' ? reason.trim().slice(0, 200) : '';
      await updateDoc(ref, { status, reason: why, respondedAt: serverTimestamp() });
      setR({ ...r, status, reason: why }); setNo(false);
    } catch { setErr('Não foi possível enviar sua resposta. Tente de novo.'); }
    finally { setBusy(false); }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }}>
      <View style={{ width: '100%', maxWidth: 460, alignSelf: 'center' }}>
        <Text style={{ color: t.ac, fontSize: 24, fontWeight: '800', textAlign: 'center', marginBottom: 14 }}>Cresgate</Text>
        {state === 'load' && <ActivityIndicator color={t.ac} />}
        {state === 'bad' && <Card><View style={{ alignItems: 'center' }}><Icon name="link-outline" size={36} color={t.mut} /><Text style={{ color: t.ink, fontWeight: '700', marginTop: 8 }}>Link inválido ou expirado</Text><Text style={{ color: t.mut, textAlign: 'center', marginTop: 4 }}>Peça um novo link ao líder da sua rede.</Text></View></Card>}
        {state === 'ok' && r && (
          <Card>
            <Text style={{ color: t.mut }}>Olá, {(r.memberName || '').split(' ')[0]}! 🙏</Text>
            <Text style={{ color: t.ink, fontSize: 22, fontWeight: '800', marginTop: 4 }}>{r.title}</Text>
            {!!r.networkName && <Text style={{ color: t.ac, fontWeight: '700' }}>{r.networkName}</Text>}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}><Icon name="calendar-outline" size={18} color={t.mut} /><Text style={{ color: t.ink, marginLeft: 8, textTransform: 'capitalize' }}>{fmtDate(r.date, true)}</Text></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}><Icon name="time-outline" size={18} color={t.mut} /><Text style={{ color: t.ink, marginLeft: 8 }}>{r.start}–{r.end}</Text></View>
            <Text style={{ color: t.mut, marginTop: 4, fontSize: 13 }}>{r.ministryName}</Text>

            {r.status === 'yes' && <Text style={{ color: t.ok, fontWeight: '800', marginTop: 16 }}>✓ Presença confirmada. Obrigado!</Text>}
            {r.status === 'no' && <Text style={{ color: t.err, fontWeight: '800', marginTop: 16 }}>Você respondeu que não pode. O líder foi avisado.</Text>}

            {!no ? (
              <View style={{ marginTop: 14 }}>
                <Btn icon="checkmark-circle" title={r.status === 'yes' ? 'Confirmado' : 'Confirmo minha presença'} disabled={busy || r.status === 'yes'} onPress={() => send('yes')} />
                <Btn kind="danger" icon="close-circle-outline" title={r.status === 'no' ? 'Já respondi que não posso' : 'Não posso'} disabled={busy || r.status === 'no'} onPress={() => setNo(true)} />
              </View>
            ) : (
              <View style={{ marginTop: 14 }}>
                <TextField label="Motivo (opcional)" value={reason} onChangeText={setReason} placeholder="Ex.: viagem, trabalho" autoCapitalize="sentences" />
                <View style={{ flexDirection: 'row' }}><Btn kind="danger" title={busy ? 'Enviando...' : 'Enviar'} onPress={() => send('no')} disabled={busy} /><Btn kind="ghost" title="Voltar" onPress={() => setNo(false)} /></View>
              </View>
            )}
            {!!err && <Text style={{ color: t.err, marginTop: 8 }}>{err}</Text>}
          </Card>
        )}
      </View>
    </ScrollView>
  );
}