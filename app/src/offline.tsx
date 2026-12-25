import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { signOut } from 'firebase/auth';
import { clearIndexedDbPersistence, terminate } from 'firebase/firestore';
import { auth, db } from './firebase';
import { Icon } from './ui';

export function OfflineBar() {
  const [off, setOff] = useState(() => Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const a = () => setOff(true); const b = () => setOff(false);
    window.addEventListener('offline', a); window.addEventListener('online', b);
    return () => { window.removeEventListener('offline', a); window.removeEventListener('online', b); };
  }, []);
  if (!off) return null;
  return (
    <View style={{ backgroundColor: '#FEF3C7', borderBottomWidth: 1, borderColor: '#D97706', paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center' }}>
      <Icon name="cloud-offline-outline" size={20} color="#B45309" style={{ marginRight: 10 }} />
      <Text style={{ color: '#7C2D12', fontWeight: '700', flex: 1, fontSize: 13 }}>Sem internet. Você vê os últimos dados salvos. Para criar ou editar, aguarde a conexão voltar.</Text>
    </View>
  );
}

// Sai da conta e apaga os dados guardados no aparelho (importante em celular compartilhado).
export async function signOutClean() {
  try { await signOut(auth); } catch {}
  if (Platform.OS === 'web') {
    try { await terminate(db); await clearIndexedDbPersistence(db); } catch {}
    try { window.location.reload(); } catch {}
  }
}