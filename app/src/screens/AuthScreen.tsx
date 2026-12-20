import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import {
  GoogleAuthProvider, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, updateProfile,
} from 'firebase/auth';
import { auth } from '../firebase';
import { APP_NAME, Theme } from '../theme';

const SLIDES = [
  { t: `Bem-vindo ao ${APP_NAME}`, d: 'Cantai ao Senhor um cântico novo.', r: 'Salmos 96:1' },
  { t: 'Escalas sem confusão', d: 'Monte a escala, confirme presenças e avise a equipe em segundos.', r: '' },
  { t: 'Repertório sempre à mão', d: 'Cifras, letras, vídeos e áudios de cada música em um só lugar.', r: '' },
  { t: 'Equipe conectada', d: 'Avisos, mensagens e aniversariantes do seu ministério.', r: '' },
];

const MSG: Record<string, string> = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/user-not-found': 'Não encontramos uma conta com este e-mail.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/email-already-in-use': 'Este e-mail já tem cadastro. Tente entrar.',
  'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Tente de novo em alguns minutos.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/popup-closed-by-user': 'Login com Google cancelado.',
  'auth/operation-not-allowed': 'Este método de login não está ativado no Firebase.',
};
const openDoc = (p: string) => { try { window.open(p, '_blank'); } catch {} };
const erro = (c?: string) => (c && MSG[c]) || 'Algo deu errado. Tente novamente.';

type Mode = 'login' | 'cadastro' | 'reset';
type Props = { theme: Theme; isDark: boolean; onToggle: () => void };

function Logo({ t, size }: { t: Theme; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.26, backgroundColor: t.ac, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: t.acx, fontSize: size * 0.55, fontWeight: '700' }}>♪</Text>
      <View style={{ position: 'absolute', right: size * 0.14, bottom: size * 0.14, width: size * 0.2, height: size * 0.2, borderRadius: 4, backgroundColor: t.gold }} />
    </View>
  );
}

function Field(p: {
  t: Theme; icon: string; placeholder: string; value: string; onChangeText: (s: string) => void;
  secure?: boolean; onSubmit?: () => void; keyboard?: 'email-address' | 'default';
}) {
  const { t } = p;
  const [show, setShow] = useState(false);
  return (
    <View style={[s.field, { borderColor: t.line, backgroundColor: t.card }]}>
      <View style={[s.icon, { backgroundColor: t.chip }]}><Text style={{ fontSize: 15 }}>{p.icon}</Text></View>
      <TextInput
        style={[s.input, { color: t.ink }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
        placeholder={p.placeholder} placeholderTextColor={t.mut} value={p.value}
        onChangeText={p.onChangeText} secureTextEntry={p.secure && !show}
        autoCapitalize="none" keyboardType={p.keyboard} onSubmitEditing={p.onSubmit}
        accessibilityLabel={p.placeholder}
      />
      {p.secure && (
        <Pressable onPress={() => setShow(!show)} accessibilityLabel={show ? 'Ocultar senha' : 'Mostrar senha'} style={{ padding: 8 }}>
          <Text style={{ fontSize: 18 }}>{show ? '🙈' : '👁'}</Text>
        </Pressable>
      )}
    </View>
  );
}

export default function AuthScreen({ theme: t, isDark, onToggle }: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [mode, setMode] = useState<Mode>('login');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [slide, setSlide] = useState(0);
  const [aceito, setAceito] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setSlide((n) => (n + 1) % SLIDES.length), 6000);
    return () => clearInterval(id);
  }, []);

  const go = (m: Mode) => { setMode(m); setMsg(null); };

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true); setMsg(null);
    try {
      const ok = await fn();
      if (ok) setMsg({ ok: true, text: ok });
    } catch (e: any) {
      setMsg({ ok: false, text: erro(e?.code) });
    } finally { setBusy(false); }
  };

  const submit = () => run(async () => {
    if (!email.trim()) throw { code: 'auth/invalid-email' };
    if (mode === 'login') {
      await signInWithEmailAndPassword(auth, email.trim(), senha);
    } else if (mode === 'cadastro') {
      if (!aceito) { setMsg({ ok: false, text: 'Marque a caixa de aceite dos Termos e da Política de privacidade para criar a conta.' }); return; }
      if (!nome.trim()) throw { code: 'x', message: 'nome' };
      if (senha !== senha2) { setMsg({ ok: false, text: 'As senhas não conferem.' }); return; }
      const c = await createUserWithEmailAndPassword(auth, email.trim(), senha);
      await updateProfile(c.user, { displayName: nome.trim() });
      await sendEmailVerification(c.user).catch(() => {});
    } else {
      await sendPasswordResetEmail(auth, email.trim());
      return 'Enviamos um link de recuperação para o seu e-mail.';
    }
  });

  const google = () => run(async () => {
    if (Platform.OS !== 'web') return 'Login com Google no celular chega na próxima versão.';
    await signInWithPopup(auth, new GoogleAuthProvider());
  });

  const titulo = mode === 'login' ? 'Entrar' : mode === 'cadastro' ? 'Criar conta' : 'Recuperar senha';
  const sl = SLIDES[slide];

  return (
    <View style={[s.root, { backgroundColor: t.bg }]}>
      {wide && (
        <View style={[s.left, { backgroundColor: t.panel }]}>
          <View style={s.leftTop}><Logo t={t} size={150} /></View>
          <View style={s.leftBottom}>
            <Text style={[s.slideT, { color: t.ink }]}>{sl.t}</Text>
            <Text style={{ color: t.mut, fontSize: 16, marginTop: 6 }}>{sl.d}</Text>
            {!!sl.r && <Text style={{ color: t.ink, fontWeight: '600', fontSize: 13, marginTop: 8 }}>{sl.r}</Text>}
            <View style={s.ctrl}>
              <Pressable onPress={() => setSlide((slide + SLIDES.length - 1) % SLIDES.length)} accessibilityLabel="Anterior" style={[s.arrow, { borderColor: t.line }]}><Text style={{ color: t.ink }}>←</Text></Pressable>
              <View style={s.bars}>
                {SLIDES.map((_, i) => (<View key={i} style={[s.bar, { backgroundColor: i === slide ? t.ac : t.line }]} />))}
              </View>
              <Pressable onPress={() => setSlide((slide + 1) % SLIDES.length)} accessibilityLabel="Próximo" style={[s.arrow, { backgroundColor: t.chip, borderColor: t.chip }]}><Text style={{ color: t.ink }}>→</Text></Pressable>
            </View>
          </View>
        </View>
      )}

      <View style={[s.right, { backgroundColor: t.bg }]}>
        <Pressable onPress={onToggle} accessibilityLabel="Alternar tema" style={s.theme}>
          <Text style={{ fontSize: 22 }}>{isDark ? '☀️' : '🌙'}</Text>
        </Pressable>
        <ScrollView contentContainerStyle={s.formWrap} keyboardShouldPersistTaps="handled">
          <View style={s.form}>
            <View style={{ alignItems: 'center', marginBottom: 24 }}>
              <Logo t={t} size={84} />
              <Text style={[s.brand, { color: t.ink }]}>{APP_NAME}</Text>
              <Text style={{ color: t.mut, marginTop: 2 }}>{titulo}</Text>
            </View>

            {mode === 'cadastro' && <Field t={t} icon="👤" placeholder="Nome completo" value={nome} onChangeText={setNome} />}
            <Field t={t} icon="✉️" placeholder="E-mail" value={email} onChangeText={setEmail} keyboard="email-address" onSubmit={mode === 'reset' ? submit : undefined} />
            {mode !== 'reset' && (
              <Field t={t} icon="🔒" placeholder="Senha" value={senha} onChangeText={setSenha} secure onSubmit={mode === 'login' ? submit : undefined} />
            )}
            {mode === 'cadastro' && <Field t={t} icon="🔒" placeholder="Confirmar senha" value={senha2} onChangeText={setSenha2} secure onSubmit={submit} />}
            {mode === 'cadastro' && (
              <Pressable onPress={() => setAceito(!aceito)} accessibilityRole="checkbox" accessibilityState={{ checked: aceito }} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                <Text style={{ fontSize: 22, color: t.ac, marginRight: 8 }}>{aceito ? '☑' : '☐'}</Text>
                <Text style={{ color: t.ink, fontSize: 13, flex: 1 }}>Li e aceito os <Text onPress={() => openDoc('/termos.html')} style={{ color: t.ac, fontWeight: '700' }}>Termos de Uso</Text> e a <Text onPress={() => openDoc('/privacidade.html')} style={{ color: t.ac, fontWeight: '700' }}>Política de Privacidade</Text>.</Text>
              </Pressable>
            )}

            {mode === 'login' && (
              <Pressable onPress={() => go('reset')} style={{ alignSelf: 'flex-end', marginBottom: 14 }}>
                <Text style={{ color: t.ac, fontWeight: '600', fontSize: 13 }}>Esqueceu a senha?</Text>
              </Pressable>
            )}

            {!!msg && <Text style={{ color: msg.ok ? t.ok : t.err, marginBottom: 12, textAlign: 'center' }}>{msg.text}</Text>}

            <Pressable onPress={submit} disabled={busy} style={[s.btn, { backgroundColor: t.ac, opacity: busy ? 0.7 : 1 }]}>
              {busy ? <ActivityIndicator color={t.acx} /> : (
                <Text style={{ color: t.acx, fontWeight: '700', fontSize: 16 }}>
                  {mode === 'login' ? 'Entrar' : mode === 'cadastro' ? 'Criar conta' : 'Enviar link'}
                </Text>
              )}
            </Pressable>

            {mode !== 'reset' && (
              <>
                <View style={s.or}><View style={[s.line, { backgroundColor: t.line }]} /><Text style={{ color: t.mut, marginHorizontal: 10, fontSize: 12 }}>ou</Text><View style={[s.line, { backgroundColor: t.line }]} /></View>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Pressable onPress={google} disabled={busy} style={[s.social, { backgroundColor: t.chip }]}>
                    <Text style={{ fontWeight: '700', color: '#4285F4' }}>G </Text><Text style={{ color: t.ink, fontWeight: '600' }}>Google</Text>
                  </Pressable>
                  <Pressable onPress={() => setMsg({ ok: false, text: 'Login com Apple chega junto com o app para iPhone.' })} style={[s.social, { backgroundColor: t.chip }]}>
                    <Text style={{ color: t.ink, fontWeight: '600' }}> Apple</Text>
                  </Pressable>
                </View>
              </>
            )}

            <Text style={{ color: t.mut, fontSize: 12, textAlign: 'center', marginTop: 18 }}>
              Veja os <Text onPress={() => openDoc('/termos.html')} style={{ color: t.ac, fontWeight: '700' }}>Termos de Uso</Text> e a <Text onPress={() => openDoc('/privacidade.html')} style={{ color: t.ac, fontWeight: '700' }}>Política de Privacidade</Text>.
            </Text>
          </View>
        </ScrollView>

        <View style={s.foot}>
          {mode === 'login' ? (
            <Text style={{ color: t.mut }}>Não possui login? <Text onPress={() => go('cadastro')} style={{ color: t.ac, fontWeight: '700' }}>Cadastre-se</Text></Text>
          ) : (
            <Text style={{ color: t.mut }}>Já tem conta? <Text onPress={() => go('login')} style={{ color: t.ac, fontWeight: '700' }}>Entrar</Text></Text>
          )}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  left: { flex: 1, padding: 48, justifyContent: 'space-between' },
  leftTop: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  leftBottom: { maxWidth: 520, alignSelf: 'center', width: '100%' },
  slideT: { fontSize: 30, fontWeight: '700' },
  ctrl: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 28 },
  arrow: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bars: { flex: 1, flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 3, borderRadius: 2 },
  right: { flex: 1 },
  theme: { position: 'absolute', top: 16, right: 20, zIndex: 2, padding: 6 },
  formWrap: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  form: { width: '100%', maxWidth: 440, alignSelf: 'center' },
  brand: { fontSize: 26, fontWeight: '700', marginTop: 10 },
  field: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 28, paddingHorizontal: 6, height: 54, marginBottom: 12 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, paddingHorizontal: 12, fontSize: 16, height: 50 },
  btn: { height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  or: { flexDirection: 'row', alignItems: 'center', marginVertical: 18 },
  line: { flex: 1, height: 1 },
  social: { flex: 1, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  foot: { alignItems: 'center', paddingVertical: 18 },
});