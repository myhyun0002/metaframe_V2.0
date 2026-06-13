/**
 * 셀 버튼 액션 레지스트리 — 그리드 셀에 박힌 버튼(button 필드타입)의 클릭 동작을 분기 없이 키→핸들러 맵으로
 * 등록·디스패치한다(순수·부수효과 없음·React 의존 0).
 *
 * 역할: 행 단위 동작(예: 역할 행의 [담당 계정] 버튼)을 메타로 표현하기 위한 확장점. 컬럼 메타의 gridFormat 이
 *       `action:label` 을 싣고, 셀 값이 행 식별자(예: 역할 id)를 싣는다. button 필드타입이 클릭 시
 *       dispatchCellAction(action, value) 로 등록 핸들러를 부른다. 소비 서비스(L2)가 부팅 시 핸들러를
 *       register 한다 — registerOptionSource·registerButtonHandler 와 같은 등록형(L1 코드 수정 0).
 * 운영: 프로세스(브라우저) 메모리 상태다. 미등록 액션은 hasCellAction 으로 걸러 버튼을 비활성/안내할 수 있다.
 */

/** 셀 버튼 핸들러 — 셀 값(행 식별자)을 받아 동작한다(모달 열기·팝업 등). */
export type CellActionHandler = (value: string) => void;

const handlers = new Map<string, CellActionHandler>();

/** 셀 버튼 액션을 키로 등록한다 — 같은 키 재등록은 덮어쓴다(부팅 1회 등록 전제). */
export function registerCellAction(action: string, handler: CellActionHandler): void {
  handlers.set(action, handler);
}

/** 등록된 액션인지 — 버튼 활성/안내 판정용. */
export function hasCellAction(action: string): boolean {
  return handlers.has(action);
}

/** 등록 핸들러를 부른다 — 미등록이면 조용히 무시(버튼이 hasCellAction 으로 미리 가린다). */
export function dispatchCellAction(action: string, value: string): void {
  handlers.get(action)?.(value);
}

/** button 필드타입의 gridFormat 파싱 — `action:label`(라벨에 콜론 허용). 형식이 아니면 action 만·라벨은 빈값. */
export function parseButtonFormat(format: string | null | undefined): { action: string; label: string } {
  const raw = format ?? '';
  const idx = raw.indexOf(':');
  if (idx === -1) return { action: raw.trim(), label: '' };
  return { action: raw.slice(0, idx).trim(), label: raw.slice(idx + 1).trim() };
}
