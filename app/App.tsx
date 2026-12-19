import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, View, useColorScheme } from 'react-native';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth } from './src/firebase';
import AuthScreen from './src/screens/AuthScreen';
import Main from './src/screens/Main';
import Rsvp from './src/screens/Rsvp';
import Cadastro from './src/screens/Cadastro';
import { dark, light } from './src/theme';
import { ThemeCtx } from './src/ui';
import { setupPwa } from './src/extra';

export default function App() {
  const sys = useColorScheme();
  const [isDark, setIsDark] = useState(sys === 'dark');
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [invited] = useState(() => {
    if (Platform.OS !== 'web') return false;
    try {
      const j = new URLSearchParams(window.location.search).get('join');
      if (j) { localStorage.setItem('cresgate-join', j); window.history.replaceState({}, '', window.location.pathname); }
      return !!localStorage.getItem('cresgate-join');
    } catch { return false; }
  });
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => { setupPwa(); }, []);
  const t = isDark ? dark : light;
  const toggle = () => setIsDark(!isDark);

  // Links publicos: cadastro de membro (?cadastro=...) e confirmacao de escala (?m=...&c=...). Abrem sem login.
  const q = Platform.OS === 'web' ? new URLSearchParams(window.location.search) : null;
  const cad = q ? q.get('cadastro') : null;
  const link = q && q.get('m') && q.get('c') ? { mid: q.get('m') as string, token: q.get('c') as string } : null;

  return (
    <ThemeCtx.Provider value={t}>
      {cad ? (
        <Cadastro code={cad} />
      ) : link ? (
        <Rsvp mid={link.mid} token={link.token} />
      ) : user === undefined ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}><ActivityIndicator color={t.ac} /></View>
      ) : user ? (
        <Main user={user} isDark={isDark} onToggle={toggle} />
      ) : (
        <View style={{ flex: 1 }}>
          {invited && <View style={{ backgroundColor: t.ac, padding: 12 }}><Text style={{ color: t.acx, fontWeight: '800', textAlign: 'center' }}>🙏 Você foi convidado(a)! Entre ou cadastre-se para participar do ministério.</Text></View>}
          <AuthScreen theme={t} isDark={isDark} onToggle={toggle} />
        </View>
      )}
    </ThemeCtx.Provider>
  );
}