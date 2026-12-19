import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
  Map,
  NativeUserLocation,
  type StyleSpecification,
} from '@maplibre/maplibre-react-native';

import { DESTINATION_METERS, MAP_ATTRIBUTION, OFF_ROUTE_METERS, STEP_ARRIVE_METERS } from './src/config';
import { DATA_IS_SAMPLE, DATA_SOURCES, TOILETS, TOILETS_GEOJSON, type Toilet } from './src/lib/toilets';
import { distance, distanceToLine, formatDistance, formatWalk, type LatLng } from './src/lib/geo';
import { openState, OPEN_LABEL } from './src/lib/openNow';
import { findWalkRoute, type WalkRoute } from './src/lib/routing';
import { loadKoreanStyle } from './src/lib/mapStyle';
import { AdSlot } from './src/components/AdSlot';
import { ToiletCard } from './src/components/ToiletCard';
import { NavigationBanner } from './src/components/NavigationBanner';

const SEOUL_CITY_HALL: [number, number] = [126.978, 37.5665];

type Mode = { kind: 'browse' } | { kind: 'selected'; toilet: Toilet } | { kind: 'navigating'; toilet: Toilet };

export default function App() {
  const camera = useRef<CameraRef>(null);
  const [style, setStyle] = useState<StyleSpecification | string | null>(null);
  const [me, setMe] = useState<LatLng | null>(null);
  const [permission, setPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [mode, setMode] = useState<Mode>({ kind: 'browse' });
  const [route, setRoute] = useState<WalkRoute | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [routing, setRouting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastRouteAt = useRef(0);

  // 지도 스타일 (한글 라벨)
  useEffect(() => {
    loadKoreanStyle().then(setStyle);
  }, []);

  // 위치 권한 + 실시간 위치. 위치는 이 기기 안에서만 쓰고 저장·전송하지 않습니다(길찾기 요청 제외).
  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setPermission('denied');
        return;
      }
      setPermission('granted');
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 3, timeInterval: 1000 },
        (pos) => setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      );
    })();
    return () => sub?.remove();
  }, []);

  // 처음 위치를 잡으면 내 주변으로 이동
  const centered = useRef(false);
  useEffect(() => {
    if (me && !centered.current) {
      centered.current = true;
      camera.current?.flyTo({ center: [me.lng, me.lat], zoom: 16, duration: 800 });
    }
  }, [me]);

  // 가까운 화장실 (지금 열려 있는 곳 우선)
  const nearest = useMemo(() => {
    if (!me) return [];
    return TOILETS.map((t) => ({ t, d: distance(me, t), open: openState(t.open, t.openDetail) }))
      .filter((x) => x.open !== 'closed')
      .sort((a, b) => a.d - b.d)
      .slice(0, 5);
  }, [me]);

  const startRoute = useCallback(
    async (toilet: Toilet) => {
      if (!me) return;
      // 공개 길찾기 서버 이용 규칙(초당 1회)을 지키기 위한 간격
      if (Date.now() - lastRouteAt.current < 1500) return;
      lastRouteAt.current = Date.now();
      setRouting(true);
      setError(null);
      try {
        const r = await findWalkRoute(me, toilet);
        setRoute(r);
        setStepIdx(r.steps.length > 1 ? 1 : 0);
        setMode({ kind: 'navigating', toilet });
        const lngs = r.line.map((c) => c[0]);
        const lats = r.line.map((c) => c[1]);
        camera.current?.fitBounds([Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)], {
          padding: { top: 160, bottom: 260, left: 40, right: 40 },
          duration: 700,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : '길찾기에 실패했어요');
      } finally {
        setRouting(false);
      }
    },
    [me],
  );

  // 길안내 진행: 단계 넘기기, 경로 이탈 시 재탐색, 도착 판정
  useEffect(() => {
    if (mode.kind !== 'navigating' || !route || !me) return;
    if (distance(me, mode.toilet) < DESTINATION_METERS) {
      setStepIdx(route.steps.length - 1);
      return;
    }
    const next = route.steps[stepIdx];
    if (next && stepIdx < route.steps.length - 1 && distance(me, next.location) < STEP_ARRIVE_METERS) {
      setStepIdx(stepIdx + 1);
    }
    if (distanceToLine(me, route.line) > OFF_ROUTE_METERS && !routing) {
      startRoute(mode.toilet);
    }
  }, [me, mode, route, stepIdx, routing, startRoute]);

  const stopNavigation = () => {
    setRoute(null);
    setMode({ kind: 'browse' });
  };

  const routeGeoJSON = useMemo<GeoJSON.Feature<GeoJSON.LineString> | null>(
    () => (route ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: route.line } } : null),
    [route],
  );

  if (!style) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const remaining =
    mode.kind === 'navigating' && route && me
      ? route.steps.slice(stepIdx).reduce((s, x) => s + x.distance, 0) + (route.steps[stepIdx] ? distance(me, route.steps[stepIdx].location) : 0)
      : 0;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <View style={styles.flex}>
        <Map style={styles.flex} mapStyle={style} attribution attributionPosition={{ bottom: 8, right: 8 }} logo={false}>
          <Camera
            ref={camera}
            initialViewState={{ center: SEOUL_CITY_HALL, zoom: 14 }}
            trackUserLocation={mode.kind === 'navigating' && route ? 'course' : undefined}
          />
          <NativeUserLocation />

          <GeoJSONSource
            id="toilets"
            data={TOILETS_GEOJSON}
            cluster
            clusterRadius={40}
            clusterMaxZoom={14}
            onPress={(e) => {
              const f = e.nativeEvent.features[0];
              if (!f) return;
              const p = f.properties as { idx?: number; cluster?: boolean } | null;
              if (p?.cluster) {
                const [lng, lat] = (f.geometry as GeoJSON.Point).coordinates;
                camera.current?.easeTo({ center: [lng, lat], zoom: 16 });
              } else if (p?.idx != null) {
                setMode({ kind: 'selected', toilet: TOILETS[p.idx] });
              }
            }}
          >
            <Layer
              id="toilet-clusters"
              type="circle"
              filter={['has', 'point_count']}
              paint={{ 'circle-color': '#2563eb', 'circle-radius': ['step', ['get', 'point_count'], 16, 20, 22, 100, 28], 'circle-opacity': 0.85 }}
            />
            <Layer
              id="toilet-cluster-count"
              type="symbol"
              filter={['has', 'point_count']}
              layout={{ 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 13 }}
              paint={{ 'text-color': '#ffffff' }}
            />
            <Layer
              id="toilet-points"
              type="circle"
              filter={['!', ['has', 'point_count']]}
              paint={{
                'circle-color': ['case', ['==', ['get', 'open24'], 1], '#16a34a', '#0ea5e9'],
                'circle-radius': 9,
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 2,
              }}
            />
            <Layer
              id="toilet-labels"
              type="symbol"
              filter={['!', ['has', 'point_count']]}
              minzoom={16}
              layout={{ 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top' }}
              paint={{ 'text-color': '#0f172a', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 }}
            />
          </GeoJSONSource>

          {routeGeoJSON && (
            <GeoJSONSource id="route" data={routeGeoJSON}>
              <Layer id="route-casing" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': '#1e3a8a', 'line-width': 9 }} />
              <Layer id="route-line" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': '#3b82f6', 'line-width': 6 }} />
            </GeoJSONSource>
          )}
        </Map>

        <SafeAreaView style={styles.top} edges={['top']} pointerEvents="box-none">
          {mode.kind === 'navigating' && route ? (
            <NavigationBanner step={route.steps[stepIdx]} distanceToStep={me && route.steps[stepIdx] ? distance(me, route.steps[stepIdx].location) : 0} />
          ) : (
            <View style={styles.titleBar}>
              <Text style={styles.title}>🚻 근처 화장실</Text>
              {DATA_IS_SAMPLE && <Text style={styles.sample}>샘플 데이터로 표시 중</Text>}
            </View>
          )}
        </SafeAreaView>

        <SafeAreaView style={styles.bottom} edges={['bottom']}>
          {error && <Text style={styles.error}>{error}</Text>}
          {permission === 'denied' && (
            <Pressable onPress={() => Linking.openSettings()}>
              <Text style={styles.error}>위치 권한이 꺼져 있어 가까운 화장실을 찾을 수 없어요. 눌러서 설정을 열어 주세요.</Text>
            </Pressable>
          )}

          {mode.kind === 'navigating' && route && (
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>{mode.toilet.name}</Text>
              <Text style={styles.sub}>
                남은 거리 {formatDistance(remaining)} · {formatWalk(remaining / 1.1)}
              </Text>
              <Pressable style={[styles.button, styles.buttonGhost]} onPress={stopNavigation}>
                <Text style={[styles.buttonText, styles.buttonGhostText]}>안내 종료</Text>
              </Pressable>
            </View>
          )}

          {mode.kind === 'selected' && (
            <ToiletCard
              toilet={mode.toilet}
              meters={me ? distance(me, mode.toilet) : null}
              loading={routing}
              onClose={() => setMode({ kind: 'browse' })}
              onNavigate={() => startRoute(mode.toilet)}
            />
          )}

          {mode.kind === 'browse' && (
            <View style={styles.sheet}>
              {nearest.length > 0 ? (
                <>
                  <Pressable style={styles.button} disabled={routing} onPress={() => startRoute(nearest[0].t)}>
                    <Text style={styles.buttonText}>{routing ? '경로 찾는 중…' : `가장 가까운 화장실로 안내 (${formatDistance(nearest[0].d)})`}</Text>
                  </Pressable>
                  {nearest.map(({ t, d, open }) => (
                    <Pressable key={t.id} style={styles.row} onPress={() => setMode({ kind: 'selected', toilet: t })}>
                      <Text style={styles.rowName} numberOfLines={1}>
                        {t.name}
                      </Text>
                      <Text style={styles.rowMeta}>
                        {formatDistance(d)} · {OPEN_LABEL[open]}
                      </Text>
                    </Pressable>
                  ))}
                </>
              ) : (
                <Text style={styles.sub}>{permission === 'granted' ? '내 위치를 찾는 중…' : '지도에서 화장실을 눌러 보세요'}</Text>
              )}
              <AdSlot />
              <Text style={styles.attr}>
                {MAP_ATTRIBUTION}
                {DATA_SOURCES.length ? ` · 데이터: ${DATA_SOURCES.join(', ')}` : ''}
              </Text>
            </View>
          )}
        </SafeAreaView>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12 },
  titleBar: { marginTop: 8, alignSelf: 'flex-start', backgroundColor: '#ffffffee', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  title: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  sample: { fontSize: 12, color: '#b45309', marginTop: 2 },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 12, paddingBottom: 8 },
  sheet: { backgroundColor: '#ffffff', borderRadius: 16, padding: 14, gap: 8, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, elevation: 6 },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  sub: { fontSize: 14, color: '#475569' },
  button: { backgroundColor: '#2563eb', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  buttonGhost: { backgroundColor: '#f1f5f9' },
  buttonGhostText: { color: '#0f172a' },
  row: { paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e2e8f0' },
  rowName: { fontSize: 15, color: '#0f172a', fontWeight: '600' },
  rowMeta: { fontSize: 13, color: '#64748b' },
  error: { backgroundColor: '#fef2f2', color: '#b91c1c', padding: 10, borderRadius: 10, marginBottom: 8 },
  attr: { fontSize: 10, color: '#94a3b8' },
});
