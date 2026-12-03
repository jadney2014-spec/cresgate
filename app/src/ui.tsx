import React, { createContext, useContext } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Theme, light } from './theme';

export const ThemeCtx = createContext<Theme>(light);
export const useT = () => useContext(ThemeCtx);

export function Icon({ name, size = 20, color, style }: any) {
  const t = useT();
  return <Ionicons name={name} size={size} color={color || t.ink} style={style} />;
}

export function Avatar({ name, size = 36, check }: { name: string; size?: number; check?: boolean }) {
  const t = useT();
  let h = 0;
  for (const ch of name || '?') h = (h * 31 + ch.charCodeAt(0)) % 360;
  const ini = (name || '?').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <View style={{ width: size, height: size, marginRight: 6 }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `hsl(${h}, 70%, 82%)`, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#1B2340', fontWeight: '700', fontSize: size * 0.38 }}>{ini}</Text>
      </View>
      {check && (
        <View style={{ position: 'absolute', right: -3, bottom: -3, backgroundColor: t.card, borderRadius: 9 }}>
          <Ionicons name="checkmark-circle" size={size * 0.45} color={t.ok} />
        </View>
      )}
    </View>
  );
}

export function Card({ children, style }: any) {
  const t = useT();
  return <View style={[{ backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 12 }, style]}>{children}</View>;
}

export function Section({ title, count, link, onLink, icon, children }: any) {
  const t = useT();
  return (
    <View style={{ marginTop: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
        {!!icon && <Icon name={icon} size={20} color={t.ac} style={{ marginRight: 8 }} />}
        <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>{title}</Text>
        {count !== undefined && <View style={{ backgroundColor: t.chip, borderRadius: 10, paddingHorizontal: 8, marginLeft: 8 }}><Text style={{ color: t.ink, fontWeight: '700', fontSize: 12 }}>{count}</Text></View>}
        {!!link && <Pressable onPress={onLink} style={{ marginLeft: 'auto' }}><Text style={{ color: t.ac, fontWeight: '700', fontSize: 13 }}>{link}</Text></Pressable>}
      </View>
      {children}
    </View>
  );
}

export function Btn({ title, onPress, kind = 'solid', disabled, small, icon }: any) {
  const t = useT();
  const solid = kind === 'solid';
  const color = solid ? t.acx : kind === 'danger' ? t.err : t.ac;
  return (
    <Pressable onPress={onPress} disabled={disabled} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: solid ? t.ac : 'transparent', borderColor: solid ? t.ac : kind === 'danger' ? t.err : t.line, borderWidth: 1, borderRadius: 22, paddingHorizontal: small ? 12 : 18, paddingVertical: small ? 6 : 10, opacity: disabled ? 0.6 : 1, alignSelf: 'flex-start', marginRight: 8, marginTop: 6 }}>
      {!!icon && <Ionicons name={icon} size={small ? 15 : 18} color={color} style={{ marginRight: 6 }} />}
      <Text style={{ color, fontWeight: '700', fontSize: small ? 13 : 15 }}>{title}</Text>
    </Pressable>
  );
}

export function Pill({ text, color, bg }: any) {
  const t = useT();
  return <View style={{ backgroundColor: bg || t.chip, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 6 }}><Text style={{ color: color || t.ink, fontSize: 11, fontWeight: '700' }}>{text}</Text></View>;
}

export function Chip({ text, on, onPress }: any) {
  const t = useT();
  return (
    <Pressable onPress={onPress} style={{ backgroundColor: on ? t.ac : t.chip, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, marginRight: 6, marginBottom: 6 }}>
      <Text style={{ color: on ? t.acx : t.ink, fontWeight: '600', fontSize: 13 }}>{text}</Text>
    </Pressable>
  );
}

export function Empty({ text, icon = 'albums-outline', action }: any) {
  const t = useT();
  return (
    <View style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: t.line, borderRadius: 18, padding: 28, alignItems: 'center' }}>
      <Icon name={icon} size={34} color={t.mut} />
      <Text style={{ color: t.mut, textAlign: 'center', marginTop: 8 }}>{text}</Text>
      {action}
    </View>
  );
}

export function TextField({ label, hint, ...p }: any) {
  const t = useT();
  return (
    <View style={{ marginBottom: 12 }}>
      {!!label && <Text style={{ color: t.mut, fontWeight: '600', marginBottom: 4, fontSize: 13 }}>{label}</Text>}
      <TextInput placeholderTextColor={t.mut} autoCapitalize="none" {...p}
        style={[{ borderWidth: 1, borderColor: t.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, color: t.ink, backgroundColor: t.bg, fontSize: 15 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]} />
      {!!hint && <Text style={{ color: t.mut, fontSize: 12, marginTop: 4 }}>{hint}</Text>}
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
        style: { padding: 10, borderRadius: 14, border: `1px solid ${t.line}`, background: t.bg, color: t.ink, fontSize: 15, width: '100%', boxSizing: 'border-box', colorScheme: t.bg === '#111528' ? 'dark' : 'light' },
      })}
    </View>
  );
}

export function Sheet({ visible, title, onClose, children }: any) {
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(10,14,40,.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
        <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 540, maxHeight: '92%', backgroundColor: t.card, borderRadius: 22, padding: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ color: t.ink, fontSize: 20, fontWeight: '700', flex: 1 }}>{title}</Text>
            <Pressable onPress={onClose} accessibilityLabel="Fechar" style={{ padding: 4 }}><Icon name="close" size={24} /></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}