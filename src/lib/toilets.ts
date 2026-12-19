import raw from '../../assets/toilets.json';

export type Toilet = {
  id: string;
  src: 'public' | 'osm';
  name: string;
  kind: string;
  addr: string;
  lat: number;
  lng: number;
  open: string;
  openDetail: string;
  manager: string;
  phone: string;
  male: number;
  female: number;
  disabled: boolean;
  bell: boolean;
  cctv: boolean;
  diaper: boolean;
  baseDate: string;
};

type Payload = { generatedAt: string; sample: boolean; sources: string[]; fields: string[]; rows: unknown[][] };
const data = raw as unknown as Payload;

export const TOILETS: Toilet[] = data.rows.map((r) => {
  const o: Record<string, unknown> = {};
  data.fields.forEach((f, i) => (o[f] = r[i]));
  return o as Toilet;
});
export const DATA_IS_SAMPLE = data.sample;
export const DATA_SOURCES = data.sources;
export const DATA_GENERATED_AT = data.generatedAt;

/** 지도에 넣을 GeoJSON (MapLibre 가 클러스터링·렌더링) */
export const TOILETS_GEOJSON: GeoJSON.FeatureCollection<GeoJSON.Point> = {
  type: 'FeatureCollection',
  features: TOILETS.map((t, i) => ({
    type: 'Feature',
    id: i,
    geometry: { type: 'Point', coordinates: [t.lng, t.lat] },
    properties: { idx: i, name: t.name, open24: /24시간|상시|24:00~24:00|00:00~24:00/.test(t.open) ? 1 : 0 },
  })),
};
