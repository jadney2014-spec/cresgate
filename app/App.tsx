import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View, useColorScheme } from 'react-native';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth } from './src/firebase';
import AuthScreen from './src/screens/AuthScreen';
import Main from './src/screens/Main';
import Rsvp from './src/screens/Rsvp';
import { dark, light } from './src/theme';
import { ThemeCtx } from './src/ui';
import { setupPwa } from './src/extra';

export default function App() {
  const sys = useColorScheme();
  const [isDark, setIsDark] = useState(sys === 'dark');
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => { setupPwa(); }, []);
  const t = isDark ? dark : light;
  const toggle = () => setIsDark(!isDark);

  // Link pessoal de confirmação (?m=...&c=...): abre sem login.
  const q = Platform.OS === 'web' ? new URLSearchParams(window.location.search) : null;
  const link = q && q.get('m') && q.get('c') ? { mid: q.get('m') as string, token: q.get('c') as string } : null;

  return (
    <ThemeCtx.Provider value={t}>
      {link ? (
        <Rsvp mid={link.mid} token={link.token} />
      ) : user === undefined ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}><ActivityIndicator color={t.ac} /></View>
      ) : user ? (
        <Main user={user} isDark={isDark} onToggle={toggle} />
      ) : (
        <AuthScreen theme={t} isDark={isDark} onToggle={toggle} />
      )}
    </ThemeCtx.Provider>
  );
}