import { ColType, EntityColumnDef, EntityDef } from './entity-def';

/**
 * 동적 테이블 스키마 합성 순수 함수 모음 — "메타 → 실제 테이블 컬럼 구성"을 결정하는 단 한 곳.
 *
 * 무엇: col_type→PG 타입 매핑, 표준 기본 컬럼(id·domain_id·created/updated_at·creator/updater_id)
 *       자동 합성, 예약 이름 충돌 검증, uniq_rank→복합 unique 그룹 계산.
 * 역할: 사용자는 비즈니스 컬럼만 정의하고, 엔진이 메타 테이블들의 BaseOrmEntity 컨벤션을 동적
 *       테이블에도 보장한다. 어댑터(EntitySchema 구성·DDL)는 여기 산출물을 그대로 옮겨 적는다.
 * 운영: I/O·프레임워크 의존 0 — ms 단위 단위 테스트 대상. 합성 규칙 변경은 이 파일에서만 일어난다.
 */

/** col_type → PG 타입(우리가 정의하는 고정 계약 — 새 col_type=코드값+여기 한 줄). */
const PG_TYPE_BY_COL_TYPE: Record<ColType, string> = {
  string: 'varchar',
  text: 'text',
  number: 'numeric',
  boolean: 'boolean',
  date: 'date',
  // UTC 저장 — 표시 변환은 프론트 소관.
  datetime: 'timestamptz',
  // JSON 문자열 배열을 text 에 담는다 — 배열 참조 해석이 ::jsonb 가드로 풀어 읽는다.
  array: 'text',
  // 파일 참조 envelope(JSON 문자열)를 text 에 담는다 — files 원장이 권위·셀은 표시 캐시(array 동형).
  file: 'text',
};

/** JSON 배열을 담는 다값 col_type 인지 — 배열 참조 갈래 판별의 단일 출처(분기 흩지 않음). */
export function isArrayColType(colType: string): boolean {
  return colType === 'array';
}

// string 의 varchar 길이는 col_size 가 있을 때만 붙인다 — 미지정=길이 무제한 varchar.
// 기존 메타 테이블들이 전부 길이 없는 varchar 라(참조 동형), 편입 테이블과의 스키마 diff 도 0이 된다.

/** 엔진이 자동 합성하는 표준 컬럼 이름 6종 — 비즈니스 컬럼이 이 이름을 쓰면 거부한다. */
export const STANDARD_COLUMN_NAMES = [
  'id',
  'domain_id',
  'created_at',
  'updated_at',
  'creator_id',
  'updater_id',
] as const;

/** GET 응답에서 떼는 서버 권위 컬럼 — 테넌트·감사 값은 클라이언트가 알 필요도 보낼 권한도 없다. */
export const HIDDEN_RESPONSE_COLUMNS = ['domain_id', 'creator_id', 'updater_id'] as const;

/** 합성된 테이블 컬럼 1개 — 어댑터가 EntitySchema 컬럼으로 옮겨 적는 중립 명세(TypeORM 비의존). */
export interface DynamicColumnSpec {
  /** DB 컬럼명(=와이어 키 — 엔진은 이름을 변환하지 않는다) */
  name: string;
  /** 표준/비즈니스 구분 — 어댑터가 PK·자동시각·transformer 를 종류별로 붙인다 */
  kind: 'id-uuid' | 'id-bigint' | 'domain' | 'create-date' | 'update-date' | 'audit' | 'business';
  /** PG 타입 문자열 */
  pgType: string;
  /** varchar 길이(string 비즈니스 컬럼만) */
  length?: number;
  nullable: boolean;
  /** 비즈니스 컬럼의 값 종류(역직렬화·비교 추출용) — 표준 컬럼은 없음 */
  colType?: ColType;
}

/** col_type 하나를 PG 타입으로 — 모르는 값은 새 코드값이 매핑 없이 들어온 코드 결함이라 즉시 던진다. */
export function pgTypeOf(colType: string): string {
  const pgType = PG_TYPE_BY_COL_TYPE[colType as ColType];
  if (!pgType) {
    throw new Error(
      `col_type '${colType}' 의 PG 타입 매핑이 없어요. ENTITY_FIELD_TYPE 코드값과 PG_TYPE_BY_COL_TYPE 맵을 함께 늘려주세요.`,
    );
  }
  return pgType;
}

/** 비즈니스 컬럼 중 표준 컬럼 이름과 충돌하는 이름들 — 비면 통과. */
export function reservedNameViolations(columns: Pick<EntityColumnDef, 'name'>[]): string[] {
  const reserved = new Set<string>(STANDARD_COLUMN_NAMES);
  return columns.map((column) => column.name).filter((name) => reserved.has(name));
}

// PG 식별자로 안전한 이름 — DDL/쿼리에 그대로 들어가므로 이 패턴 밖 이름은 등록을 거부한다.
const SAFE_IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/** 테이블·컬럼 이름 중 PG 식별자로 못 쓰는 것들 — 비면 통과(따옴표·공백 류 주입 차단). */
export function identifierViolations(
  tableName: string,
  columns: Pick<EntityColumnDef, 'name'>[],
): string[] {
  return [tableName, ...columns.map((column) => column.name)].filter(
    (name) => !SAFE_IDENTIFIER.test(name),
  );
}

/** 표준 컬럼 6종의 명세 — id 는 def.id_type 을 따른다. */
function standardSpecs(def: Pick<EntityDef, 'idType'>): DynamicColumnSpec[] {
  return [
    def.idType === 'bigint'
      ? { name: 'id', kind: 'id-bigint', pgType: 'bigint', nullable: false }
      : { name: 'id', kind: 'id-uuid', pgType: 'uuid', nullable: false },
    { name: 'domain_id', kind: 'domain', pgType: 'bigint', nullable: false },
    { name: 'created_at', kind: 'create-date', pgType: 'timestamptz', nullable: false },
    { name: 'updated_at', kind: 'update-date', pgType: 'timestamptz', nullable: false },
    { name: 'creator_id', kind: 'audit', pgType: 'uuid', nullable: true },
    { name: 'updater_id', kind: 'audit', pgType: 'uuid', nullable: true },
  ];
}

/**
 * 테이블 컬럼 전체를 합성한다 = 표준 6종 + 비즈니스 컬럼(rank 순).
 * existingColumnNames 가 있으면 편입(adopt) 테이블 — 표준 컬럼은 실제 존재하는 것만 매핑한다
 * (편입 테이블의 스키마 소유는 기존이라 강제 부착하지 않는다). 비즈니스 컬럼은 메타가 권위라 전부 매핑.
 */
export function composeColumnSpecs(
  def: Pick<EntityDef, 'idType'>,
  columns: EntityColumnDef[],
  existingColumnNames?: string[],
): DynamicColumnSpec[] {
  const existing = existingColumnNames ? new Set(existingColumnNames) : null;
  const standard = standardSpecs(def).filter((spec) => !existing || existing.has(spec.name));
  const business = [...columns]
    .sort((a, b) => a.rank - b.rank)
    .map<DynamicColumnSpec>((column) => ({
      name: column.name,
      kind: 'business',
      pgType: pgTypeOf(column.colType),
      // varchar 만, col_size 를 줬을 때만 길이를 가진다(미지정=무제한·나머지 타입은 length 무의미).
      ...(column.colType === 'string' && column.colSize != null ? { length: column.colSize } : {}),
      nullable: column.nullable,
      colType: column.colType,
    }));
  return [...standard, ...business];
}

/** uniq_rank 가 같은 컬럼끼리 복합 unique 그룹을 만든다(그룹 내 정의 순서=rank 순). */
export function composeUniqueGroups(columns: EntityColumnDef[]): string[][] {
  const groups = new Map<number, string[]>();
  for (const column of [...columns].sort((a, b) => a.rank - b.rank)) {
    if (column.uniqRank == null) continue;
    const group = groups.get(column.uniqRank) ?? [];
    group.push(column.name);
    groups.set(column.uniqRank, group);
  }
  return [...groups.values()];
}
