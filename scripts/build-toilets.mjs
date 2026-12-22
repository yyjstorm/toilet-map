#!/usr/bin/env node
/**
 * 공공 화장실 원본 데이터(CSV / OSM GeoJSON)를 앱이 쓰는 assets/toilets.json 으로 변환합니다.
 *
 * 사용법:
 *   node scripts/build-toilets.mjs --csv <전국공중화장실표준데이터.csv> [--csv <다른.csv>...]
 *                                  [--osm <osm-toilets.geojson>] [--out assets/toilets.json]
 *
 * - CSV 인코딩(UTF-8 / CP949)은 자동으로 판별합니다.
 * - 위도·경도 열이 없거나 비어 있는 행은 기본적으로 건너뜁니다.
 *   JUSO_KEY 환경변수(도로명주소 좌표제공 API 승인키, 무료)를 주면 주소로 좌표를 찾아 채웁니다.
 * - 같은 위치(약 15m 이내)·비슷한 이름의 중복은 공공데이터를 우선해 하나로 합칩니다.
 */
import fs from 'node:fs';
import path from 'node:path';
import proj4 from 'proj4';

// ---------- 인자 ----------
const args = process.argv.slice(2);
const csvFiles = [];
let osmFile = null;
let outFile = 'assets/toilets.json';
let sample = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--csv') csvFiles.push(args[++i]);
  else if (args[i] === '--osm') osmFile = args[++i];
  else if (args[i] === '--out') outFile = args[++i];
  else if (args[i] === '--sample') sample = true;
}
if (!csvFiles.length && !osmFile) {
  console.error('사용법: node scripts/build-toilets.mjs --csv <파일.csv> [--osm <파일.geojson>] [--out assets/toilets.json]');
  process.exit(1);
}

// ---------- CSV ----------
function decode(buf) {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.subarray(3).toString('utf8');
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buf);
  // UTF-8 로 풀었을 때 깨진 문자(U+FFFD)가 많으면 CP949(EUC-KR) 로 판단
  const bad = (utf8.match(/\uFFFD/g) || []).length;
  return bad > 10 ? new TextDecoder('euc-kr').decode(buf) : utf8;
}

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const norm = (s) => String(s).replace(/[\s\-_()·.]/g, '').toLowerCase();

// 표준데이터·지자체 파일마다 열 이름이 조금씩 달라서 후보를 여러 개 둡니다.
const COLS = {
  name: ['화장실명'],
  kind: ['구분명', '구분'],
  roadAddr: ['소재지도로명주소', '도로명주소'],
  jibunAddr: ['소재지지번주소', '지번주소'],
  lat: ['wgs84위도', '위도', 'y좌표', 'lat'],
  lng: ['wgs84경도', '경도', 'x좌표', 'lng', 'lon'],
  openTime: ['개방시간'],
  openTimeDetail: ['개방시간상세'],
  manager: ['관리기관명'],
  phone: ['전화번호'],
  maleToilet: ['남성용대변기수'],
  maleUrinal: ['남성용소변기수'],
  maleDisabled: ['남성용장애인용대변기수'],
  femaleToilet: ['여성용대변기수'],
  femaleDisabled: ['여성용장애인용대변기수'],
  emergencyBell: ['비상벨설치여부', '비상벨설치유형'],
  cctv: ['화장실입구cctv설치유무'],
  diaper: ['기저귀교환대유무', '기저귀교환대장소'],
  baseDate: ['데이터기준일자'],
};

function columnIndex(header) {
  const h = header.map(norm);
  const idx = {};
  for (const [key, cands] of Object.entries(COLS)) {
    idx[key] = -1;
    for (const c of cands) {
      const j = h.indexOf(norm(c));
      if (j >= 0) { idx[key] = j; break; }
    }
  }
  return idx;
}

const num = (v) => {
  const n = parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) ? n : 0;
};
// 값이 비어 있으면 null(정보 없음), '없음/N' 이면 false, 그 밖의 값(Y, 설치 장소 등)은 true
const yes = (v) => {
  const s = String(v ?? '').trim();
  if (!s) return null;
  return !/^(n|no|무|없음|미설치|x|0|false)$/i.test(s);
};
const inKorea = (lat, lng) => lat > 32.5 && lat < 39.5 && lng > 124 && lng < 132.5;

// ---------- 주소 → 좌표 (선택) ----------
// 도로명주소 좌표제공 API(무료)는 UTM-K(EPSG:5179) 좌표를 돌려줍니다.
proj4.defs('EPSG:5179', '+proj=tmerc +lat_0=38 +lon_0=127.5 +k=0.9996 +x_0=1000000 +y_0=2000000 +ellps=GRS80 +units=m +no_defs');
const JUSO_KEY = process.env.JUSO_KEY;
const COORD_KEY = process.env.JUSO_COORD_KEY;
async function geocode(addr) {
  if (!JUSO_KEY || !COORD_KEY || !addr) return null;
  const q = new URLSearchParams({ confmKey: JUSO_KEY, keyword: addr, resultType: 'json', countPerPage: '1', currentPage: '1' });
  const r = await fetch(`https://business.juso.go.kr/addrlink/addrLinkApi.do?${q}`).then((x) => x.json()).catch(() => null);
  const j = r?.results?.juso?.[0];
  if (!j) return null;
  const q2 = new URLSearchParams({
    confmKey: COORD_KEY, admCd: j.admCd, rnMgtSn: j.rnMgtSn, udrtYn: j.udrtYn,
    buldMnnm: j.buldMnnm, buldSlno: j.buldSlno, resultType: 'json',
  });
  const c = await fetch(`https://business.juso.go.kr/addrlink/addrCoordApi.do?${q2}`).then((x) => x.json()).catch(() => null);
  const p = c?.results?.juso?.[0];
  if (!p?.entX) return null;
  const [lng, lat] = proj4('EPSG:5179', 'WGS84', [Number(p.entX), Number(p.entY)]);
  return { lat, lng };
}

// ---------- 변환 ----------
const out = [];
let skipped = 0, geocoded = 0, dupes = 0;
const seenPub = new Set();

for (const file of csvFiles) {
  const rows = parseCsv(decode(fs.readFileSync(file)));
  const idx = columnIndex(rows[0]);
  if (idx.name < 0) {
    console.error(`[${file}] '화장실명' 열을 찾지 못했습니다. 첫 줄: ${rows[0].join(',')}`);
    process.exit(1);
  }
  const get = (r, k) => (idx[k] >= 0 ? (r[idx[k]] ?? '').trim() : '');
  for (const r of rows.slice(1)) {
    let lat = parseFloat(get(r, 'lat'));
    let lng = parseFloat(get(r, 'lng'));
    if (!inKorea(lat, lng)) {
      const g = await geocode(get(r, 'roadAddr') || get(r, 'jibunAddr'));
      if (g && inKorea(g.lat, g.lng)) { lat = g.lat; lng = g.lng; geocoded++; }
      else { skipped++; continue; }
    }
    const dupKey = `${get(r, 'name')}|${lat.toFixed(6)}|${lng.toFixed(6)}`;
    if (seenPub.has(dupKey)) { dupes++; continue; }
    seenPub.add(dupKey);
    out.push({
      id: `pub-${out.length}`,
      src: 'public',
      name: get(r, 'name'),
      kind: get(r, 'kind'),
      addr: get(r, 'roadAddr') || get(r, 'jibunAddr'),
      lat: +lat.toFixed(6),
      lng: +lng.toFixed(6),
      open: get(r, 'openTime'),
      openDetail: get(r, 'openTimeDetail'),
      manager: get(r, 'manager'),
      phone: get(r, 'phone'),
      male: num(get(r, 'maleToilet')) + num(get(r, 'maleUrinal')),
      female: num(get(r, 'femaleToilet')),
      disabled: num(get(r, 'maleDisabled')) + num(get(r, 'femaleDisabled')) > 0,
      bell: yes(get(r, 'emergencyBell')),
      cctv: yes(get(r, 'cctv')),
      diaper: yes(get(r, 'diaper')),
      baseDate: get(r, 'baseDate'),
    });
  }
  console.log(`[${path.basename(file)}] ${rows.length - 1}행 읽음`);
}

if (osmFile) {
  const gj = JSON.parse(fs.readFileSync(osmFile, 'utf8'));
  const R = 6371000;
  const near = (a, b) => {
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLng = ((b.lng - a.lng) * Math.PI) / 180 * Math.cos((a.lat * Math.PI) / 180);
    return Math.sqrt(dLat * dLat + dLng * dLng) * R < 15;
  };
  // 간단한 격자 색인으로 중복 검사
  const grid = new Map();
  const key = (lat, lng) => `${Math.round(lat * 1000)}:${Math.round(lng * 1000)}`;
  for (const t of out) {
    const k = key(t.lat, t.lng);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(t);
  }
  let added = 0;
  for (const f of gj.features ?? []) {
    if (f.geometry?.type !== 'Point') continue;
    const [lng, lat] = f.geometry.coordinates;
    const p = f.properties ?? {};
    if (p.access && ['private', 'no'].includes(p.access)) continue;
    const t = { lat, lng };
    const dup = (grid.get(key(lat, lng)) ?? []).some((o) => near(o, t));
    if (dup) continue;
    out.push({
      id: `osm-${p['@id'] ?? p.id ?? added}`,
      src: 'osm',
      name: p['name:ko'] || p.name || '화장실',
      kind: p.access === 'customers' ? '고객용' : '',
      addr: [p['addr:city'], p['addr:street'], p['addr:housenumber']].filter(Boolean).join(' '),
      lat: +lat.toFixed(6),
      lng: +lng.toFixed(6),
      open: p.opening_hours === '24/7' ? '24시간' : p.opening_hours ?? '',
      openDetail: '',
      manager: p.operator ?? '',
      phone: '',
      male: 0,
      female: 0,
      disabled: p.wheelchair === 'yes',
      bell: false,
      cctv: false,
      diaper: p.changing_table === 'yes',
      baseDate: '',
    });
    added++;
  }
  console.log(`[OSM] ${added}곳 추가 (중복 제외)`);
}

// 앱 용량을 줄이기 위해 열 배열(columnar) 형태로 저장
const fields = Object.keys(out[0] ?? { id: 0 });
const payload = {
  generatedAt: new Date().toISOString(),
  sample,
  sources: [
    ...(csvFiles.length ? ['행정안전부 전국공중화장실표준데이터 (공공데이터포털)'] : []),
    ...(osmFile ? ['© OpenStreetMap contributors (ODbL)'] : []),
  ],
  fields,
  rows: out.map((t) => fields.map((f) => t[f])),
};
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(payload));
// 웹사이트(docs/)도 같은 데이터를 쓰도록 복사
if (fs.existsSync('docs')) fs.writeFileSync('docs/toilets.json', JSON.stringify(payload));
console.log(`완료: ${out.length}곳 → ${outFile} (좌표 없어 제외 ${skipped}곳, 같은 이름·좌표 중복 제외 ${dupes}곳, 주소로 좌표 보완 ${geocoded}곳)`);
