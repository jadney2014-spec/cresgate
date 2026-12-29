import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { addDoc, collection, limit, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Avatar, Empty, Icon, useT } from '../ui';
import { useList } from '../data';
import { toast } from '../extra';

const dayKey = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dayLabel = (d: Date) => {
  const k = dayKey(d); const now = new Date();
  if (k === dayKey(now)) return 'Hoje';
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (k === dayKey(y)) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
};

export function MensagensV2(c: any) {
  const t = useT();
  const { height } = useWindowDimensions();
  const id = c.ministry.id;
  const raw = useList<any>(() => query(collection(db, 'ministries', id, 'messages'), orderBy('createdAt', 'desc'), limit(100)), [id]);
  const list = [...raw].reverse();
  const ref = useRef<any>(null);
  const [txt, setTxt] = useState('');
  const h = Math.max(320, height - 300);

  useEffect(() => { const tm = setTimeout(() => { try { ref.current && ref.current.scrollToEnd({ animated: false }); } catch {} }, 60); return () => clearTimeout(tm); }, [list.length]);

  const send = () => {
    const v = txt.trim();
    if (!v) return;
    setTxt('');
    addDoc(collection(db, 'ministries', id, 'messages'), { uid: c.user.uid, name: String((c.me && c.me.name) || c.user.displayName || c.user.email || '').slice(0, 120), text: v.slice(0, 500), createdAt: serverTimestamp() })
      .catch(() => { setTxt(v); toast('Não foi possível enviar a mensagem.'); });
  };

  let last = '';
  return (
    <View>
      <View style={{ height: h, backgroundColor: t.card, borderRadius: 26, borderWidth: 1, borderColor: t.line, overflow: 'hidden' }}>
        {list.length === 0 ? (
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <Empty title="Nenhuma mensagem encontrada" icon="chatbubbles-outline" text="Comece a conversa com a equipe do ministério." />
          </ScrollView>
        ) : (
          <ScrollView ref={ref} contentContainerStyle={{ padding: 14 }}>
            {list.map((m) => {
              const d: Date = m.createdAt && m.createdAt.toDate ? m.createdAt.toDate() : new Date();
              const k = dayKey(d);
              const head = k !== last ? (last = k, (
                <View key={'d' + k + m.id} style={{ alignItems: 'center', marginVertical: 10 }}>
                  <View style={{ backgroundColor: t.chip, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 }}><Text style={{ color: t.mut, fontSize: 12, fontWeight: '700', textTransform: 'capitalize' }}>{dayLabel(d)}</Text></View>
                </View>
              )) : null;
              const mine = m.uid === c.user.uid;
              return (
                <View key={m.id}>
                  {head}
                  <View style={{ flexDirection: 'row', justifyContent: mine ? 'flex-end' : 'flex-start', alignItems: 'flex-end', marginBottom: 8 }}>
                    {!mine && <Avatar name={m.name || '?'} size={30} />}
                    <View style={{ maxWidth: '78%', backgroundColor: mine ? t.ac : t.chip, borderRadius: 20, borderBottomRightRadius: mine ? 6 : 20, borderBottomLeftRadius: mine ? 20 : 6, paddingHorizontal: 14, paddingVertical: 10 }}>
                      {!mine && <Text style={{ color: t.ac, fontSize: 12, fontWeight: '800' }}>{m.name}</Text>}
                      <Text selectable style={{ color: mine ? t.acx : t.ink, fontSize: 15 }}>{m.text}</Text>
                      <Text style={{ color: mine ? t.acx : t.mut, opacity: 0.8, fontSize: 11, alignSelf: 'flex-end', marginTop: 2 }}>{d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
        <TextInput value={txt} onChangeText={setTxt} onSubmitEditing={send} placeholder="Digite aqui..." placeholderTextColor={t.mut} maxLength={500} returnKeyType="send" accessibilityLabel="Mensagem"
          style={[{ flex: 1, minHeight: 54, borderRadius: 27, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, paddingHorizontal: 20, color: t.ink, fontSize: 16 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]} />
        <Pressable onPress={send} disabled={!txt.trim()} accessibilityRole="button" accessibilityLabel="Enviar mensagem"
          style={{ marginLeft: 10, minHeight: 54, paddingHorizontal: 20, borderRadius: 27, backgroundColor: t.ac, flexDirection: 'row', alignItems: 'center', opacity: txt.trim() ? 1 : 0.5 }}>
          <Icon name="send" size={20} color={t.acx} /><Text style={{ color: t.acx, fontWeight: '800', marginLeft: 8, fontSize: 16 }}>Enviar</Text>
        </Pressable>
      </View>
    </View>
  );
}