export const FILE_CONFIG = Symbol('FILE_CONFIG');

/**
 * 파일 업로드 모듈 설정 — 허용 크기·MIME·저장 경로·고아 TTL 의 단일 정의(환경마다 달라지는 값).
 *
 * 운영: 컴포지션 루트(FileModule)가 환경변수에서 1회 조립해 주입한다 — 유스케이스·어댑터는 환경을 모른다.
 *       소비 서비스(L2)는 env 로 한도를 바꾸거나 어댑터 교체로 저장소를 바꾼다(§8.4).
 */
export interface FileConfig {
  /** 업로드 1건 최대 크기(바이트, env MAX_UPLOAD_SIZE_BYTES, 기본 10MB) — 초과=413. 메모리 사용도 함께 캡한다. */
  maxUploadSizeBytes: number;
  /** 허용 MIME 패턴 목록(env ALLOWED_MIME_TYPES, 콤마 구분, 기본 'image/*,application/pdf') — `type/*` 접두 와일드카드 지원. 불일치=415. */
  allowedMimeTypes: string[];
  /** 로컬 디스크 어댑터 루트(env UPLOAD_STORAGE_DIR, 기본 'var/uploads') — 어댑터 교체 시 무시된다. */
  uploadStorageDir: string;
  /** temp 고아 판정 TTL(초, env UPLOAD_TEMP_TTL_SECONDS, 기본 86400=24h). */
  uploadTempTtlSeconds: number;
}

/** 양의 정수 env 값 — 없거나 형식이 아니면 기본값. */
function intEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/**
 * 환경변수에서 파일 설정을 조립한다 — FileModule 임포트(=파일 업로드 opt-in) 시점에 1회 호출된다.
 * 누락 키는 안전한 기본값으로 떨어진다(로컬·데모 즉시 동작).
 */
export function buildFileConfigFromEnv(): FileConfig {
  const raw = process.env.ALLOWED_MIME_TYPES ?? 'image/*,application/pdf';
  const allowedMimeTypes = raw
    .split(',')
    .map((pattern) => pattern.trim().toLowerCase())
    .filter((pattern) => pattern !== '');
  return {
    maxUploadSizeBytes: intEnv('MAX_UPLOAD_SIZE_BYTES', 10485760),
    allowedMimeTypes,
    uploadStorageDir: process.env.UPLOAD_STORAGE_DIR ?? 'var/uploads',
    uploadTempTtlSeconds: intEnv('UPLOAD_TEMP_TTL_SECONDS', 86400),
  };
}

/**
 * MIME 이 허용 패턴 목록 중 하나에 맞는지 — 정확 일치 또는 `type/*` 접두 와일드카드.
 * 패턴이 비면(설정 없음) 전부 거부한다(fail-closed). 비교는 소문자 기준(대소문자 무시).
 */
export function isMimeAllowed(mime: string, patterns: string[]): boolean {
  const m = mime.trim().toLowerCase();
  return patterns.some((pattern) => {
    if (pattern.endsWith('/*')) {
      // 'image/*' → 'image/' 로 시작하는 모든 MIME 허용.
      return m.startsWith(pattern.slice(0, -1));
    }
    return m === pattern;
  });
}
