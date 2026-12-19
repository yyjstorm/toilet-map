import type { StyleSpecification } from '@maplibre/maplibre-react-native';
import { MAP_STYLE_URL } from '../config';

/**
 * OpenFreeMap 기본 스타일은 라벨을 "영문 + 한글" 로 보여줍니다.
 * 한국 사용자용으로 한글 이름(name:ko)을 우선 표시하도록 라벨 식을 바꿉니다.
 */
export async function loadKoreanStyle(): Promise<StyleSpecification | string> {
  try {
    const style = (await fetch(MAP_STYLE_URL).then((r) => r.json())) as StyleSpecification;
    for (const layer of style.layers) {
      const layout = (layer as { layout?: Record<string, unknown> }).layout;
      if (layout && 'text-field' in layout && JSON.stringify(layout['text-field']).includes('name')) {
        layout['text-field'] = ['coalesce', ['get', 'name:ko'], ['get', 'name'], ['get', 'name_en']];
      }
    }
    return style;
  } catch {
    return MAP_STYLE_URL; // 실패하면 원래 스타일 주소를 그대로 사용
  }
}
