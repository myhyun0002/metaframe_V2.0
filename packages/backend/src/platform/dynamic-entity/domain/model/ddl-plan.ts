/**
 * DDL 계획 분류 순수 함수 — schemaBuilder().log() 가 뽑은 계획 SQL 의 "스코프·위험" 판정 단 한 곳.
 *
 * 무엇: 전용 DataSource 전체 diff 에서 대상 테이블 문장만 골라내고(스코프), 각 문장을
 *       가산적(자유 실행)/파괴적(기본 차단·confirm 필요)으로 가른다. TypeORM 은 타입 변경도
 *       rename 도 "drop+add"로 계획하므로 컬럼 이름으로 짝지어 구분한다 — 같은 이름 쌍=타입 변경
 *       (소실형 재생성 대신 값 변환 보존형 ALTER TYPE ... USING 으로 재작성), 서로 다른 이름의
 *       drop·add 동시=rename 의심(자동 실행=데이터 소실이라 confirm 으로도 차단).
 * 운영: DDL 게이트(ApplyEntityDdl)가 실행 직전에 호출한다. 분류를 모르는 문장은 파괴적으로
 *       취급한다(안전 우선 — confirm 으로만 실행).
 */

/** 분류된 DDL 계획 — 게이트가 실행/차단을 결정하는 데 필요한 전부. */
export interface ClassifiedDdlPlan {
  /** 대상 테이블 스코프 문장 전체(실행 후보 — 타입 변경은 USING 보존형으로 재작성됨) */
  statements: string[];
  /** 그중 파괴적 문장(있으면 confirm 없이 실행 금지) */
  destructive: string[];
  /** 서로 다른 이름의 DROP COLUMN 과 ADD 가 같이 계획됨 — rename 의심(confirm 으로도 자동 실행 금지) */
  renameSuspected: boolean;
  /** 값 변환 보존형으로 재작성된 컬럼 이름들 — 안내 문구·변환 실패 판정에 쓴다 */
  typeChanged: string[];
}

/** 가산적(자유 실행) 패턴 — 테이블/컬럼/제약/인덱스의 "추가"만. 여기 없는 문장은 전부 파괴적 취급. */
const ADDITIVE_PATTERNS: RegExp[] = [
  /^CREATE TABLE/i,
  /^CREATE (UNIQUE )?INDEX/i,
  /^ALTER TABLE .+ ADD /i,
  /^COMMENT ON/i,
];

/** 컬럼 1개 DROP 문장 — [1]=테이블 경로, [2]=컬럼 이름. */
const DROP_COLUMN_SQL = /^ALTER TABLE (.+) DROP COLUMN "([^"]+)"$/i;
/** 컬럼 1개 ADD 문장 — [1]=테이블 경로, [2]=컬럼 이름, [3]=타입 정의(ADD CONSTRAINT 는 안 잡힌다). */
const ADD_COLUMN_SQL = /^ALTER TABLE (.+) ADD "([^"]+)" (.+)$/i;

/** 전체 계획에서 대상 테이블을 참조하는 문장만 골라낸다(따옴표 식별자 정확 일치 — 2중 방어). */
export function scopePlanToTable(statements: string[], tableName: string): string[] {
  return statements.filter((sql) => sql.includes(`"${tableName}"`));
}

/** drop+add 재생성 계획을 값 변환 보존형으로 — ALTER TYPE ... USING 캐스트 + 널 허용 수렴. */
function conversionStatements(table: string, column: string, definition: string): string[] {
  const notNull = /\s+NOT NULL$/i.test(definition);
  const type = definition.replace(/\s+NOT NULL$/i, '').trim();
  return [
    `ALTER TABLE ${table} ALTER COLUMN "${column}" TYPE ${type} USING "${column}"::${type}`,
    `ALTER TABLE ${table} ALTER COLUMN "${column}" ${notNull ? 'SET' : 'DROP'} NOT NULL`,
  ];
}

/** 스코프된 문장들을 가산/파괴로 분류하고, 타입 변경을 보존형으로 재작성하고, rename 의심을 판정한다. */
export function classifyDdl(statements: string[]): ClassifiedDdlPlan {
  // 컬럼 단위 drop/add 를 이름으로 수집한다 — 짝 여부가 타입 변경/rename 의 구분 기준.
  const drops = new Map<string, number>();
  const adds = new Map<string, { index: number; table: string; definition: string }>();
  statements.forEach((sql, index) => {
    const drop = sql.match(DROP_COLUMN_SQL);
    if (drop) drops.set(drop[2], index);
    const add = sql.match(ADD_COLUMN_SQL);
    if (add) adds.set(add[2], { index, table: add[1], definition: add[3] });
  });

  // 같은 이름의 drop+add 쌍 = 타입/길이 변경 — drop 자리에 변환 보존문을 넣고 add 문장은 버린다.
  const replaced = new Map<number, string[]>();
  const removal = new Set<number>();
  const typeChanged: string[] = [];
  for (const [name, dropIndex] of drops) {
    const add = adds.get(name);
    if (!add) continue;
    replaced.set(dropIndex, conversionStatements(add.table, name, add.definition));
    removal.add(add.index);
    typeChanged.push(name);
  }
  const rewritten = statements.flatMap((sql, index) =>
    removal.has(index) ? [] : (replaced.get(index) ?? [sql]),
  );

  const destructive = rewritten.filter(
    (sql) => !ADDITIVE_PATTERNS.some((pattern) => pattern.test(sql.trim())),
  );
  // 짝 없는 drop 과 짝 없는 add 가 동시에 있으면 rename 의 전형(메타에서 이름만 바꾼 경우).
  const hasOrphanDrop = [...drops.keys()].some((name) => !adds.has(name));
  const hasOrphanAdd = [...adds.keys()].some((name) => !drops.has(name));
  return {
    statements: rewritten,
    destructive,
    renameSuspected: hasOrphanDrop && hasOrphanAdd,
    typeChanged,
  };
}

/** DDL 실행 실패가 "기존 값을 새 타입으로 변환 못 함"인지 — PG 데이터 예외(22xxx)·캐스트 불가(42846/42804). */
export function isTypeConversionFailure(code: unknown): boolean {
  return typeof code === 'string' && (/^22/.test(code) || code === '42846' || code === '42804');
}

/** 계획 SQL 패턴 → 평이한 한국어 요약(확인 다이얼로그용). 위에서부터 첫 매칭이 이긴다. */
const SUMMARY_RULES: Array<{ pattern: RegExp; text: (m: RegExpMatchArray) => string }> = [
  { pattern: /^CREATE TABLE "([^"]+)"/i, text: (m) => `'${m[1]}' 테이블 만들기` },
  { pattern: /DROP COLUMN "([^"]+)"/i, text: (m) => `'${m[1]}' 컬럼 삭제 — 그 컬럼의 데이터도 함께 삭제돼요` },
  { pattern: /RENAME COLUMN "([^"]+)" TO "([^"]+)"/i, text: (m) => `'${m[1]}' 컬럼 이름을 '${m[2]}' 으로 바꾸기 (데이터 유지)` },
  { pattern: /ALTER COLUMN "([^"]+)" TYPE (.+?) USING/i, text: (m) => `'${m[1]}' 값 종류를 ${m[2]} 로 변경 — 기존 값은 변환해 보존해요` },
  { pattern: /ALTER COLUMN "([^"]+)" SET NOT NULL/i, text: (m) => `'${m[1]}' 컬럼을 'NULL 비허용'으로 변경` },
  { pattern: /ALTER COLUMN "([^"]+)" DROP NOT NULL/i, text: (m) => `'${m[1]}' 컬럼을 'NULL 허용'으로 변경` },
  { pattern: /ADD CONSTRAINT .+ UNIQUE \(([^)]+)\)/i, text: (m) => `유니크 제약 추가 (${m[1].replace(/"/g, '')})` },
  { pattern: /^ALTER TABLE .+ ADD "([^"]+)"/i, text: (m) => `'${m[1]}' 컬럼 추가` },
  { pattern: /^CREATE (UNIQUE )?INDEX/i, text: () => '인덱스 추가' },
  { pattern: /^COMMENT ON/i, text: () => '설명(코멘트) 갱신' },
];

/** 계획 SQL → 사용자가 읽는 변경 요약 한 줄씩 — 모르는 문장은 원문 그대로 둔다(숨기지 않는다). */
export function summarizeDdl(statements: string[]): string[] {
  return statements.map((sql) => {
    const trimmed = sql.trim();
    for (const rule of SUMMARY_RULES) {
      const matched = trimmed.match(rule.pattern);
      if (matched) return rule.text(matched);
    }
    return trimmed;
  });
}
