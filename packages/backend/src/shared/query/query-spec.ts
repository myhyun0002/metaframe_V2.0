/**
 * 선언적 쿼리 코드 API 타입 — 백엔드 코드(L1·L2)가 테이블/컬럼 문자열·raw 비교기호 없이
 * 조회·쓰기를 표현하는 형상 정의(런타임 코드 없음·HTTP 아님).
 *
 * 무엇: 명명 연산자 토큰(QueryOp)·단일 조건(Condition)·정렬 키(Sort)·한 페이지 요청(QuerySpec)·
 *       호출자가 주입하는 스코프(Scope) 타입. 컬럼 참조는 정적 엔티티는 프로퍼티명(keyof T),
 *       동적 엔티티는 메타 컬럼명 문자열로 지정한다.
 * 역할: operators(토큰→FindOperator)·query-runner(SQL 실행)·grid-to-spec(HTTP 매퍼)가 공유하는
 *       단일 계약. 값은 실행기가 전부 파라미터 바인딩하므로 인젝션 표면이 없다.
 */

/** 명명 연산자 토큰 — 비교 의미를 문자열 키로 표현한다(분기 대신 데이터 주도 룩업의 키). */
export type QueryOp =
  | 'eq'
  | 'ne'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'like'
  | 'ilike'
  | 'notLike'
  | 'notIlike'
  | 'in'
  | 'notIn'
  | 'between'
  | 'notBetween'
  | 'isNull'
  | 'isNotNull';

/** 한 컬럼에 건 단일 조건 — 어느 필드를, 어떤 연산자로, 어떤 값으로 거를지. */
export interface Condition<T> {
  /** 컬럼 참조 — 정적=엔티티 프로퍼티명, 동적=검증된 메타 컬럼명. */
  field: keyof T & string;
  /** 비교 연산자 토큰. */
  op: QueryOp;
  /** 비교 값 — in/notIn 은 배열, between/notBetween 은 [lo,hi], isNull/isNotNull 은 불필요. */
  value?: unknown;
}

/**
 * 조건 트리 노드 — 단일 조건이거나, 자식들을 AND/OR 로 묶은 그룹. 중첩 무제한.
 * 실행기가 leaf 는 FindOperator 객체리터럴로, and/or 그룹은 Brackets 로 재귀 변환한다.
 * 빈 그룹·단일 자식 그룹은 실행기가 평탄화하므로 무효 SQL(WHERE ())이 생기지 않는다.
 */
export type WhereNode<T> = Condition<T> | { and: WhereNode<T>[] } | { or: WhereNode<T>[] };

/** 정렬 한 키 — orderBy 배열의 한 칸. 배열 앞에서부터 우선순위가 높다(복합 정렬). */
export interface Sort<T> {
  /** 정렬 컬럼 — Condition.field 와 동일 규약. */
  field: keyof T & string;
  /** 정렬 방향. */
  dir: 'asc' | 'desc';
}

/** 한 페이지 조회 선언 — 조건(AND 결합 배열 또는 AND/OR 트리)·복합 정렬·페이징(전부 선택). */
export interface QuerySpec<T> {
  /** 조건 — 배열이면 모두 AND 결합(암묵 AND), 트리면 AND/OR 중첩. 미지정이면 조건 없음. */
  where?: Condition<T>[] | WhereNode<T>;
  /** 정렬 키 목록 — 앞에서부터 우선. 미지정이면 정렬 없음(저장소 순서). */
  orderBy?: Sort<T>[];
  /** 1-base 페이지 번호. */
  page?: number;
  /** 페이지당 행 수. */
  size?: number;
}

/**
 * 실행기에 주입하는 스코프 — where·insert/update 에 항상 병합되는 고정 조건(예: {domain_id}).
 * 호출자(각 소비자의 out-어댑터)가 테넌트 컨텍스트에서 만들어 넘긴다 — 실행기는 TenantContext 를 모른다.
 */
export type Scope = Record<string, unknown>;

/**
 * 참조 해석 명세 — 한 컬럼이 다른 엔티티의 식별자를 저장할 때, 그 식별자 대신(곁들여) 표시명을
 * 조회·검색·정렬하도록 실행기에 주는 범용 지시. shared 는 entity_columns 를 모르므로 호출자(동적
 * 저장소)가 메타에서 이 범용 형태로 조립해 queryPage 에 주입한다.
 *
 * 실행기는 refs 가 비면 기존 단일 테이블 경로 그대로 돌고(파리티 보존), 있으면 본 컬럼 값으로
 * 참조 테이블을 leftJoin 해 표시 컬럼을 `displayAlias` 가상 컬럼으로 실어 응답 행에 인라인한다.
 * 테이블·컬럼·별칭은 전부 식별자(SAFE_IDENTIFIER 검증)로만 SQL 에 들어가고 값은 바인딩된다.
 */
export interface RefSpec {
  /** 본 테이블에서 식별자를 담은 컬럼명. 검색·정렬이 이 필드를 가리키면 표시 표현식으로 치환된다. */
  column: string;
  /** 단일 참조(식별자 1개) | 배열 참조(JSON 문자열 배열). 갈래별로 SQL 조각이 달라진다. */
  kind: 'single' | 'array';
  /** 참조 대상 엔티티의 실제 테이블명. */
  refTable: string;
  /** 참조측 매칭 컬럼 — 본 컬럼 값과 이 컬럼이 같은 행을 가리킨다(참조측 unique 전제). */
  valueField: string;
  /** 참조측 표시 컬럼 — 화면에 띄울 사람이 읽는 값. */
  displayField: string;
  /** 응답 행에 인라인할 가상 컬럼명(관례 `col__display`). */
  displayAlias: string;
}
