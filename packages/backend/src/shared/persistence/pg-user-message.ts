/**
 * PG(QueryFailedError) 실패를 사용자 안내 문구로 바꾸는 공유 헬퍼 — DB 거부를 raw 500 대신
 * "무슨 일·왜·이제 뭘"이 담긴 한국어 안내(4xx)로 보내는 단 한 곳.
 *
 * 무엇: 드라이버 에러의 SQLSTATE 코드를 보고 사용자 행동이 가능한 안내를 돌려준다. 아는 코드는
 *       맞춤 문구, 모르는 코드라도 사용자 입력·정의로 유발되는 계열(22 데이터·23 제약·42 정의)이면
 *       빈말 대신 DB 원인 한 줄을 싣는다(스택·쿼리 원문은 싣지 않는다).
 * 운영: DDL 게이트·엔티티 메타 bulk·제네릭 데이터 bulk 의 catch 가 호출해, 문구가 있으면
 *       BadRequestException 으로 바꿔 던진다. PG 사용자 에러가 아니면 null — 호출측이 원래 에러를
 *       다시 던진다(진짜 서버 결함은 500 유지).
 */

// SQLSTATE 별 안내 문구 — 새 코드 지원은 분기가 아니라 이 맵 한 줄 추가로 늘린다.
const MESSAGE_BY_CODE: Record<string, string> = {
  // not_null_violation — 값 누락(INSERT/UPDATE) 공통 문구. DDL 맥락은 호출측 overrides 가 덮는다.
  '23502':
    "'NULL 비허용' 컬럼에 빈 값이 들어갔어요. 그 칸의 값을 채우거나, 컬럼의 'NULL 허용'을 켠 뒤 다시 시도해 주세요.",
  // unique_violation
  '23505': '이미 같은 값이 있어요(중복 불가). 겹친 값을 고친 뒤 다시 저장해 주세요.',
  // foreign_key_violation
  '23503': '다른 데이터가 참조하는 값이에요. 참조하는 쪽을 먼저 정리한 뒤 다시 시도해 주세요.',
  // string_data_right_truncation — varchar 길이 초과
  '22001': '값이 컬럼 길이 제한보다 길어요. 값을 줄이거나 컬럼 길이를 늘린 뒤 다시 시도해 주세요.',
  // invalid_text_representation — 숫자/날짜 칸에 형식이 안 맞는 값
  '22P02': '값 형식이 그 컬럼의 값 종류와 맞지 않아요. 숫자·날짜 형식에 맞게 고친 뒤 다시 시도해 주세요.',
};

// 사용자 입력·정의로 유발되는 SQLSTATE 계열 — 22=데이터 형식, 23=제약 위반, 42=정의 불일치.
const USER_ERROR_CLASSES = /^(22|23|42)/;

/** 에러에서 PG SQLSTATE 코드를 꺼낸다 — 5자리 코드 꼴이 아니면 null(PG 에러 아님). */
export function pgErrorCode(error: unknown): string | null {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? code : null;
}

/**
 * 에러 → 사용자 안내 문구. PG 사용자 유발 에러가 아니면 null(호출측이 rethrow).
 * overrides 로 같은 코드의 문구를 호출 맥락(DDL 등)에 맞게 덮을 수 있다.
 */
export function pgUserMessage(
  error: unknown,
  overrides: Record<string, string> = {},
): string | null {
  const code = pgErrorCode(error);
  if (!code || !USER_ERROR_CLASSES.test(code)) return null;
  const message = overrides[code] ?? MESSAGE_BY_CODE[code];
  if (message) return message;
  // 미분류 코드 — generic 빈말 금지: DB 원인 첫 줄만 싣는다(쿼리·스택 노출 없음).
  const cause = String((error as { message?: unknown })?.message ?? '').split('\n')[0];
  return `데이터베이스가 요청을 거부했어요(${code}) — 원인: ${cause}. 입력과 컬럼 정의를 확인한 뒤 다시 시도해 주세요.`;
}
