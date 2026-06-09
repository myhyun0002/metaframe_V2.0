import { GridPage } from '../../../../../shared/query/grid-query';
import {
  JoinOn,
  JoinQuerySpec,
  JoinSelectItem,
  JoinType,
  QuerySpec,
} from '../../../../../shared/query/query-spec';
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

/**
 * 동적 엔티티 join 한 항목 — 본 엔티티에 다른 동적 엔티티를 묶는 코드 API 지시. `entity` 는 등록된 동적
 * 엔티티명으로, 구현이 실 테이블명으로 푼다(JoinSpec.table 의 동적 버전). on/select 는 컬럼명·별칭 문자열
 * 기반이다(동적 엔티티는 컴파일 타입이 없어 타입드 빌더 비대상). HTTP·화면 미노출 — 백엔드 코드 전용.
 */
export interface DynamicJoinSpec {
  /** 조인 대상 동적 엔티티명 — 구현이 등록 레지스트리로 실 테이블명으로 해석한다. */
  entity: string;
  /** 조인 테이블의 QueryBuilder 별칭. */
  as: string;
  /** inner | left. */
  type: JoinType;
  /** ON 등식 트리 — 본 엔티티 별칭은 'e', 조인 엔티티는 위 as. 체인은 alias 를 명시한다. */
  on: JoinOn;
  /** 결과 행에 인라인할 select 별칭 목록. 비면 본 엔티티 행만. */
  select: JoinSelectItem[];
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
  /**
   * 본 동적 엔티티에 다른 동적 엔티티(들)를 join 해 한 페이지를 조회한다 — 코드 API 전용(HTTP 미노출).
   * join 대상 entity 명을 실 테이블명으로 풀어 공유 join 실행기에 위임한다. 테넌트 스코프는 자체 주입하며
   * join 하는 엔티티들이 domain_id 를 공유한다고 본다(프레임워크 생성 동적 엔티티는 보유).
   */
  findPageJoined(
    entityName: string,
    join: DynamicJoinSpec | DynamicJoinSpec[],
    spec: JoinQuerySpec,
  ): Promise<GridPage<Record<string, unknown>>>;
  /** id_field 값으로 1건 — 없으면 null. */
  findById(entityName: string, id: string | number): Promise<Record<string, unknown> | null>;
  /**
   * 한 컬럼의 현재 distinct 값(오름차순) — 검색 옵션 소스용. group-by 집계로 중복을 제거한다.
   * 테넌트 스코프는 자체 주입한다(현재 테넌트의 값만). 컬럼 유효성은 호출자(use case)가 미리 검증한다.
   */
  distinctValues(entityName: string, column: string): Promise<unknown[]>;
  /** created/updated/deleted 를 단일 트랜잭션으로 반영한다 — 표준 컬럼은 서버 권위로 채운다. */
  applyBulk(entityName: string, changes: DynamicBulkChanges): Promise<void>;
}
