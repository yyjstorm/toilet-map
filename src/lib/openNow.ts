/**
 * 공공데이터의 '개방시간' 문자열로 지금 사용 가능한지 추정합니다.
 * 표기 예: "24시간", "상시", "정시"(+개방시간상세 "09:00~18:00"), "09:00~18:00", "05:30-24:00"
 * 판단할 수 없으면 'unknown' 을 돌려줍니다.
 */
export type OpenState = 'open' | 'closed' | 'unknown';

export function openState(open: string, detail: string, now = new Date()): OpenState {
  const text = `${open} ${detail}`;
  if (/24\s*시간|상시|24\/7|연중무휴/.test(text) && !/\d{1,2}:\d{2}/.test(detail)) return 'open';
  const m = text.match(/(\d{1,2}):(\d{2})\s*[~\-–]\s*(\d{1,2}):(\d{2})/);
  if (!m) return /24\s*시간|상시|24\/7/.test(text) ? 'open' : 'unknown';
  const start = +m[1] * 60 + +m[2];
  let end = +m[3] * 60 + +m[4];
  if (end === start) return 'open';
  const cur = now.getHours() * 60 + now.getMinutes();
  if (end < start) end += 24 * 60; // 자정을 넘기는 경우 (예: 05:30~01:00)
  const c = cur < start ? cur + 24 * 60 : cur;
  return c >= start && c < end ? 'open' : 'closed';
}

export const OPEN_LABEL: Record<OpenState, string> = { open: '지금 이용 가능', closed: '개방시간 아님', unknown: '개방시간 확인 필요' };
