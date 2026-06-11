/**
 * 스토리지 키 생성·검증 순수 함수 — "파일 바이트를 어느 키에 저장하나"의 단일 규칙.
 *
 * 무엇: 키는 코드가 생성한다 — `{domainId}/{fileId}` 형태로, 사용자 입력(원본 파일명 등)이 키/경로에
 *       절대 섞이지 않는다(경로 주입·인코딩 문제 원천 차단). domain 디렉터리 분리로 테넌트 물리 격리.
 * 역할: 키 생성과 형식 가드를 한 곳에 둬 어댑터(로컬 디스크 등)가 같은 규칙을 공유한다.
 * 운영: I/O·프레임워크 의존 0 — ms 단위 단위 테스트 대상.
 */

// 코드가 만드는 키만 허용하는 형식 — domain(숫자)/fileId(uuid: 16진수+하이픈). 이 밖은 거부(방어).
const STORAGE_KEY_RE = /^\d+\/[0-9a-f-]+$/;

/** 테넌트·파일 식별자로 스토리지 키를 만든다. */
export function buildStorageKey(domainId: number, fileId: string): string {
  return `${domainId}/${fileId}`;
}

/** 키가 코드 생성 형식(`{domainId}/{fileId}`)인지 — 어댑터가 읽기/쓰기 전 방어 검증에 쓴다. */
export function isValidStorageKey(key: string): boolean {
  return STORAGE_KEY_RE.test(key);
}
