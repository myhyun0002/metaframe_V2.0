import type { SearchFilter } from './columns';

/**
 * 검색 초기값(searchInitVal) 합성 규칙 — 화면 진입 시 검색폼·서버 조회에 적용할 기본 검색값을 만든다(순수 함수).
 *
 * 역할: SearchFilter.initValue 하나에서 RSC 조회·자식 초기 쿼리·검색폼 리셋·칸 비우기 4 경로의 값을 파생한다
 *  (값을 여러 곳에 흩지 않는 단일 출처). 우선순위는 "URL 권위 > initValue": URL 에 그 키가 있으면(빈 `?key=`
 *  포함) URL 이 이기고, 키가 없을 때만 initValue 가 기본값이 된다 — URL 공유·뒤로가기와 충돌하지 않게.
 * 운영: 다중 키 필터(between 류 _gte/_lte)는 단일 문자열 initValue 를 하한 키(keys[0])에만 적용한다.
 *  빈/null initValue 는 적용하지 않는다(기존처럼 빈 검색). 필터 값 채택 규칙(trim 후 truthy 만)은 서버
 *  조회 경로(grid-screen collectFilters)와 같게 유지한다.
 */

/** URL 키가 검색 권위로 살아 있는지와 무관하게, initValue 가 "유효한 기본값"인지(비null·비빈). */
function hasInit(filter: SearchFilter): boolean {
  return filter.initValue !== null && filter.initValue !== '';
}

/** searchParams 한 칸의 단일 문자열(배열이면 첫 값). 키 부재면 undefined — "URL 에 키 있음"의 판별 기준. */
function urlValue(raw: string | string[] | undefined): string | undefined {
  if (raw === undefined) return undefined;
  return Array.isArray(raw) ? raw[0] : raw;
}

/**
 * 자식(master-detail) 초기 쿼리·시드용 — initValue 가 유효한 필터의 하한 키(keys[0])에 그 값을 채운 맵.
 * URL 을 쓰지 않는 클라이언트 쿼리 경로라 우선순위 합성 없이 메타 기본값만 만든다(URL 권위는 마스터 전용).
 */
export function initialFilterValues(filters: SearchFilter[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of filters) {
    if (hasInit(f)) out[f.keys[0]] = f.initValue!;
  }
  return out;
}

/**
 * RSC 서버 조회용 필터 합성 — 각 URL 키마다 "URL 에 있으면 URL 값, 없으면(하한 키 한정) initValue"를 고르고,
 * trim 후 빈 값은 필터에서 뺀다(명시 빈 `?key=` 는 "필터 없음"으로 — initValue 로 되살아나지 않게).
 */
export function mergeInitValues(
  urlParams: Record<string, string | string[] | undefined>,
  filters: SearchFilter[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of filters) {
    f.keys.forEach((key, idx) => {
      const fromUrl = urlValue(urlParams[key]);
      // URL 키 존재(빈 포함)=URL 권위. 부재일 때만 하한 키(keys[0])에 initValue.
      const raw = fromUrl !== undefined ? fromUrl : idx === 0 && hasInit(f) ? f.initValue! : undefined;
      const value = raw?.trim();
      if (value) out[key] = value;
    });
  }
  return out;
}

/** 검색폼 [리셋] patch — 화면 기본 복귀: initValue 있는 하한 키는 그 값으로, 그 외 키는 null(키 제거). */
export function resetPatch(filters: SearchFilter[]): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const f of filters) {
    f.keys.forEach((key, idx) => {
      out[key] = idx === 0 && hasInit(f) ? f.initValue! : null;
    });
  }
  return out;
}

/**
 * 사용자가 한 검색칸을 비웠을 때의 patch 값 — initValue 가 있는 하한 키면 ''(명시 빈: URL 에 `?key=` 로 남겨
 * initValue 가 되살아나지 않게), 없으면 null(키 제거 — 기존 동작). 자식(URL 없음) 경로에선 둘 다 "필터 없음".
 */
export function clearedPatchValue(filter: SearchFilter, key: string): string | null {
  return key === filter.keys[0] && hasInit(filter) ? '' : null;
}
