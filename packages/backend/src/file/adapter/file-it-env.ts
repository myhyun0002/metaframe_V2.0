import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

/**
 * 파일 통합 테스트용 환경 고정 — files 컨트롤러는 multer 옵션(크기·MIME)을 모듈 로드 시점에 env 로
 * 조립하므로, 그 import 보다 먼저 이 모듈을 import 해 테스트 값을 박는다(import 순서가 곧 적용 순서).
 *
 * 작은 한도(1KB)로 413 을, 기본 허용 목록으로 415 를 실측한다 — 정상 업로드는 1KB 미만 바이트를 쓴다.
 */
export const TEST_UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'mf-files-it-'));

process.env.UPLOAD_STORAGE_DIR = TEST_UPLOAD_DIR;
process.env.MAX_UPLOAD_SIZE_BYTES = '1024';
process.env.ALLOWED_MIME_TYPES = 'image/*,application/pdf';
process.env.UPLOAD_TEMP_TTL_SECONDS = '86400';
