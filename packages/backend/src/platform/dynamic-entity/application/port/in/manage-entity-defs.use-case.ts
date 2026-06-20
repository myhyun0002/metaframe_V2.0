import { GridPage } from '../../../../../shared/query/grid-query';
import { EntityColumnDef, EntityDef } from '../../../domain/model/entity-def';
import {
  EntityColumnChanges,
  EntityDefChanges,
} from '../../../domain/port/out/entity-def-repository';

export const MANAGE_ENTITY_DEFS_USE_CASE = Symbol('MANAGE_ENTITY_DEFS_USE_CASE');

/** 엔티티 상세 — 정의 1건 + 컬럼 목록(rank 순). 관리 화면 자식 그리드가 columns 를 dataProp 으로 집는다. */
export type EntityDefDetail = EntityDef & { columns: EntityColumnDef[] };

/** 엔티티 컬럼의 참조(lookup) 메타 — 비우면(전부 null) 참조 해제. */
export interface EntityColumnRef {
  refEntity: string | null;
  refValueField: string | null;
  refDisplayField: string | null;
}

/** 이름 기반 참조 메타 반영 결과 — 엔티티/컬럼이 없으면 그 단계에서 멈춘다(시스템 화면 컬럼=no-entity). */
export type SetColumnRefResult = 'ok' | 'no-entity' | 'no-column';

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
  /**
   * 엔티티명·컬럼명으로 그 컬럼의 참조(lookup) 메타를 반영한다 — 빌더 컬럼셋업이 menu_columns 에 참조를
   * 박을 때, 같은 참조를 엔티티 컬럼(참조의 단일 출처·표시 조인이 읽는 곳)에도 맞춰 두는 진입점.
   * 엔티티가 없으면(시스템 화면 컬럼) no-entity, 컬럼이 없으면 no-column 으로 조용히 멈춘다(死박스 금지).
   */
  setColumnRef(entityName: string, columnName: string, ref: EntityColumnRef): Promise<SetColumnRefResult>;
}
