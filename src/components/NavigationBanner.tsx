import { StyleSheet, Text, View } from 'react-native';
import type { RouteStep } from '../lib/routing';
import { formatDistance } from '../lib/geo';

export function NavigationBanner({ step, distanceToStep }: { step?: RouteStep; distanceToStep: number }) {
  if (!step) return null;
  const arrived = step.icon === '🚻';
  return (
    <View style={styles.box}>
      <Text style={styles.icon}>{step.icon}</Text>
      <View style={styles.flex}>
        {!arrived && <Text style={styles.dist}>{formatDistance(distanceToStep)} 앞</Text>}
        <Text style={styles.text}>{step.text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#1e3a8a', borderRadius: 16, padding: 16 },
  icon: { fontSize: 40, color: '#ffffff', width: 48, textAlign: 'center' },
  flex: { flex: 1 },
  dist: { color: '#bfdbfe', fontSize: 15, fontWeight: '600' },
  text: { color: '#ffffff', fontSize: 19, fontWeight: '700' },
});
