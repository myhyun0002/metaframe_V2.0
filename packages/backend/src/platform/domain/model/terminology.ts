/**
 * 용어 레지스트리 1건의 순수 도메인 표현 + 키 규약·해석 헬퍼 — 사용자 표시 라벨의 단일 출처.
 *
 * 무엇: DB(terminologies 테이블) 한 행 = (category, name, locale) → value(표시 라벨). 메뉴·컬럼·버튼의
 *       inline 라벨을 떼어내 한 곳에서 관리하는 키-값 단위.
 * 역할: 키 규약 `{category}.{name}` 을 여기 한 곳에서 조립하고, 용어 맵에서 라벨을 해석한다(메모리 머지).
 * 운영: 메타 엔드포인트가 캐시 미스 때 용어 맵을 받아 라벨을 채운다(라벨 baked-in). 미등록 키는 화면에
 *       ⚠ 마커로 드러나 빌더가 바로 등록하도록 유도한다 — 데이터 쿼리(resource_url)와는 무관하다.
 */

/** 용어 카테고리 — 키 앞부분. 메뉴 이름·컬럼 헤더·버튼 문구(향후 공통코드 등 확장). */
export type TermCategory = 'menu' | 'label' | 'button';

/** 표시 언어 기본값(고정 제약). locale 전환은 지금 불필요 — 데이터 모델 축만 둔다. */
export const DEFAULT_LOCALE = 'ko-KR';

export interface Terminology {
  // 키 앞부분 — 무엇의 라벨인지(메뉴/컬럼/버튼).
  category: TermCategory;
  // 키 뒷부분 — 메뉴/버튼의 stable name 또는 컬럼의 데이터 필드명.
  name: string;
  // 표시 언어(기본 ko-KR).
  locale: string;
  // 사람이 보는 표시 라벨.
  value: string;
}

/** 해석용 용어 맵 — `{category}.{name}` → 표시 라벨(한 locale 분). JSON 직렬화 가능하게 평문 객체. */
export type TermMap = Record<string, string>;

/** 키 규약 `{category}.{name}` 조립 — 키를 만드는 단 한 곳. */
export function termKey(category: TermCategory, name: string): string {
  return `${category}.${name}`;
}

/** 같은 locale 의 용어 목록을 `{category}.{name}`→value 맵으로 만든다. */
export function buildTermMap(terms: Terminology[]): TermMap {
  const map: TermMap = {};
  for (const term of terms) {
    map[termKey(term.category, term.name)] = term.value;
  }
  return map;
}

/**
 * 용어 맵에서 완성된 키로 라벨을 해석한다 — 메모리 머지의 핵심 단위.
 * 등록된 키면 그 값을, 미등록이면 ⚠ 마커(키 노출)와 missing=true 를 돌려준다(빈 문자열·침묵 금지).
 */
export function resolveTermKey(map: TermMap, key: string): { text: string; missing: boolean } {
  const value = map[key];
  if (value === undefined) {
    return { text: `⚠${key}`, missing: true };
  }
  return { text: value, missing: false };
}

/** category+name 관례 키(`{category}.{name}`)로 라벨을 해석한다 — resolveTermKey 의 관례 키 단축. */
export function resolveTerm(
  map: TermMap,
  category: TermCategory,
  name: string,
): { text: string; missing: boolean } {
  return resolveTermKey(map, termKey(category, name));
}
