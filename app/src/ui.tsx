import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Theme, light } from './theme';

export const ALERT_RED = '#C62828';
export const ThemeCtx = createContext<Theme>(light);
export const useT = () => useContext(ThemeCtx);
// Celular e tablet pequeno: alvos de toque maiores.
export const useTouch = () => useWindowDimensions().width < 1000;

// Altura ocupada pelo teclado do celular (so no navegador).
export function useKeyboardInset() {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !(window as any).visualViewport) return;
    const vv = (window as any).visualViewport;
    const upd = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    upd();
    vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd);
    return () => { vv.removeEventListener('resize', upd); vv.removeEventListener('scroll', upd); };
  }, []);
  return inset;
}
export const useKeyboardOpen = () => useKeyboardInset() > 120;

export function Icon({ name, size = 20, color, style }: any) {
  const t = useT();
  return <Ionicons name={name} size={size} color={color || t.ink} style={style} />;
}

export function Avatar({ name, size = 36, check, warn }: { name: string; size?: number; check?: boolean; warn?: boolean }) {
  const t = useT();
  let h = 0;
  for (const ch of name || '?') h = (h * 31 + ch.charCodeAt(0)) % 360;
  const ini = (name || '?').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <View style={{ width: size, height: size, marginRight: 6 }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `hsl(${h}, 70%, 82%)`, alignItems: 'center', justifyContent: 'center', borderWidth: warn ? 3 : 0, borderColor: ALERT_RED }}>
        <Text style={{ color: '#1B2340', fontWeight: '700', fontSize: size * 0.38 }}>{ini}</Text>
      </View>
      {check && (
        <View style={{ position: 'absolute', right: -3, bottom: -3, backgroundColor: t.card, borderRadius: 9 }}>
          <Ionicons name="checkmark-circle" size={size * 0.45} color={t.ok} />
        </View>
      )}
      {warn && (
        <View style={{ position: 'absolute', right: -4, top: -4, backgroundColor: ALERT_RED, borderRadius: 9, width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="alert" size={13} color="#fff" />
        </View>
      )}
    </View>
  );
}

export function Card({ children, style }: any) {
  const t = useT();
  return <View style={[{ backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 22, padding: 16, marginBottom: 12 }, (Platform.OS === 'web' ? { boxShadow: '0 1px 3px rgba(20,30,70,.07)' } : null) as any, style]}>{children}</View>;
}

export function Section({ title, count, link, onLink, icon, children }: any) {
  const t = useT();
  return (
    <View style={{ marginTop: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
        {!!icon && <Icon name={icon} size={20} color={t.ac} style={{ marginRight: 8 }} />}
        <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700' }}>{title}</Text>
        {count !== undefined && <View style={{ backgroundColor: t.chip, borderRadius: 10, paddingHorizontal: 8, marginLeft: 8 }}><Text style={{ color: t.ink, fontWeight: '700', fontSize: 12 }}>{count}</Text></View>}
        {!!link && <Pressable onPress={onLink} hitSlop={12} accessibilityRole="button" style={{ marginLeft: 'auto', minHeight: 40, justifyContent: 'center' }}><Text style={{ color: t.ac, fontWeight: '700', fontSize: 14 }}>{link}</Text></Pressable>}
      </View>
      {children}
    </View>
  );
}

export function Btn({ title, onPress, kind = 'solid', disabled, small, icon }: any) {
  const t = useT();
  const touch = useTouch();
  const solid = kind === 'solid';
  const color = solid ? t.acx : kind === 'danger' ? t.err : t.ac;
  const minH = touch ? (small ? 44 : 48) : (small ? 36 : 42);
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={title} hitSlop={4}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: minH, backgroundColor: solid ? t.ac : 'transparent', borderColor: solid ? t.ac : kind === 'danger' ? t.err : t.line, borderWidth: 1, borderRadius: 24, paddingHorizontal: small ? 14 : 20, opacity: disabled ? 0.6 : 1, alignSelf: 'flex-start', marginRight: 8, marginTop: 6 }}>
      {!!icon && <Ionicons name={icon} size={small ? 16 : 18} color={color} style={{ marginRight: 6 }} />}
      <Text style={{ color, fontWeight: '700', fontSize: small ? 13 : 15 }}>{title}</Text>
    </Pressable>
  );
}

export function Pill({ text, color, bg }: any) {
  const t = useT();
  return <View style={{ backgroundColor: bg || t.chip, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 6 }}><Text style={{ color: color || t.ink, fontSize: 11, fontWeight: '700' }}>{text}</Text></View>;
}

export function Chip({ text, on, onPress, icon }: any) {
  const t = useT();
  const touch = useTouch();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }} hitSlop={3}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: touch ? 44 : 34, backgroundColor: on ? t.ac : t.chip, borderRadius: 22, paddingHorizontal: 14, marginRight: 6, marginBottom: 6 }}>
      {!!icon && <Ionicons name={icon} size={14} color={on ? t.acx : t.ink} style={{ marginRight: 5 }} />}
      <Text style={{ color: on ? t.acx : t.ink, fontWeight: '600', fontSize: 13 }}>{text}</Text>
    </Pressable>
  );
}

// Tela vazia: com "title" mostra a ilustracao grande; sem "title" fica compacta.
export function Empty({ text, icon = 'albums-outline', action, title }: any) {
  const t = useT();
  if (title) {
    return (
      <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 16 }}>
        <View style={{ width: 200, height: 200, borderRadius: 44, backgroundColor: t.soft2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <View style={{ position: 'absolute', top: 26, left: 24, width: 84, height: 54, borderRadius: 16, backgroundColor: t.chip }} />
          <View style={{ position: 'absolute', top: 40, left: 38, width: 48, height: 6, borderRadius: 3, backgroundColor: t.line }} />
          <View style={{ position: 'absolute', top: 54, left: 38, width: 32, height: 6, borderRadius: 3, backgroundColor: t.line }} />
          <View style={{ position: 'absolute', bottom: 20, right: 22, width: 70, height: 70, borderRadius: 35, backgroundColor: t.chip }} />
          <View style={{ position: 'absolute', top: 34, right: 34, width: 12, height: 12, borderRadius: 6, backgroundColor: t.gold }} />
          <View style={{ position: 'absolute', bottom: 34, left: 34, width: 8, height: 8, borderRadius: 4, backgroundColor: t.ac, opacity: 0.5 }} />
          <View style={{ width: 98, height: 98, borderRadius: 30, backgroundColor: t.ac, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icon} size={52} color={t.acx} />
          </View>
        </View>
        <Text style={{ color: t.ink, fontSize: 22, fontWeight: '800', marginTop: 18, textAlign: 'center' }}>{title}</Text>
        {!!text && <Text style={{ color: t.mut, textAlign: 'center', marginTop: 6, maxWidth: 360 }}>{text}</Text>}
        {action}
      </View>
    );
  }
  return (
    <View style={{ backgroundColor: t.soft2, borderRadius: 20, padding: 24, alignItems: 'center' }}>
      <Icon name={icon} size={32} color={t.mut} />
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
        style={[{ borderWidth: 1, borderColor: t.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 12, minHeight: 48, color: t.ink, backgroundColor: t.bg, fontSize: 16 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]} />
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
        style: { padding: 12, minHeight: 48, borderRadius: 14, border: `1px solid ${t.line}`, background: t.bg, color: t.ink, fontSize: 16, width: '100%', boxSizing: 'border-box', colorScheme: t.bg === '#111528' ? 'dark' : 'light' },
      })}
    </View>
  );
}

// Linha de menu grande (alvo de toque confortavel).
export function MenuRow({ icon, label, sub, danger, onPress }: any) {
  const t = useT();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 58, paddingVertical: 8, paddingHorizontal: 6, borderBottomWidth: 1, borderColor: t.line }}>
      <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: t.chip, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Ionicons name={icon} size={20} color={danger ? t.err : t.ac} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: danger ? t.err : t.ink, fontWeight: '700', fontSize: 16 }}>{label}</Text>
        {!!sub && <Text style={{ color: t.mut, fontSize: 12 }}>{sub}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={t.mut} />
    </Pressable>
  );
}

// Barra de acoes que fica colada no fim da janela enquanto o formulario rola.
export function StickyBar({ children }: any) {
  const t = useT();
  return (
    <View style={[{ marginTop: 12, paddingTop: 10, paddingBottom: 6, flexDirection: 'row', flexWrap: 'wrap', backgroundColor: t.card, borderTopWidth: 1, borderColor: t.line }, Platform.OS === 'web' ? ({ position: 'sticky', bottom: 0, zIndex: 5 } as any) : null]}>
      {children}
    </View>
  );
}

/* ---------- Novos componentes de estrutura ---------- */
export function SegTabs({ items, value, onChange }: { items: [string, string][]; value: string; onChange: (v: string) => void }) {
  const t = useT();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: t.chip, borderRadius: 30, padding: 4, alignSelf: 'stretch', maxWidth: 560 }}>
      {items.map(([k, l]) => {
        const on = value === k;
        return (
          <Pressable key={k} onPress={() => onChange(k)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 46, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.ac : 'transparent' }}>
            <Text style={{ color: on ? t.acx : t.ink, fontWeight: '800' }}>{l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function IconTile({ name, size = 48, color, bg }: any) {
  const t = useT();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg || t.soft2, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={name} size={size * 0.5} color={color || t.ac} />
    </View>
  );
}

export function ListGroup({ children }: any) {
  const t = useT();
  return <View style={{ backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 26, padding: 6, marginBottom: 14 }}>{children}</View>;
}

export function ListRow({ icon, title, sub, right, onPress, danger }: any) {
  const t = useT();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }: any) => ({ flexDirection: 'row', alignItems: 'center', minHeight: 66, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 20, backgroundColor: pressed ? t.chip : 'transparent' })}>
      <IconTile name={icon} bg={danger ? '#FDECEA' : undefined} color={danger ? t.err : undefined} />
      <View style={{ flex: 1, marginLeft: 14 }}>
        <Text style={{ color: danger ? t.err : t.ink, fontWeight: '700', fontSize: 16 }}>{title}</Text>
        {!!sub && <Text style={{ color: t.mut, fontSize: 13 }}>{sub}</Text>}
      </View>
      {right}
      {!!onPress && <Ionicons name="chevron-forward" size={18} color={t.mut} style={{ marginLeft: 6 }} />}
    </Pressable>
  );
}

// Botao flutuante com rotulo (ex.: "+ Escala").
export function Fab({ label, icon = 'add', onPress }: any) {
  const t = useT();
  const { width } = useWindowDimensions();
  const kb = useKeyboardOpen();
  if (kb) return null;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label ? 'Criar ' + label : 'Criar'}
      style={[{ position: 'absolute', right: 16, bottom: width >= 1000 ? 24 : 96, flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 22, borderRadius: 28, backgroundColor: t.ac }, (Platform.OS === 'web' ? { boxShadow: '0 6px 18px rgba(20,30,90,.35)' } : { elevation: 6 }) as any]}>
      <Ionicons name={icon} size={26} color={t.acx} />
      {!!label && <Text style={{ color: t.acx, fontWeight: '800', fontSize: 16, marginLeft: 8 }}>{label}</Text>}
    </Pressable>
  );
}

// Celular: sobe de baixo (bottom sheet) e fecha arrastando a alca. Computador: janela centralizada.
export function Sheet({ visible, title, onClose, children }: any) {
  const t = useT();
  const { width } = useWindowDimensions();
  const mobile = width < 700;
  const inset = useKeyboardInset();
  const dy = useRef(new Animated.Value(0)).current;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderMove: (_: any, g: any) => { if (g.dy > 0) dy.setValue(g.dy); },
    onPanResponderRelease: (_: any, g: any) => {
      if (g.dy > 90) { dy.setValue(0); closeRef.current && closeRef.current(); }
      else Animated.spring(dy, { toValue: 0, useNativeDriver: false }).start();
    },
  })).current;

  useEffect(() => { dy.setValue(0); }, [visible]);
  // Ao focar um campo, rola ate ele (o teclado nao cobre o que a pessoa digita).
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const h = (e: any) => {
      const el = e.target;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '')) setTimeout(() => { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch {} }, 320);
    };
    document.addEventListener('focusin', h);
    return () => document.removeEventListener('focusin', h);
  }, [visible]);

  const bottomPad: any = Platform.OS === 'web' ? 'max(16px, env(safe-area-inset-bottom))' : 16;
  return (
    <Modal visible={visible} transparent animationType={mobile ? 'slide' : 'fade'} onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(10,14,40,.55)', justifyContent: mobile ? 'flex-end' : 'center', alignItems: 'center', padding: mobile ? 0 : 16, paddingBottom: (mobile ? 0 : 16) + inset }}>
        <Animated.View style={{ width: '100%', maxWidth: mobile ? undefined : 560, maxHeight: mobile ? '94%' : '92%', transform: [{ translateY: dy }] } as any}>
          <Pressable onPress={() => {}} style={{ flexShrink: 1, backgroundColor: t.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderBottomLeftRadius: mobile ? 0 : 28, borderBottomRightRadius: mobile ? 0 : 28, paddingHorizontal: 18, paddingTop: mobile ? 0 : 18, paddingBottom: mobile ? bottomPad : 18 } as any}>
            {mobile && (
              <View {...pan.panHandlers} accessibilityLabel="Arraste para baixo para fechar" style={{ alignItems: 'center', paddingVertical: 10 }}>
                <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: t.line }} />
              </View>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
              <Text style={{ color: t.ink, fontSize: 20, fontWeight: '700', flex: 1 }}>{title}</Text>
              <Pressable onPress={onClose} accessibilityLabel="Fechar" accessibilityRole="button" hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={26} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }}>{children}</ScrollView>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

// Alerta de choque: janela vermelha que nao fecha ao tocar fora; exige uma decisao.
export function AlertModal({ visible, title, subtitle, items, confirmText, cancelText, onCancel, onConfirm }: any) {
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: 'rgba(70,0,0,.75)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
        <View style={{ width: '100%', maxWidth: 540, maxHeight: '92%', backgroundColor: t.card, borderRadius: 22, overflow: 'hidden', borderWidth: 3, borderColor: ALERT_RED }}>
          <View style={{ backgroundColor: ALERT_RED, alignItems: 'center', padding: 18 }}>
            <Ionicons name="warning" size={52} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 6, textAlign: 'center' }}>{title}</Text>
            {!!subtitle && <Text style={{ color: '#fff', marginTop: 4, textAlign: 'center' }}>{subtitle}</Text>}
          </View>
          <ScrollView style={{ maxHeight: 300, padding: 16 }}>
            {(items || []).map((it: any, i: number) => (
              <View key={i} style={{ marginBottom: 12 }}>
                <Text style={{ color: t.ink, fontWeight: '800', fontSize: 15 }}>{it.title}</Text>
                {(it.lines || []).map((l: string, j: number) => <Text key={j} style={{ color: t.ink, fontSize: 13, marginTop: 2 }}>• {l}</Text>)}
              </View>
            ))}
          </ScrollView>
          <View style={{ padding: 16, paddingTop: 4, flexDirection: 'row', flexWrap: 'wrap' }}>
            <Btn title={cancelText || 'Voltar e ajustar'} icon="arrow-back" onPress={onCancel} />
            <Btn kind="danger" title={confirmText || 'Salvar mesmo assim'} onPress={onConfirm} />
          </View>
        </View>
      </View>
    </Modal>
  );
}