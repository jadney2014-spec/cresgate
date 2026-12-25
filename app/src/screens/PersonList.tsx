import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Avatar, Btn, Icon, Pill, TextField, useT } from '../ui';
import { Member, funcs } from '../data';

const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function PersonList({ members, selected, busy, inOther, onToggle, limit = 12 }: any) {
  const t = useT();
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const n = norm(q);
  const list: Member[] = members.filter((m: Member) => norm(m.name + ' ' + funcs(m).join(' ')).includes(n));
  const shown = all || n ? list : list.slice(0, limit);
  return (
    <View style={{ width: '100%' }}>
      <TextField value={q} onChangeText={setQ} placeholder="Buscar pessoa ou função" />
      {members.length === 0 && <Text style={{ color: t.mut }}>Cadastre pessoas em Administração.</Text>}
      {shown.map((m: Member) => {
        const on = selected.includes(m.id);
        const bz = busy && busy.has(m.id);
        return (
          <Pressable key={m.id} onPress={() => onToggle(m)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 14, backgroundColor: on ? t.chip : 'transparent', marginBottom: 2 }}>
            <Avatar name={m.name} size={36} />
            <View style={{ flex: 1, marginLeft: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                <Text style={{ color: t.ink, fontWeight: '700' }}>{m.name}</Text>
                {bz && <Pill text="Ocupado" color="#fff" bg="#C62828" />}
                {inOther && inOther(m.id) && <Pill text="↻ outro momento" />}
              </View>
              <Text style={{ color: t.mut, fontSize: 12 }}>{funcs(m).join(' · ') || 'Sem função'}</Text>
            </View>
            <Icon name={on ? 'checkbox' : 'square-outline'} size={26} color={on ? t.ac : t.mut} />
          </Pressable>
        );
      })}
      {list.length === 0 && !!n && <Text style={{ color: t.mut }}>Ninguém encontrado.</Text>}
      {!all && !n && list.length > limit && <Btn small kind="ghost" title={'Mostrar todos (' + list.length + ')'} onPress={() => setAll(true)} />}
    </View>
  );
}