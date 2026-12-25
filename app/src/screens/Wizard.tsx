import { Text, View } from 'react-native';
import { Icon, useT } from '../ui';

export function WizardSteps({ step, labels }: { step: number; labels: string[] }) {
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
      {labels.map((l, i) => {
        const n = i + 1; const on = n === step; const done = n < step;
        return (
          <View key={l} style={{ flexDirection: 'row', alignItems: 'center', flex: n < labels.length ? 1 : 0 }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: on || done ? t.ac : t.chip, alignItems: 'center', justifyContent: 'center' }}>
              {done ? <Icon name="checkmark" size={16} color={t.acx} /> : <Text style={{ color: on ? t.acx : t.mut, fontWeight: '800', fontSize: 13 }}>{n}</Text>}
            </View>
            <Text style={{ color: on ? t.ink : t.mut, fontWeight: on ? '800' : '600', fontSize: 13, marginLeft: 6 }}>{l}</Text>
            {n < labels.length && <View style={{ flex: 1, height: 2, backgroundColor: done ? t.ac : t.line, marginHorizontal: 8 }} />}
          </View>
        );
      })}
    </View>
  );
}