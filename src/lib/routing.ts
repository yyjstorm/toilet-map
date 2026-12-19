import { ROUTER_URL } from '../config';
import type { LatLng } from './geo';

export type RouteStep = {
  text: string; // 한국어 안내 문장
  icon: string; // 화살표 기호
  distance: number; // 이 단계에서 걷는 거리(m)
  location: LatLng; // 이 안내를 해야 하는 지점(교차로 등)
};

export type WalkRoute = {
  distance: number;
  duration: number;
  line: [number, number][]; // [lng, lat]
  steps: RouteStep[];
};

const MOD: Record<string, { say: string; icon: string }> = {
  left: { say: '좌회전하세요', icon: '←' },
  right: { say: '우회전하세요', icon: '→' },
  'slight left': { say: '왼쪽 방향으로 가세요', icon: '↖' },
  'slight right': { say: '오른쪽 방향으로 가세요', icon: '↗' },
  'sharp left': { say: '왼쪽으로 크게 꺾어 가세요', icon: '↙' },
  'sharp right': { say: '오른쪽으로 크게 꺾어 가세요', icon: '↘' },
  straight: { say: '직진하세요', icon: '↑' },
  uturn: { say: '뒤로 돌아 가세요', icon: '↓' },
};

const BEARING = ['북쪽', '북동쪽', '동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽'];

type OsrmStep = {
  distance: number;
  name: string;
  maneuver: { type: string; modifier?: string; location: [number, number]; bearing_after: number };
};

function toKorean(s: OsrmStep, isLast: boolean): { text: string; icon: string } {
  const road = s.name ? `${s.name} 쪽으로 ` : '';
  const m = MOD[s.maneuver.modifier ?? 'straight'] ?? MOD.straight;
  switch (s.maneuver.type) {
    case 'depart':
      return { text: `${BEARING[Math.round(s.maneuver.bearing_after / 45) % 8]}으로 ${road}출발하세요`, icon: '●' };
    case 'arrive':
      return { text: isLast ? '화장실에 도착했어요' : '경유지에 도착했어요', icon: '🚻' };
    case 'roundabout':
    case 'rotary':
      return { text: `원형 교차로에서 ${road}나가세요`, icon: '⟳' };
    case 'continue':
    case 'new name':
      return { text: `${road}계속 직진하세요`, icon: '↑' };
    case 'end of road':
    case 'fork':
    case 'turn':
    default:
      return { text: `${road}${m.say}`, icon: m.icon };
  }
}

/**
 * 출발지 → 화장실 도보 경로. 위치는 길찾기 요청에만 쓰고 앱은 어디에도 저장하지 않습니다.
 */
export async function findWalkRoute(from: LatLng, to: LatLng, signal?: AbortSignal): Promise<WalkRoute> {
  const url =
    `${ROUTER_URL}/${from.lng.toFixed(6)},${from.lat.toFixed(6)};${to.lng.toFixed(6)},${to.lat.toFixed(6)}` +
    '?overview=full&geometries=geojson&steps=true';
  const res = await fetch(url, { signal, headers: { 'User-Agent': 'toilet-map-app/0.1' } });
  if (!res.ok) throw new Error(`길찾기 서버 오류 (${res.status})`);
  const json = await res.json();
  const r = json.routes?.[0];
  if (!r) throw new Error('도보 경로를 찾지 못했어요');
  const raw: OsrmStep[] = r.legs[0].steps;
  const steps: RouteStep[] = raw.map((s, i) => {
    const k = toKorean(s, i === raw.length - 1);
    return {
      ...k,
      distance: s.distance,
      location: { lng: s.maneuver.location[0], lat: s.maneuver.location[1] },
    };
  });
  return { distance: r.distance, duration: r.duration, line: r.geometry.coordinates, steps };
}
