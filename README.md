# 급할때 화장실 (시제품)

내 위치 근처의 공중·지하철·개방 화장실을 지도에 보여주고, 고른 화장실까지 도보 길안내를 하는 안드로이드·아이폰 공용 앱입니다.

- 앱: Expo(React Native) + MapLibre — 오픈소스, 사용료 없음
- 지도: OpenFreeMap (OpenStreetMap 기반, 무료·API 키 없음·상업 이용 가능)
- 길찾기: OSRM 도보 경로 (개발 중 FOSSGIS 공개 서버, 출시 전 자체 서버로 교체)
- 데이터: 행정안전부 전국공중화장실표준데이터(+ 선택: OpenStreetMap 화장실)

## 0. 웹사이트 (설치 없이 PC·폰 브라우저에서)

`docs/` 폴더가 그대로 웹사이트입니다(GitHub Pages로 공개). 지도·데이터·도보 길안내는 앱과 같고,
GPS가 없는 PC에서는 지도를 눌러 출발 위치를 정할 수 있습니다. 데이터를 바꾸면 `docs/toilets.json` 도 같이 갱신됩니다.
내 컴퓨터에서 보려면 `cd docs && python -m http.server 8787` 후 http://localhost:8787 을 여세요.

## 1. 앱 실행해 보기

MapLibre는 네이티브 모듈이라 **Expo Go 앱으로는 실행되지 않고**, 개발용 빌드가 필요합니다.

```bash
npm install
# 방법 A: 클라우드에서 빌드 (Mac 없이 아이폰도 가능, Expo 무료 계정 필요)
npx eas-cli@latest build --profile development --platform android   # 또는 ios
npx expo start --dev-client
# 방법 B: 내 컴퓨터에서 빌드 (Android Studio / Xcode 필요)
npx expo run:android
npx expo run:ios
```

## 2. 화장실 데이터 넣기

지금 `assets/toilets.json` 에는 **샘플 5곳**만 들어 있습니다(화면 위에 "샘플 데이터" 표시).

1. [공공데이터포털 전국공중화장실표준데이터](https://www.data.go.kr/data/15012892/standard.do)에서 CSV를 내려받습니다.
2. (선택) OSM 화장실도 합치려면 `npm run data:osm`
3. 변환:
   ```bash
   node scripts/build-toilets.mjs --csv ~/Downloads/전국공중화장실표준데이터.csv --osm data/osm-toilets.geojson
   ```
   - 인코딩(UTF-8/CP949) 자동 판별, 위도·경도 없는 행은 제외합니다.
   - 좌표가 빠진 행을 주소로 채우려면 [도로명주소 API](https://business.juso.go.kr) 무료 승인키 2개(검색 API, 좌표제공 API)를 받아
     `JUSO_KEY=... JUSO_COORD_KEY=... node scripts/build-toilets.mjs ...` 처럼 실행합니다.
4. 앱을 다시 빌드하면 반영됩니다. 데이터는 앱에 들어가므로 사용자 위치를 서버로 보내지 않고 가까운 화장실을 찾습니다.

## 3. 출시 전에 바꿔야 할 것

| 항목 | 지금 | 출시 전 |
|---|---|---|
| 길찾기 서버 (`src/config.ts` `ROUTER_URL`) | FOSSGIS 공개 서버 (초당 1회, 대량 사용 금지) | OSRM 또는 GraphHopper 자체 서버 (아래) |
| 지도 타일 (`MAP_STYLE_URL`) | OpenFreeMap 공용 서버 (무료, 보장 없음) | 그대로 써도 되지만 안정성 원하면 자체 호스팅 |
| 앱 ID (`app.json`) | `com.example.toiletmap` | 내 도메인 기반 ID |
| 데이터 | 샘플 | 공공데이터 변환본 |

### 도보 길찾기 서버 직접 띄우기 (OSRM, 무료 소프트웨어)

```bash
wget https://download.geofabrik.de/asia/south-korea-latest.osm.pbf
docker run -t -v "$PWD:/data" ghcr.io/project-osrm/osrm-backend osrm-extract -p /opt/foot.lua /data/south-korea-latest.osm.pbf
docker run -t -v "$PWD:/data" ghcr.io/project-osrm/osrm-backend osrm-partition /data/south-korea-latest.osrm
docker run -t -v "$PWD:/data" ghcr.io/project-osrm/osrm-backend osrm-customize /data/south-korea-latest.osrm
docker run -t -p 5000:5000 -v "$PWD:/data" ghcr.io/project-osrm/osrm-backend osrm-routed --algorithm mld /data/south-korea-latest.osrm
```

메모리 4GB 정도의 작은 서버(월 1~2만 원대 VPS)면 한국 도보 경로는 충분합니다. `ROUTER_URL` 을
`https://내서버/route/v1/foot` 로 바꾸고, 서버 접근 로그에 좌표가 남지 않게 설정하세요(위치정보법).

## 4. 출처 표기 (의무)

- 지도: `© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors` — 지도 화면에 항상 표시(구현됨)
- 공공데이터: 출처 "행정안전부" 표기 권장(구현됨)
- OSM 화장실 데이터를 쓰면 ODbL: 출처 표기, 데이터 자체를 수정해 재배포할 때 같은 라이선스로 공개

## 구조

```
App.tsx                      지도, 가까운 화장실 목록, 길안내 화면
src/config.ts                지도·길찾기 서버 주소, 길안내 기준 거리
src/lib/toilets.ts           화장실 데이터 로딩
src/lib/routing.ts           도보 경로 요청 + 한국어 안내 문장
src/lib/openNow.ts           개방시간 → 지금 이용 가능 여부
src/lib/mapStyle.ts          지도 라벨을 한글 우선으로
src/components/AdSlot.tsx    나중에 광고(AdMob) 넣을 자리
scripts/build-toilets.mjs    공공데이터 CSV → assets/toilets.json
scripts/fetch-osm-toilets.mjs OSM 화장실 받기
```
