import { useEffect, useState } from 'react';
import { ActivityIndicator, View, useColorScheme } from 'react-native';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth } from './src/firebase';
import AuthScreen from './src/screens/AuthScreen';
import Main from './src/screens/Main';
import { dark, light } from './src/theme';
import { ThemeCtx } from './src/ui';

export default function App() {
  const sys = useColorScheme();
  const [isDark, setIsDark] = useState(sys === 'dark');
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  const t = isDark ? dark : light;
  const toggle = () => setIsDark(!isDark);

  return (
    <ThemeCtx.Provider value={t}>
      {user === undefined ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}><ActivityIndicator color={t.ac} /></View>
      ) : user ? (
        <Main user={user} isDark={isDark} onToggle={toggle} />
      ) : (
        <AuthScreen theme={t} isDark={isDark} onToggle={toggle} />
      )}
    </ThemeCtx.Provider>
  );
}