/**
 * 로그인·쓰기 인증의 순수 로직 — 부수효과 0 이라 DOM·네트워크 없이 단위 테스트한다(.mjs).
 *
 * 역할: ① 로그인 폼 빈 입력 검증 ② 로그인 실패 응답(HTTP 상태)을 안내 문구 키로 매핑(§7.6)
 *       ③ 쓰기 요청에만 CSRF 토큰 헤더를 얹는 규칙. 실제 문구(messages)·fetch 는 호출측이 더한다 —
 *       이 모듈은 메시지 단일 출처(messages.ts)에 의존하지 않도록 키만 돌려준다(테스트 격리).
 */

/** 로그인 입력 한 쌍 — 화면이 폼에서 모아 넘긴다. */
export interface LoginValues {
  loginId: string;
  password: string;
}

/** 로그인 실패 안내의 종류 — 화면이 이 키로 messages.login.errors 에서 문구를 고른다. */
export type LoginErrorKey = 'required' | 'invalid' | 'locked' | 'network';

/** 빈 입력 검증 — 아이디·비밀번호 둘 다 있어야 제출한다. 비면 'required', 아니면 통과(null). */
export function loginRequiredError(values: LoginValues): LoginErrorKey | null {
  if (!values.loginId.trim() || !values.password) return 'required';
  return null;
}

/**
 * 로그인 실패 응답을 안내 문구 키로 매핑한다 — 423=잠금(남은 시간은 서버 문구), 401=단일 실패(계정
 * 존재 비노출), 그 외(0=연결 실패·5xx 등)=연결 안내. 화면은 'locked' 일 때 서버 문구를 우선 보인다.
 */
export function loginFailureKey(status: number): LoginErrorKey {
  if (status === 423) return 'locked';
  if (status === 401) return 'invalid';
  return 'network';
}

// 상태를 바꾸는 메서드만 CSRF 토큰을 동봉한다(읽기는 0 — OWALP safe method).
const WRITE_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

/**
 * 쓰기 요청에 얹을 CSRF 헤더를 만든다 — 쓰기(POST/PATCH/PUT/DELETE)이고 토큰이 있을 때만
 * X-CSRF-Token 한 칸을 돌려주고, 읽기거나 토큰이 없으면 빈 객체(헤더 0). 쓰기 클라이언트 단일 지점이 쓴다.
 */
export function csrfHeaders(method: string, token: string): Record<string, string> {
  if (token && WRITE_METHODS.has(method.toUpperCase())) return { 'X-CSRF-Token': token };
  return {};
}
