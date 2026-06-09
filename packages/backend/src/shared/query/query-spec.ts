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
