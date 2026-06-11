import { DynamicBulkChanges } from '../port/out/dynamic-entity-store';

/**
 * 파일 참조 수집 순수 함수 — bulk 저장 행값의 file 컬럼에서 참조된 fileId 들을 뽑는다.
 *
 * 무엇: file 콜타입 셀 값은 JSON envelope({fileId,name,mime}) 문자열이다(web file 필드타입 계약).
 *       저장될 행(created+updated)의 file 컬럼 값을 파싱해 fileId 목록을 모은다.
 * 역할: 동적 엔티티 저장소가 행 저장과 같은 트랜잭션에서 이 fileId 들을 commit(temp→committed)하는
 *       입력을 만든다. 파싱 실패·빈 값·잘못된 형상은 조용히 건너뛴다(저장 자체는 막지 않는다).
 * 운영: I/O·프레임워크 의존 0 — ms 단위 단위 테스트 대상.
 */

/** envelope 문자열 하나에서 fileId 를 뽑는다 — 형상이 아니면 null(스킵). */
function parseFileId(value: unknown): string | null {
  if (typeof value !== 'string' || value === '') return null;
  try {
    const parsed = JSON.parse(value) as { fileId?: unknown };
    return typeof parsed.fileId === 'string' && parsed.fileId !== '' ? parsed.fileId : null;
  } catch {
    return null; // envelope 가 아닌 값(깨진 셀 등) — 커밋 대상에서 제외.
  }
}

/**
 * 저장될 행들(created+updated)의 file 컬럼 값에서 참조 fileId 들을 중복 없이 모은다.
 * fileColumnNames 가 비면(파일 컬럼 없는 엔티티) 빈 배열 — 추가 비용 0.
 */
export function collectReferencedFileIds(
  changes: DynamicBulkChanges,
  fileColumnNames: string[],
): string[] {
  if (fileColumnNames.length === 0) return [];
  const ids = new Set<string>();
  const rows = [...changes.created, ...changes.updated.map((u) => u.values)];
  for (const row of rows) {
    for (const column of fileColumnNames) {
      const id = parseFileId(row[column]);
      if (id) ids.add(id);
    }
  }
  return [...ids];
}
