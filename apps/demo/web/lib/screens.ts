import type { ScreenComponent } from '@metaframe/web/components/grid/grid-screen';
import { screenMap } from '@/lib/screen-map.generated';

/**
 * 커스텀 화면 해석기 — 메뉴 메타의 template(상대경로)를 screens/ 의 실제 화면 컴포넌트로 푼다.
 *
 * 역할: 내장 템플릿(grid 등)이 아닌 template 값은 screens/ 하위 파일 경로로 본다. 이 모듈이 codegen pageMap
 *       (screen-map.generated)에서 그 경로의 동적 importer 를 찾아 화면 컴포넌트를 돌려준다.
 * 운영: 경로 가드 위반(.. 등)·맵에 없는 경로(파일 없음)·default export 없음이면 null 을 돌려, 엔진이 친절 실패로
 *       안내하게 한다(빈 화면·크래시 대신, §7.6). 맵 키는 빌드타임 glob 결과라 닫혀 있어 경로 탈출은 원천 불가다.
 */

// 안전한 상대경로 형태(영숫자·/·_·-, .. 금지). 글자만으로 시작해 빈 문자열·선두 슬래시도 막는다.
const SAFE_SCREEN_PATH = /^[A-Za-z0-9][A-Za-z0-9/_-]*$/;

/** template 값이 screens/ 상대경로로 안전한지 검사한다(경로 탈출 차단). */
export function isSafeScreenPath(path: string): boolean {
  return SAFE_SCREEN_PATH.test(path) && !path.includes('..');
}

/** 상대경로 → 커스텀 화면 컴포넌트. 경로 위반·파일 없음·default export 없음이면 null. */
export async function loadCustomScreen(path: string): Promise<ScreenComponent | null> {
  if (!isSafeScreenPath(path)) return null;
  const importer = screenMap[path];
  if (!importer) return null;
  const mod = await importer();
  return typeof mod.default === 'function' ? mod.default : null;
}
