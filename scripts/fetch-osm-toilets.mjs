#!/usr/bin/env node
/**
 * OpenStreetMap 에 등록된 한국의 화장실(amenity=toilets)을 Overpass API 로 받아 GeoJSON 으로 저장합니다.
 * 상가·역사 안 화장실처럼 공공데이터에 없는 곳을 보완하는 용도입니다.
 *
 *   node scripts/fetch-osm-toilets.mjs [data/osm-toilets.geojson]
 *
 * 라이선스: ODbL. 앱에 "© OpenStreetMap contributors" 표기가 필요하고,
 * 이 데이터를 고쳐서 다시 배포하면 같은 ODbL 로 공개해야 합니다(앱 화면 자체는 해당 없음).
 * Overpass 공용 서버는 가끔 혼잡하니, 실패하면 몇 분 뒤 다시 실행하세요. 배포할 앱에서 직접 호출하지 말고
 * 이렇게 미리 받아 앱에 넣는 방식으로 쓰세요.
 */
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] ?? 'data/osm-toilets.geojson';
const query = `
[out:json][timeout:180];
area["ISO3166-1"="KR"][admin_level=2]->.kr;
(
  node["amenity"="toilets"](area.kr);
  way["amenity"="toilets"](area.kr);
  node["toilets"="yes"]["access"!="private"](area.kr);
);
out center tags;`;

const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'toilet-map-data-builder/1.0' },
  body: new URLSearchParams({ data: query }),
});
if (!res.ok) {
  console.error(`Overpass 오류 ${res.status}: ${await res.text()}`);
  process.exit(1);
}
const json = await res.json();
const features = json.elements
  .map((e) => {
    const lat = e.lat ?? e.center?.lat;
    const lon = e.lon ?? e.center?.lon;
    if (lat == null) return null;
    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: { '@id': `${e.type}/${e.id}`, ...e.tags },
    };
  })
  .filter(Boolean);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ type: 'FeatureCollection', features }));
console.log(`OSM 화장실 ${features.length}곳 → ${out}`);
