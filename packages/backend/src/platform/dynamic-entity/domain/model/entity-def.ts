import { GridSpec } from '../../../../shared/query/grid-to-spec';

/**
 * 동적 엔티티 정의의 순수 도메인 표현 — "화면에서 정의한 엔티티" 메타 3테이블의 도메인 타입.
 *
 * 무엇: EntityDef=엔티티 1건(어떤 테이블·REST 경로·ID 방식인지), EntityColumnDef=비즈니스 컬럼 1건,
 *       EntityChildDef=master-detail 관계 정의(지금은 정의만 — 소비는 첫 동적 master-detail 수요 때).
 * 역할: 이 메타가 곧 화이트리스트다 — 제네릭 REST(/data/:entity)는 여기 등록된 테이블·컬럼만 접근한다.
 * 운영: 관리 화면(/settings/entities)이 채우고, 부팅 부트스트랩·DDL 게이트·제네릭 CRUD 가 읽는다.
 *       행이 없으면 그 엔티티는 어디에도 존재하지 않는 것과 같다(미등록=404).
 */

/** 행 식별자(id) 생성 방식 — uuid=앱이 생성, bigint=DB 자동증가. ID_TYPE 공통코드와 짝. */
export type IdType = 'uuid' | 'bigint';

/**
 * 컬럼 값 종류 — ENTITY_FIELD_TYPE 공통코드와 짝(직렬화·PG 타입·기본 편집기 파생의 권위).
 * 'array' = PG text 에 JSON 문자열 배열(["v1","v2"])을 담는 다값 컬럼 — 배열 참조 해석의 판별 토큰이다.
 * 'file' = PG text 에 파일 참조 envelope(JSON {fileId,name,mime})을 담는 컬럼 — files 원장이 권위이고
 *          셀은 표시 캐시다(업로드 위젯·썸네일/다운로드 링크는 web file 필드타입이 그린다).
 */
export type ColType = 'string' | 'text' | 'number' | 'boolean' | 'date' | 'datetime' | 'array' | 'file';

export interface EntityDef {
  // 행 식별자(PK).
  id: string;
  // 엔티티 식별자(테넌트 내 유일) — /data/{name} 경로 세그먼트이자 동적 등록 키.
  name: string;
  // 실제 PG 테이블 이름(테넌트 내 유일).
  tableName: string;
  // 설명(관리 화면 참고용).
  description: string | null;
  // 그리드 조회 URL(기본 /data/{name}) — 동기화가 menus.resource_url 에 넣을 값.
  resourceUrl: string;
  // 그리드 저장 URL(기본 /data/{name}/bulk) — 동기화가 menus.grid_save_url 에 넣을 값.
  saveUrl: string;
  // 행 식별 컬럼 이름(기본 'id') — 제네릭 단건/bulk 가 이 컬럼으로 행을 찾는다.
  idField: string;
  // id 생성 방식.
  idType: IdType;
  // 확장 엔티티 이름(참조 동형 — 정의만, 소비처 없음).
  extEntity: string | null;
  // true 면 제네릭 쓰기 성공 후 platform 메타 캐시 전체를 무효화한다 — terminology 처럼
  // 값이 화면 메타 캐시에 baked-in 되는 테이블 편입용(일반 데이터 엔티티는 false=캐시 비용 0).
  clearPlatformCacheOnSave: boolean;
}

export interface EntityColumnDef {
  // 행 식별자(PK).
  id: string;
  // 소속 엔티티(entities.id) 참조.
  entityId: string;
  // 컬럼 이름 — DB 컬럼명이자 와이어 키(엔진이 변환하지 않고 그대로 쓴다).
  name: string;
  // 설명(관리 화면 참고용).
  description: string | null;
  // 값 종류 — PG 타입·역직렬화·filterable 연산자 파생의 권위.
  colType: ColType;
  // varchar 길이(string 일 때만 의미·없으면 기본 255).
  colSize: number | null;
  // NULL 허용 여부.
  nullable: boolean;
  // 표시용 PK 플래그(id_field 와 별개 — 화면에 "키 컬럼"임을 드러내는 용도).
  pk: boolean;
  // 정의/그리드 순서(작을수록 앞).
  rank: number;
  // 같은 값끼리 복합 unique 를 구성한다(null=유니크 없음).
  uniqRank: number | null;
  // 용어 키(null 허용) — 동기화 시 menu_columns.term 으로 전달된다.
  term: string | null;
  // 참조 대상 엔티티명 — 이 컬럼이 가리키는 엔티티(레지스트리 name). null 이면 참조 아님.
  refEntity: string | null;
  // 참조측 매칭 컬럼(PK 아닐 수 있는 unique 키) — 본 컬럼 값과 이 컬럼이 같은 행을 가리킨다.
  refValueField: string | null;
  // 참조측 표시 컬럼 — 조회가 원본 식별자 대신(곁들여) 띄울 사람이 읽는 값.
  refDisplayField: string | null;
}

/**
 * 엔티티 목록 그리드 쿼리 화이트리스트 — 관리 화면 마스터 그리드(GET /entities/grid)가 쓰는
 * 검색·정렬 허용 필드. 여기 없는 필터·정렬 키는 무시된다(클라 필드명 불신·공통코드 동형).
 * 이름·테이블명·설명은 부분일치(대소문자 무시)로 SQL 에 내려간다.
 */
export const ENTITY_DEF_GRID_SPEC: GridSpec<EntityDef> = {
  filterable: {
    name: { field: 'name', op: 'ilike', value: 'contains' },
    tableName: { field: 'tableName', op: 'ilike', value: 'contains' },
    description: { field: 'description', op: 'ilike', value: 'contains' },
  },
  sortable: ['name', 'tableName'],
  defaultSort: 'name',
  defaultDir: 'asc',
  defaultSize: 20,
};

/** master-detail 관계 정의 — 골격(정의만). 소비(자식 조회·cascade)는 첫 수요 때 붙인다. */
export interface EntityChildDef {
  // 행 식별자(PK).
  id: string;
  // 부모 엔티티(entities.id) 참조.
  entityId: string;
  // 자식 엔티티(entities.id) 참조.
  childEntityId: string;
  // 자식 데이터를 담을 prop 이름.
  name: string;
  // 자식 쪽의 논리 FK 컬럼명 — DB FK 제약이 아니라 ID 참조용 논리 컬럼.
  refFields: string | null;
  // 관계 종류(1:N | 1:1) — ASSOCIATION 공통코드(소비 시점에 시드).
  association: string | null;
  // 부모 삭제 시 자식 처리 방식 — 공통코드(소비 시점에 시드).
  deleteStrategy: string | null;
}
