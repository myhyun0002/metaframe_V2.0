/**
 * 파일 셀 envelope 해석(순수 모듈) — file 필드타입 셀 값(JSON 문자열)의 파싱·표시·검증 단일 출처.
 *
 * 무엇: file 콜타입 셀 값은 `{"fileId","name","mime"}` envelope 문자열이다(array 선례 동형·CellValue=string
 *       계약 유지). files 행이 권위이고 envelope 는 표시 캐시다 — 다운로드/썸네일은 항상 /api/files/:id 로.
 * 역할: display/displayText/paste/validate 가 공유하는 파싱·판정을 한 곳에 둔다(렌더·상태 없음).
 * 운영: React·DOM 의존 0 — node 단위 테스트(.mjs) 대상.
 */

/** 파일 셀 envelope — 셀에 캐시되는 파일 식별·표시 정보. sizeBytes 는 옵셔널(옛 envelope 엔 없음). */
export interface FileEnvelope {
  fileId: string;
  name: string;
  mime: string;
  sizeBytes?: number; // 업로드 응답이 담은 바이트 크기(인간친화 표시용) — 없으면 크기 미표시.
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
        // 옛 envelope 엔 없을 수 있어 옵셔널 — 유한한 양수만 받는다(그 외는 미표시).
        ...(typeof parsed.sizeBytes === 'number' && Number.isFinite(parsed.sizeBytes)
          ? { sizeBytes: parsed.sizeBytes }
          : {}),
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

/** 파일 표시 카테고리 — MIME 을 아이콘 한 벌로 묶는 분류(아이콘 매핑은 file-icon 이 이 값을 쓴다). */
export type FileCategory =
  | 'image'
  | 'audio'
  | 'video'
  | 'archive'
  | 'spreadsheet'
  | 'code'
  | 'document'
  | 'file';

// MIME → 카테고리 룩업(분기 사다리 대신 데이터 주도·§3.2). 위에서부터 처음 일치하는 규칙을 쓴다.
const CATEGORY_RULES: ReadonlyArray<readonly [RegExp, FileCategory]> = [
  [/^image\//, 'image'],
  [/^audio\//, 'audio'],
  [/^video\//, 'video'],
  [/(zip|tar|gzip|compressed|x-7z|x-rar)/, 'archive'],
  [/(spreadsheet|ms-?excel|csv)/, 'spreadsheet'],
  [/(json|xml|javascript|ecmascript|html|css|typescript|x-sh)/, 'code'],
  [/(^text\/|pdf|word|presentation|powerpoint|document|rtf)/, 'document'],
];

/** MIME → 표시 카테고리(매칭 없으면 'file'). 빈 MIME 도 'file'. */
export function fileCategory(mime: string): FileCategory {
  for (const [re, category] of CATEGORY_RULES) if (re.test(mime)) return category;
  return 'file';
}

// 1024 진수 단위(B 다음) — 외부가 정한 고정 제약이라 이름 붙인 상수로 둔다.
const SIZE_UNITS = ['KB', 'MB', 'GB', 'TB'] as const;

/** 바이트 → 인간친화 크기 문자열(예: 2.3 MB). 유한한 양수만 — 그 외는 빈 문자열(표시 안 함). */
export function humanFileSize(bytes: unknown): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  // 10 이상이거나 정수면 소수점 없이, 그 외 한 자리(2.3 MB 식).
  const text = value >= 10 || Number.isInteger(value) ? String(Math.round(value)) : value.toFixed(1);
  return `${text} ${SIZE_UNITS[unit]}`;
}
