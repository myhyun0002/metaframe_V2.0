import { GridPage } from '../../../../../shared/query/grid-query';
import { QuerySpec } from '../../../../../shared/query/query-spec';
import { ColType, EntityColumnDef, EntityDef, IdType } from '../../model/entity-def';

export const ENTITY_DEF_REPOSITORY = Symbol('ENTITY_DEF_REPOSITORY');

/** 엔티티 정의 신규 생성 입력 — 핵심만 필수, 나머지는 생략 시 기본값(컨트롤러가 /data 경로를 파생). */
export interface NewEntityDef {
  name: string;
  tableName: string;
  description?: string | null;
  resourceUrl: string;
  saveUrl: string;
  idField?: string;
  idType?: IdType;
  clearPlatformCacheOnSave?: boolean;
}

/** 엔티티 정의 부분 수정 입력 — 보낸 필드만 갱신한다. */
export type EntityDefPatch = Partial<NewEntityDef>;

/** 엔티티 정의 bulk 변경 묶음 — 그리드 저장 계약 {created,updated,deleted} 의 저장소 측 형태. */
export interface EntityDefChanges {
  created: NewEntityDef[];
  updated: { id: string; patch: EntityDefPatch }[];
  /** 삭제 엔티티 id — 딸린 컬럼·자식 관계 정의도 동반 삭제된다. */
  deleted: string[];
}

/** 컬럼 정의 신규 생성 입력. */
export interface NewEntityColumnDef {
  name: string;
  description?: string | null;
  colType: ColType;
  colSize?: number | null;
  nullable?: boolean;
  pk?: boolean;
  rank?: number;
  uniqRank?: number | null;
  term?: string | null;
  refEntity?: string | null;
  refValueField?: string | null;
  refDisplayField?: string | null;
}

/** 컬럼 정의 부분 수정 입력 — 보낸 필드만 갱신한다. */
export type EntityColumnDefPatch = Partial<NewEntityColumnDef>;

/** 한 엔티티의 컬럼 bulk 변경 묶음. */
export interface EntityColumnChanges {
  created: NewEntityColumnDef[];
  updated: { id: string; patch: EntityColumnDefPatch }[];
  deleted: string[];
}

/**
 * 동적 엔티티 메타 저장소 출력 포트 — entities/entity_columns 메타 읽기·쓰기의 계약(메인 DataSource).
 *
 * 역할: 부팅 부트스트랩(전체 재등록)·DDL 게이트·제네릭 CRUD 가 "어떤 엔티티가 어떤 컬럼으로
 *       정의돼 있나"를 읽는 단일 통로. 쓰기(bulk)는 관리 화면(/settings/entities) 손수 계약이 부른다.
 * 운영: 모든 조회·쓰기는 TenantContext 의 domainId 로 스코프된다(구현이 보장). bulk 는 단일 트랜잭션 —
 *       부분 실패 시 전체가 롤백된다.
 */
export interface EntityDefRepository {
  /** 현재 테넌트의 전체 엔티티 정의(부팅 재등록용). */
  findAll(): Promise<EntityDef[]>;
  /** 엔티티 정의 한 페이지를 SQL 푸시다운으로 조회한다 — 테넌트 스코프는 구현이 주입한다. */
  findDefsPage(spec: QuerySpec<EntityDef>): Promise<GridPage<EntityDef>>;
  /** id 로 1건 — 없으면 null. */
  findById(id: string): Promise<EntityDef | null>;
  /** /data/:entity 경로 세그먼트(name)로 1건 — 없으면 null(=404). */
  findByName(name: string): Promise<EntityDef | null>;
  /** 한 엔티티의 비즈니스 컬럼 정의(rank 순). */
  findColumns(entityId: string): Promise<EntityColumnDef[]>;

  /** 엔티티 정의 bulk — 단일 트랜잭션. 삭제 엔티티는 컬럼·자식 관계 정의를 동반 삭제한다. */
  applyEntityChanges(changes: EntityDefChanges): Promise<void>;
  /** 한 엔티티의 컬럼 bulk — 단일 트랜잭션. */
  applyColumnChanges(entityId: string, changes: EntityColumnChanges): Promise<void>;
}
