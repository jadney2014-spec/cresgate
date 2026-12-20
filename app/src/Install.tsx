import { useEffect, useState } from 'react';
import { Platform, Text, View, useWindowDimensions } from 'react-native';
import { Btn, Icon, useT } from './ui';
import { canInstall, promptInstall } from './extra';

const KEY = 'cresgate-install-until';

export function InstallBanner() {
  const t = useT();
  const { width } = useWindowDimensions();
  const [, setTick] = useState(0);
  const web = Platform.OS === 'web' && typeof window !== 'undefined';

  useEffect(() => {
    if (!web) return;
    const h = () => setTick((x) => x + 1);
    window.addEventListener('beforeinstallprompt', h);
    window.addEventListener('appinstalled', h);
    const id = setInterval(h, 1500);
    const to = setTimeout(() => clearInterval(id), 9000);
    return () => { window.removeEventListener('beforeinstallprompt', h); window.removeEventListener('appinstalled', h); clearInterval(id); clearTimeout(to); };
  }, []);

  if (!web || width >= 1000) return null;
  let until = 0;
  try { until = Number(localStorage.getItem(KEY) || 0); } catch {}
  const standalone = ((navigator as any).standalone === true) || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  if (standalone || Date.now() < until) return null;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const can = canInstall();
  if (!ios && !can) return null;

  const later = () => { try { localStorage.setItem(KEY, String(Date.now() + 14 * 864e5)); } catch {} setTick((x) => x + 1); };
  return (
    <View style={{ backgroundColor: t.chip, borderBottomWidth: 1, borderColor: t.line, paddingHorizontal: 14, paddingVertical: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Icon name="phone-portrait-outline" size={22} color={t.ac} style={{ marginRight: 10 }} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.ink, fontWeight: '800' }}>Instale o app no seu celular</Text>
          <Text style={{ color: t.mut, fontSize: 12 }}>{ios ? 'Toque em Compartilhar e depois em “Adicionar à Tela de Início”.' : 'Abre em tela cheia, sem a barra do navegador.'}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {!ios && <Btn small icon="download-outline" title="Instalar" onPress={() => promptInstall().then(() => setTick((x) => x + 1))} />}
        <Btn small kind="ghost" title="Agora não" onPress={later} />
      </View>
    </View>
  );
}