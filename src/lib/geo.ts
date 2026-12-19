export type LatLng = { lat: number; lng: number };
const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

export function distance(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** 점 p 에서 선분 a-b 까지의 거리(m). 짧은 거리라 평면 근사로 충분합니다. */
function distToSegment(p: LatLng, a: LatLng, b: LatLng): number {
  const k = Math.cos(rad(p.lat));
  const ax = (a.lng - p.lng) * k, ay = a.lat - p.lat;
  const bx = (b.lng - p.lng) * k, by = b.lat - p.lat;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  const x = ax + t * dx, y = ay + t * dy;
  return rad(Math.sqrt(x * x + y * y)) * R;
}

/** 위치가 경로선(lng,lat 배열)에서 얼마나 떨어졌는지 */
export function distanceToLine(p: LatLng, line: [number, number][]): number {
  let min = Infinity;
  for (let i = 1; i < line.length; i++) {
    const d = distToSegment(p, { lng: line[i - 1][0], lat: line[i - 1][1] }, { lng: line[i][0], lat: line[i][1] });
    if (d < min) min = d;
  }
  return min;
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m / 5) * 5}m`;
  return `${(m / 1000).toFixed(1)}km`;
}

/** 도보 시간: 서버 값이 없을 때 분속 67m(시속 4km) 기준 */
export function formatWalk(seconds: number): string {
  const min = Math.max(1, Math.round(seconds / 60));
  return min < 60 ? `도보 ${min}분` : `도보 ${Math.floor(min / 60)}시간 ${min % 60}분`;
}
