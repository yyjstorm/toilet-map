import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Toilet } from '../lib/toilets';
import { formatDistance, formatWalk } from '../lib/geo';
import { openState, OPEN_LABEL } from '../lib/openNow';

type Props = { toilet: Toilet; meters: number | null; loading: boolean; onClose: () => void; onNavigate: () => void };

export function ToiletCard({ toilet: t, meters, loading, onClose, onNavigate }: Props) {
  const state = openState(t.open, t.openDetail);
  const tags = [
    t.disabled && '♿ 장애인용',
    t.diaper && '👶 기저귀교환대',
    t.bell && '🔔 비상벨',
    t.cctv && '📹 입구 CCTV',
  ].filter(Boolean) as string[];
  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={2}>
          {t.name}
        </Text>
        <Pressable onPress={onClose} hitSlop={12}>
          <Text style={styles.close}>✕</Text>
        </Pressable>
      </View>
      {meters != null && (
        <Text style={styles.sub}>
          {formatDistance(meters)} · {formatWalk(meters / 1.1)}
        </Text>
      )}
      <Text style={[styles.state, state === 'open' ? styles.ok : state === 'closed' ? styles.bad : styles.unk]}>
        {OPEN_LABEL[state]} {t.open ? `(${t.open}${t.openDetail ? ` ${t.openDetail}` : ''})` : ''}
      </Text>
      {!!t.addr && <Text style={styles.sub}>{t.addr}</Text>}
      {(t.male > 0 || t.female > 0) && (
        <Text style={styles.sub}>
          남성용 {t.male}칸 · 여성용 {t.female}칸
        </Text>
      )}
      {tags.length > 0 && <Text style={styles.sub}>{tags.join('  ')}</Text>}
      {!!t.phone && (
        <Pressable onPress={() => Linking.openURL(`tel:${t.phone}`)}>
          <Text style={styles.link}>
            {t.manager} {t.phone}
          </Text>
        </Pressable>
      )}
      <Pressable style={styles.button} onPress={onNavigate} disabled={loading || meters == null}>
        <Text style={styles.buttonText}>{loading ? '경로 찾는 중…' : meters == null ? '내 위치를 찾는 중…' : '여기로 길안내'}</Text>
      </Pressable>
      <Text style={styles.note}>
        {t.src === 'osm' ? '출처: © OpenStreetMap contributors' : '출처: 행정안전부 전국공중화장실표준데이터'}
        {t.baseDate ? ` (기준일 ${t.baseDate})` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: '#ffffff', borderRadius: 16, padding: 14, gap: 6, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, elevation: 6 },
  header: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 18, fontWeight: '700', color: '#0f172a' },
  close: { fontSize: 18, color: '#64748b' },
  sub: { fontSize: 14, color: '#475569' },
  state: { fontSize: 14, fontWeight: '600' },
  ok: { color: '#15803d' },
  bad: { color: '#b91c1c' },
  unk: { color: '#b45309' },
  link: { fontSize: 14, color: '#2563eb' },
  button: { marginTop: 6, backgroundColor: '#2563eb', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  note: { fontSize: 11, color: '#94a3b8' },
});
