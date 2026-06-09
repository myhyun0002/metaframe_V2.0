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

/** join 종류 — TypeORM QueryBuilder 가 네이티브로 지원하는 inner·left 둘만. 기본은 left. */
export type JoinType = 'inner' | 'left';

/**
 * join ON 등식 — 한 컬럼 = 다른 컬럼(값이 아니라 컬럼=컬럼). 복합 키는 `and` 로 묶는다.
 * 실행기가 양쪽을 식별자(SAFE_IDENTIFIER)로만 SQL 에 넣으므로 raw 비교기호·문자열이 dev 코드에 없다.
 *
 * leftAlias/rightAlias 는 컬럼이 속한 QueryBuilder 별칭이다. 단일 join 에선 생략 가능 — 실행기가
 * 좌변=본 테이블 별칭(ALIAS), 우변=그 join 의 별칭으로 기본 해석한다. 다중 join 체인에선 후속 join 의
 * ON 이 앞서 묶인 임의 별칭(예: 두 번째 테이블)을 좌·우변으로 가리킬 수 있어 별칭을 함께 싣는다.
 */
export type JoinOn =
  | { leftField: string; rightField: string; leftAlias?: string; rightAlias?: string }
  | { and: JoinOn[] };

/** select 별칭 한 항목 — 어느 alias(본 테이블 또는 조인)의 어느 컬럼을 어떤 결과 별칭으로 실을지. */
export interface JoinSelectItem {
  /** 컬럼이 속한 QueryBuilder 별칭(본 테이블 별칭 또는 join 별칭). */
  alias: string;
  /** 컬럼명. */
  field: string;
  /** 응답 행에 인라인할 결과 별칭. */
  as: string;
}

/**
 * join 명세 — 본 테이블(A)에 다른 테이블(B)을 묶는 범용 지시. shared 는 엔티티 메타를 모르므로 호출자
 * (빌더)가 repoB 메타데이터에서 테이블명을 뽑아 이 형태로 조립해 실행기에 준다.
 *
 * 실행기는 type 에 따라 inner/leftJoin 하고, on 등식을 식별자로 조립하며(스코프는 B 측 ON 에 병합해 같은
 * 테넌트만 매칭), select 항목을 가상 컬럼으로 실어 응답 행에 인라인한다(0043 표시 인라인과 동형).
 */
export interface JoinSpec {
  /** 조인 대상 테이블명(B). */
  table: string;
  /** B 의 QueryBuilder 별칭. */
  as: string;
  /** inner | left. */
  type: JoinType;
  /** ON 등식 트리 — A 컬럼 = B 컬럼(복합은 and). */
  on: JoinOn;
  /** 결과 행에 인라인할 select 별칭 목록. 비면 A 엔티티 행만(B 는 필터/정렬 전용). */
  select: JoinSelectItem[];
}

/** join where 의 단일 조건 — 어느 alias 의 어느 컬럼을 어떤 연산자·값으로 거를지(alias 한정). */
export interface AliasCondition {
  /** 조건 컬럼이 속한 QueryBuilder 별칭(본 테이블 또는 join). */
  alias: string;
  /** 컬럼명. */
  field: string;
  /** 비교 연산자 토큰(16종 재사용). */
  op: QueryOp;
  /** 비교 값 — where 와 동일 규약(in=배열·between=[lo,hi]·isNull/isNotNull 불필요). */
  value?: unknown;
}

/**
 * join where 조건 트리 — 단일 alias 한정 조건이거나 자식들을 AND/OR 로 묶은 그룹. WhereNode 와 동형이나
 * leaf 가 alias 를 함께 실어 양쪽 테이블 컬럼을 한 트리에서 거른다(컬럼명 기반 FindOperator 가 alias 를
 * 못 실어 별도 트리). 실행기가 operators 레지스트리(havingSql/havingParams)로 alias.컬럼 SQL 을 렌더한다.
 */
export type JoinWhereNode = AliasCondition | { and: JoinWhereNode[] } | { or: JoinWhereNode[] };

/** join 정렬 한 키 — alias.컬럼 기준 오름/내림차순. 양쪽 테이블 컬럼을 정렬 기준으로 쓸 수 있다. */
export interface JoinSort {
  /** 정렬 컬럼이 속한 QueryBuilder 별칭. */
  alias: string;
  /** 정렬 컬럼명. */
  field: string;
  /** 정렬 방향. */
  dir: 'asc' | 'desc';
}

/** 한 페이지 join 조회 선언 — alias 한정 where·정렬·페이징(전부 선택). join 자체는 JoinSpec 이 별도로 준다. */
export interface JoinQuerySpec {
  /** alias 한정 조건 트리 — 미지정이면 조건 없음(스코프만). */
  where?: JoinWhereNode;
  /** alias 한정 정렬 키 목록 — 앞에서부터 우선. */
  orderBy?: JoinSort[];
  /** 1-base 페이지 번호. */
  page?: number;
  /** 페이지당 행 수. */
  size?: number;
}

/** 집계 함수 토큰 — count·sum·avg·min·max. SQL 함수명은 실행기 레지스트리 한 곳에서만 매핑된다. */
export type AggregateFn = 'count' | 'sum' | 'avg' | 'min' | 'max';

/**
 * 집계 항목 하나 — 어떤 집계 함수를, 어떤 컬럼에, 어떤 별칭으로 낼지. count 는 field 를 생략하면
 * count(*)(행 수)이고, 주면 count(field)(비-null 수). 별칭 as 가 결과 집계 행의 키가 된다.
 */
export interface AggregateItem<T> {
  /** 집계 함수 토큰. */
  fn: AggregateFn;
  /** 집계 대상 컬럼 — count 는 생략 가능(=count(*)), 나머지는 필수. */
  field?: keyof T & string;
  /** 결과 집계 행에서 이 집계값을 담을 키(별칭). having·orderBy 가 이 별칭을 가리킨다. */
  as: string;
}

/** having 단일 조건 — 집계 별칭(또는 그룹키)에 건 비교. WhereNode 와 동형이나 field 가 집계 별칭이다. */
export interface HavingCondition {
  /** 비교 대상 — 집계 항목의 별칭(as) 또는 그룹 키. */
  field: string;
  /** 비교 연산자 토큰(16종 재사용). */
  op: QueryOp;
  /** 비교 값 — where 와 동일 규약(in=배열·between=[lo,hi]·isNull/isNotNull 불필요). */
  value?: unknown;
}

/**
 * having 조건 트리 — 단일 조건이거나 자식들을 AND/OR 로 묶은 그룹. WhereNode 와 동형이나 leaf 가
 * 집계 별칭을 가리키는 HavingCondition 이다(컬럼 기반 FindOperator 가 안 맞아 별도 트리).
 */
export type HavingNode = HavingCondition | { and: HavingNode[] } | { or: HavingNode[] };

/** 집계 결과 정렬 한 키 — 그룹 키 또는 집계 별칭(ref)을 기준으로 오름/내림차순. */
export interface AggregateSort {
  /** 정렬 기준 — 그룹 키 또는 집계 항목의 별칭. */
  ref: string;
  /** 정렬 방향. */
  dir: 'asc' | 'desc';
}

/**
 * 집계 조회 선언 — 엔티티 행이 아니라 그룹키+집계값의 집계 행을 낸다(QuerySpec 과 결과 모델이 다름).
 * where(0042 재사용)로 모집단을 좁히고, groupBy 로 묶고, aggregates 로 집계하고, having 으로 그룹을
 * 거르고, orderBy 로 정렬한다.
 */
export interface AggregateSpec<T> {
  /** 집계 전 행 필터 — QuerySpec.where 와 동일 규약(배열=암묵 AND·트리=AND/OR). */
  where?: Condition<T>[] | WhereNode<T>;
  /** 그룹 키 목록 — 비면 전체를 한 그룹으로 집계(GROUP BY 없음). */
  groupBy: (keyof T & string)[];
  /** 집계 항목 목록 — 각각 결과 집계 행의 한 컬럼이 된다. */
  aggregates: AggregateItem<T>[];
  /** 그룹 필터 — 집계값 기준 조건(HAVING). 미지정이면 모든 그룹. */
  having?: HavingNode;
  /** 정렬 키 목록 — 그룹 키/집계 별칭 기준, 앞에서부터 우선. */
  orderBy?: AggregateSort[];
}

/**
 * 집계 결과 행 — { 그룹키..., 집계별칭... } 의 평면 맵으로 엔티티 행이 아니다.
 * 집계값 타입은 node-pg 가 PG 타입을 직렬화하는 방식 그대로다(count/sum=문자열·avg=문자열·min/max=
 * 원 컬럼 타입). 호출자가 의미에 맞게 해석한다 — 정밀도 보존을 위해 실행기는 임의 숫자 변환을 하지 않는다.
 */
export type AggregateRow = Record<string, unknown>;
