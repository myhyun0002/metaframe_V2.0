/**
 * master-detail 분리 비율 → flex-grow(순수 모듈 — React·부수효과 없음, 단위 테스트 가능).
 *
 * 역할: 메뉴 메타 split_ratio(마스터 영역 백분율)를 마스터·상세 그룹의 flex-grow 값으로 바꾼다.
 *  좌우·상하 배치와 무관(flex-grow 비율). 미지정/범위 밖은 기본 50(5:5)으로 — 현행 동작 보존(비파괴).
 * 운영: 마스터 grow=비율, 상세 그룹 grow=100-비율을 섹션 수로 나눠 동률 분배(자식 간 분배는 기존 유지).
 *  한쪽이 0으로 사라지지 않게 1~99 로 clamp 한다.
 */

/** 마스터 영역 flex-grow — null/범위 밖은 기본 50, 1~99 로 clamp(한쪽이 사라지지 않게). */
export function masterGrow(splitRatio: number | null | undefined): number {
  const r = splitRatio == null || Number.isNaN(splitRatio) ? 50 : splitRatio;
  return Math.min(99, Math.max(1, Math.round(r)));
}

/** 상세 섹션 한 개의 flex-grow — (100-마스터비율)을 섹션 수로 나눈다(동률). 0개면 0. */
export function detailGrow(splitRatio: number | null | undefined, count: number): number {
  if (count <= 0) return 0;
  return (100 - masterGrow(splitRatio)) / count;
}
