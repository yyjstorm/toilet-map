/**
 * 지도·길찾기 서버 설정. 모두 사용료·API 키가 없는 오픈소스/무료 서비스입니다.
 *
 * MAP_STYLE_URL: OpenFreeMap (OpenStreetMap 기반 벡터 지도, 무료·키 없음·상업 이용 가능).
 *   출시 후 트래픽이 커지거나 안정성이 필요하면 OpenFreeMap 을 직접 호스팅하거나
 *   Protomaps PMTiles 파일을 내 서버/스토리지에 올려 쓰면 됩니다(역시 무료 소프트웨어).
 *
 * ROUTER_URL: OSRM 호환 도보 길찾기 서버.
 *   개발 중에는 FOSSGIS 공개 서버(routing.openstreetmap.de, 초당 1회 제한, 대량 사용 금지)를 씁니다.
 *   출시 전에는 OSRM 또는 GraphHopper 를 한국 OSM 데이터로 직접 띄운 서버 주소로 바꿔야 합니다.
 *   (docs/ 의 안내 참고. 서버는 위치 로그를 남기지 않도록 설정하세요.)
 */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
export const ROUTER_URL = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot';

/** 지도 화면에 항상 보여야 하는 출처 표기 (OSM·OpenFreeMap·공공데이터 조건) */
export const MAP_ATTRIBUTION = '© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors';

/** 길안내 중 다음 안내 지점에 이만큼(m) 가까워지면 다음 단계로 넘어갑니다. */
export const STEP_ARRIVE_METERS = 15;
/** 경로에서 이만큼(m) 벗어나면 경로를 다시 찾습니다. */
export const OFF_ROUTE_METERS = 40;
/** 목적지에 이만큼(m) 가까워지면 도착으로 봅니다. */
export const DESTINATION_METERS = 12;
