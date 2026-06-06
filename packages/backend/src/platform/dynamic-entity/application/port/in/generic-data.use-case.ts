import { GridPage } from '../../../../../shared/query/grid-query';

export const GENERIC_DATA_USE_CASE = Symbol('GENERIC_DATA_USE_CASE');

/** bulk 저장 와이어 본문 — 그리드 저장 계약 {created,updated,deleted}(행값은 자유 객체). */
export interface GenericBulkBody {
  created?: Record<string, unknown>[];
  updated?: Record<string, unknown>[];
  deleted?: (string | number)[];
}

/**
 * 제네릭 데이터 입력 포트 — /data/:entity 의 읽기/쓰기 계약(등록된 메타가 곧 화이트리스트).
 *
 * 역할: 어떤 동적 엔티티든 한 구현이 처리한다 — 검색·정렬·페이징은 entity_columns 파생
 *       화이트리스트, 값 변환은 col_type 권위, 테넌트·감사 컬럼은 서버 권위(클라 값 무시).
 * 운영: 미등록 엔티티는 null(=컨트롤러 404). clear_platform_cache_on_save=true 엔티티는
 *       쓰기 성공 후 platform 메타 캐시 전체가 무효화된다(라벨 baked-in 즉시 반영).
 */
export interface GenericDataUseCase {
  /** 그리드 한 페이지 — {items,total}. 미등록 엔티티면 null. */
  getPage(
    entityName: string,
    raw: Record<string, string>,
  ): Promise<GridPage<Record<string, unknown>> | null>;
  /** 단건 — 엔티티 미등록이거나 행이 없으면 null. */
  getOne(entityName: string, id: string): Promise<Record<string, unknown> | null>;
  /** 단건 수정 — 수정 후 행을 돌려준다. 엔티티 미등록=null. */
  update(
    entityName: string,
    id: string,
    raw: Record<string, unknown>,
  ): Promise<Record<string, unknown> | null>;
  /** 단건 삭제 — 엔티티 미등록이면 false. */
  remove(entityName: string, id: string): Promise<boolean>;
  /** created/updated/deleted 일괄 반영(단일 트랜잭션) — 엔티티 미등록이면 false. */
  saveBulk(entityName: string, body: GenericBulkBody): Promise<boolean>;
}
