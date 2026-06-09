import { GridPage } from '../../../../../shared/query/grid-query';
import { EntityColumnDef, EntityDef } from '../../../domain/model/entity-def';
import {
  EntityColumnChanges,
  EntityDefChanges,
} from '../../../domain/port/out/entity-def-repository';

export const MANAGE_ENTITY_DEFS_USE_CASE = Symbol('MANAGE_ENTITY_DEFS_USE_CASE');

/** 엔티티 상세 — 정의 1건 + 컬럼 목록(rank 순). 관리 화면 자식 그리드가 columns 를 dataProp 으로 집는다. */
export type EntityDefDetail = EntityDef & { columns: EntityColumnDef[] };

/**
 * 엔티티 메타 관리 입력 포트 — 관리 화면(/settings/entities)의 손수 계약(읽기 grid + bulk 쓰기).
 * 공통코드 관리(/common-codes)와 동형: 마스터=entities·자식=entity_columns.
 */
export interface ManageEntityDefsUseCase {
  /** 엔티티 목록을 그리드 계약({items,total})으로 — URL 키 화이트리스트로 SQL 검색·정렬·페이징한다. */
  listPage(raw: Record<string, string>): Promise<GridPage<EntityDef>>;
  /** 엔티티 1건 + 컬럼 목록 — 없으면 null. */
  getDetail(id: string): Promise<EntityDefDetail | null>;
  /** 엔티티 정의 bulk(단일 트랜잭션) — 삭제는 컬럼·자식 관계 정의 동반 삭제. */
  saveEntities(changes: EntityDefChanges): Promise<void>;
  /** 한 엔티티의 컬럼 bulk(단일 트랜잭션) — 엔티티가 없으면 false. */
  saveColumns(entityId: string, changes: EntityColumnChanges): Promise<boolean>;
}
