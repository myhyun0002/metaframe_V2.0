import { classifyDdl, isTypeConversionFailure, scopePlanToTable, summarizeDdl } from './ddl-plan';

describe('ddl-plan (DDL 계획 스코프·분류 순수 함수)', () => {
  it('스코프 — 대상 테이블을 따옴표 식별자로 참조하는 문장만 골라낸다', () => {
    const plan = [
      'CREATE TABLE "widgets" ("id" uuid NOT NULL)',
      'ALTER TABLE "gadgets" ADD "memo" character varying(255)',
      'CREATE INDEX "IDX_x" ON "widgets" ("name")',
    ];
    expect(scopePlanToTable(plan, 'widgets')).toEqual([plan[0], plan[2]]);
    // 부분 일치(widgets_old 등)는 따옴표 경계 때문에 안 잡힌다.
    expect(scopePlanToTable(['ALTER TABLE "widgets_old" ADD "x" text'], 'widgets')).toEqual([]);
  });

  it('가산적 변경(CREATE/ADD/INDEX)은 파괴적 0 으로 분류된다', () => {
    const result = classifyDdl([
      'CREATE TABLE "widgets" ("id" uuid NOT NULL)',
      'ALTER TABLE "widgets" ADD "memo" character varying(255)',
      'CREATE UNIQUE INDEX "IDX_u" ON "widgets" ("name")',
    ]);
    expect(result.destructive).toEqual([]);
    expect(result.renameSuspected).toBe(false);
  });

  it('DROP COLUMN·타입 변경은 파괴적으로 분류된다(모르는 문장도 파괴적 취급=안전 우선)', () => {
    const result = classifyDdl([
      'ALTER TABLE "widgets" DROP COLUMN "memo"',
      'ALTER TABLE "widgets" ALTER COLUMN "price" TYPE integer',
    ]);
    expect(result.destructive).toHaveLength(2);
    expect(result.renameSuspected).toBe(false);
  });

  it('서로 다른 이름의 DROP COLUMN 과 ADD 가 같이 계획되면 rename 의심으로 표시한다', () => {
    const result = classifyDdl([
      'ALTER TABLE "widgets" DROP COLUMN "old_name"',
      'ALTER TABLE "widgets" ADD "new_name" character varying(255)',
    ]);
    expect(result.renameSuspected).toBe(true);
    expect(result.typeChanged).toEqual([]);
  });

  it('같은 이름의 drop+add 쌍(=타입 변경 재생성)은 값 변환 보존형(USING)으로 재작성된다', () => {
    const result = classifyDdl([
      'ALTER TABLE "widgets" DROP COLUMN "price"',
      'ALTER TABLE "widgets" ADD "price" character varying(255) NOT NULL',
    ]);
    expect(result.statements).toEqual([
      'ALTER TABLE "widgets" ALTER COLUMN "price" TYPE character varying(255) USING "price"::character varying(255)',
      'ALTER TABLE "widgets" ALTER COLUMN "price" SET NOT NULL',
    ]);
    expect(result.typeChanged).toEqual(['price']);
    expect(result.renameSuspected).toBe(false); // 타입 변경이지 rename 이 아니다.
    expect(result.destructive).toHaveLength(2); // 여전히 confirm 게이트 대상.
  });

  it('nullable 타입 변경은 DROP NOT NULL 로 수렴하고, 무관한 가산 ADD 는 그대로 남는다', () => {
    const result = classifyDdl([
      'ALTER TABLE "widgets" DROP COLUMN "due"',
      'ALTER TABLE "widgets" ADD "due" date',
      'ALTER TABLE "widgets" ADD "memo" text',
    ]);
    expect(result.statements).toEqual([
      'ALTER TABLE "widgets" ALTER COLUMN "due" TYPE date USING "due"::date',
      'ALTER TABLE "widgets" ALTER COLUMN "due" DROP NOT NULL',
      'ALTER TABLE "widgets" ADD "memo" text',
    ]);
    expect(result.renameSuspected).toBe(false); // 짝 없는 add 만으론 rename 이 아니다.
  });

  it('summarizeDdl — 계획 SQL 을 평이한 한국어 요약으로 바꾼다(모르는 문장은 원문 유지)', () => {
    expect(
      summarizeDdl([
        'CREATE TABLE "widgets" ("id" uuid NOT NULL)',
        'ALTER TABLE "widgets" ADD "memo" text',
        'ALTER TABLE "widgets" DROP COLUMN "memo"',
        'ALTER TABLE "widgets" RENAME COLUMN "a" TO "b"',
        'ALTER TABLE "widgets" ALTER COLUMN "price" TYPE numeric USING "price"::numeric',
        'ALTER TABLE "widgets" ALTER COLUMN "price" SET NOT NULL',
        'ALTER TABLE "widgets" ADD CONSTRAINT "UQ_x" UNIQUE ("title")',
        'CREATE UNIQUE INDEX "IDX_u" ON "widgets" ("name")',
        'VACUUM "widgets"', // 모르는 문장 — 원문 그대로(숨기지 않는다)
      ]),
    ).toEqual([
      "'widgets' 테이블 만들기",
      "'memo' 컬럼 추가",
      "'memo' 컬럼 삭제 — 그 컬럼의 데이터도 함께 삭제돼요",
      "'a' 컬럼 이름을 'b' 으로 바꾸기 (데이터 유지)",
      "'price' 값 종류를 numeric 로 변경 — 기존 값은 변환해 보존해요",
      "'price' 컬럼을 'NULL 비허용'으로 변경",
      '유니크 제약 추가 (title)',
      '인덱스 추가',
      'VACUUM "widgets"',
    ]);
  });

  it('isTypeConversionFailure — PG 데이터 예외(22xxx)·캐스트 불가만 변환 실패로 본다', () => {
    expect(isTypeConversionFailure('22P02')).toBe(true); // invalid text representation
    expect(isTypeConversionFailure('42846')).toBe(true); // cannot cast
    expect(isTypeConversionFailure('42804')).toBe(true); // datatype mismatch
    expect(isTypeConversionFailure('23505')).toBe(false); // unique 위반은 변환 실패가 아니다.
    expect(isTypeConversionFailure(undefined)).toBe(false);
  });
});
