/**
 * 파일 셀 envelope 해석(순수 모듈) — file 필드타입 셀 값(JSON 문자열)의 파싱·표시·검증 단일 출처.
 *
 * 무엇: file 콜타입 셀 값은 `{"fileId","name","mime"}` envelope 문자열이다(array 선례 동형·CellValue=string
 *       계약 유지). files 행이 권위이고 envelope 는 표시 캐시다 — 다운로드/썸네일은 항상 /api/files/:id 로.
 * 역할: display/displayText/paste/validate 가 공유하는 파싱·판정을 한 곳에 둔다(렌더·상태 없음).
 * 운영: React·DOM 의존 0 — node 단위 테스트(.mjs) 대상.
 */

/** 파일 셀 envelope — 셀에 캐시되는 파일 식별·표시 정보. */
export interface FileEnvelope {
  fileId: string;
  name: string;
  mime: string;
}

/** 셀 값을 envelope 로 파싱한다 — 형상이 아니면 null(깨진 값·빈 값·비문자열). */
export function parseFileEnvelope(value: unknown): FileEnvelope | null {
  if (typeof value !== 'string' || value === '') return null;
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    if (parsed && typeof parsed.fileId === 'string' && parsed.fileId !== '') {
      return {
        fileId: parsed.fileId,
        name: typeof parsed.name === 'string' ? parsed.name : '',
        mime: typeof parsed.mime === 'string' ? parsed.mime : '',
      };
    }
  } catch {
    // envelope 가 아닌 값(깨진 셀 등) — 아래 null.
  }
  return null;
}

/** envelope 형상 여부 — paste 수용·validate 판정에 쓴다. */
export function isFileEnvelope(value: unknown): boolean {
  return parseFileEnvelope(value) !== null;
}

/** 셀 표시 텍스트 — 원본 파일명(envelope 아니면 원문 폴백·빈 값은 ''). */
export function fileDisplayText(value: unknown): string {
  const env = parseFileEnvelope(value);
  if (env) return env.name || env.fileId;
  return value === null || value === undefined ? '' : String(value);
}

/** 다운로드/썸네일 경로 — same-origin /api 프록시(브라우저가 백엔드를 직접 치지 않게). */
export function fileUrl(fileId: string): string {
  return `/api/files/${fileId}`;
}

/** 이미지 MIME 여부 — 썸네일/다운로드 링크 분기. */
export function isImageMime(mime: string): boolean {
  return mime.startsWith('image/');
}
