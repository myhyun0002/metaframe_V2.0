import { GridPage } from '../../../../../shared/query/grid-query';
import { QuerySpec } from '../../../../../shared/query/query-spec';
import { EntityColumnDef, EntityDef } from '../../model/entity-def';

export const DYNAMIC_ENTITY_STORE = Symbol('DYNAMIC_ENTITY_STORE');

/** bulk 쓰기 변경 묶음 — 그리드 저장 계약 {created,updated,deleted} 의 저장소 측 형태. */
export interface DynamicBulkChanges {
  /** 생성 행값(비즈니스 컬럼만 — 표준 컬럼은 저장소가 서버 권위로 채운다) */
  created: Record<string, unknown>[];
  /** 수정 행: id_field 값 + 보낸 비즈니스 컬럼만(부분 수정) */
  updated: { id: string | number; values: Record<string, unknown> }[];
  /** 삭제할 id_field 값들 */
  deleted: (string | number)[];
}

/** 등록된 동적 엔티티 1건의 런타임 상태 — 실제 매핑된 컬럼 이름(표준+비즈니스)을 포함. */
export interface RegisteredDynamicEntity {
  def: EntityDef;
  columns: EntityColumnDef[];
  /** 실제 매핑된 DB 컬럼 이름들 — 편입 테이블은 존재 컬럼만(테넌트·감사 처리도 존재할 때만) */
  mappedColumnNames: string[];
}

/**
 * 동적 엔티티 저장소 출력 포트 — 전용 DataSource 위의 런타임 등록·DDL·제네릭 CRUD 계약.
 *
 * 역할: "메타 → 실제 테이블 접근"의 전부를 이 포트 뒤에 가둔다. EntitySchema 동적 등록(private
 *       buildMetadatas 포함)·schemaBuilder 계획·트랜잭션은 구현(어댑터) 한 곳에만 존재한다.
 * 운영: 등록은 프로세스 메모리 상태라 재시작이면 사라진다 — 부팅 부트스트랩이 메타를 읽어 전부
 *       재등록한다. 읽기/쓰기는 테이블에 domain_id 가 있으면 현재 테넌트로 자동 스코프된다.
 */
export interface DynamicEntityStore {
  /** 엔티티를 동적 등록(재등록)한다 — 편입 테이블은 실제 존재 컬럼만 매핑한다. */
  register(def: EntityDef, columns: EntityColumnDef[]): Promise<void>;
  /** 등록 상태 조회 — 미등록이면 null. */
  registered(name: string): RegisteredDynamicEntity | null;

  /** 전용 DataSource 전체의 스키마 계획 SQL(미실행) — 스코프·분류는 호출측 순수 함수가 한다. */
  planDdl(): Promise<string[]>;
  /** 계획 문장들을 한 트랜잭션으로 실행한다(부분 실행 잔재 없음). */
  runDdl(statements: string[]): Promise<void>;
  /** 파괴적 변경의 영향 추정용 행 수 — 테이블이 없으면 0. */
  countRows(tableName: string): Promise<number>;

  /** 현재 테넌트의 한 페이지를 SQL 푸시다운으로 조회한다(검색·정렬·페이징) — 테넌트 스코프는 자체 주입. */
  findPage(
    entityName: string,
    spec: QuerySpec<Record<string, unknown>>,
  ): Promise<GridPage<Record<string, unknown>>>;
  /** id_field 값으로 1건 — 없으면 null. */
  findById(entityName: string, id: string | number): Promise<Record<string, unknown> | null>;
  /** created/updated/deleted 를 단일 트랜잭션으로 반영한다 — 표준 컬럼은 서버 권위로 채운다. */
  applyBulk(entityName: string, changes: DynamicBulkChanges): Promise<void>;
}
