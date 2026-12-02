import React, { createContext, useContext } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Theme, light } from './theme';

export const ThemeCtx = createContext<Theme>(light);
export const useT = () => useContext(ThemeCtx);

export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  let h = 0;
  for (const ch of name || '?') h = (h * 31 + ch.charCodeAt(0)) % 360;
  const ini = (name || '?').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `hsl(${h}, 70%, 82%)`, alignItems: 'center', justifyContent: 'center', marginRight: 4 }}>
      <Text style={{ color: '#1B2340', fontWeight: '700', fontSize: size * 0.38 }}>{ini}</Text>
    </View>
  );
}

export function Card({ children, style }: any) {
  const t = useT();
  return <View style={[{ backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }, style]}>{children}</View>;
}

export function Section({ title, count, link, onLink, children }: any) {
  const t = useT();
  return (
    <View style={{ marginTop: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: 8 }}>
        <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>{title}{count !== undefined ? `  ${count}` : ''}</Text>
        {!!link && <Pressable onPress={onLink} style={{ marginLeft: 12 }}><Text style={{ color: t.ac, fontWeight: '700', fontSize: 13 }}>{link}</Text></Pressable>}
      </View>
      {children}
    </View>
  );
}

export function Btn({ title, onPress, kind = 'solid', disabled, small }: any) {
  const t = useT();
  const solid = kind === 'solid';
  return (
    <Pressable onPress={onPress} disabled={disabled} style={{ backgroundColor: solid ? t.ac : 'transparent', borderColor: solid ? t.ac : t.line, borderWidth: 1, borderRadius: 20, paddingHorizontal: small ? 12 : 18, paddingVertical: small ? 6 : 10, opacity: disabled ? 0.6 : 1, alignSelf: 'flex-start', marginRight: 8, marginTop: 4 }}>
      <Text style={{ color: solid ? t.acx : kind === 'danger' ? t.err : t.ac, fontWeight: '700', fontSize: small ? 13 : 15 }}>{title}</Text>
    </Pressable>
  );
}

export function Empty({ text }: { text: string }) {
  const t = useT();
  return <View style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: t.line, borderRadius: 16, padding: 28, alignItems: 'center' }}><Text style={{ color: t.mut, textAlign: 'center' }}>{text}</Text></View>;
}

export function TextField({ label, ...p }: any) {
  const t = useT();
  return (
    <View style={{ marginBottom: 12 }}>
      {!!label && <Text style={{ color: t.mut, fontWeight: '600', marginBottom: 4, fontSize: 13 }}>{label}</Text>}
      <TextInput placeholderTextColor={t.mut} autoCapitalize="none" {...p}
        style={[{ borderWidth: 1, borderColor: t.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: t.ink, backgroundColor: t.bg, fontSize: 15 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]} />
    </View>
  );
}

export function DateField({ label, value, onChange, kind = 'date' }: any) {
  const t = useT();
  if (Platform.OS !== 'web') return <TextField label={label} value={value} onChangeText={onChange} placeholder={kind === 'date' ? 'AAAA-MM-DD' : 'HH:MM'} />;
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ color: t.mut, fontWeight: '600', marginBottom: 4, fontSize: 13 }}>{label}</Text>
      {React.createElement('input', {
        type: kind, value, onChange: (e: any) => onChange(e.target.value),
        style: { padding: 10, borderRadius: 12, border: `1px solid ${t.line}`, background: t.bg, color: t.ink, fontSize: 15, width: '100%', boxSizing: 'border-box', colorScheme: t.bg === '#111528' ? 'dark' : 'light' },
      })}
    </View>
  );
}

export function Sheet({ visible, title, onClose, children }: any) {
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(10,14,40,.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
        <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 520, maxHeight: '90%', backgroundColor: t.card, borderRadius: 18, padding: 18 }}>
          <Text style={{ color: t.ink, fontSize: 20, fontWeight: '700', marginBottom: 12 }}>{title}</Text>
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}