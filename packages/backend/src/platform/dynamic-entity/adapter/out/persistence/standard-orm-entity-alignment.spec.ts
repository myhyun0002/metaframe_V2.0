import { getMetadataArgsStorage } from 'typeorm';
import { BaseOrmEntity } from '../../../../../shared/persistence/base-orm-entity';
import { StandardOrmEntity } from '../../../../../shared/persistence/standard-orm-entity';
import { STANDARD_COLUMN_NAMES } from '../../../domain/model/dynamic-schema';

/**
 * 정적·동적 단일 표준 정합 테스트 — StandardOrmEntity(+BaseOrmEntity 타임스탬프)가 선언하는
 * DB 컬럼 집합이 동적 엔티티 엔진의 표준 컬럼(STANDARD_COLUMN_NAMES)과 정확히 일치함을 고정한다.
 * 어느 한쪽에 컬럼이 추가/삭제돼 표준이 갈라지면 이 테스트가 깨진다.
 */
describe('StandardOrmEntity 표준 정합', () => {
  // 데코레이터가 메타데이터 스토리지에 등록한 해당 클래스 소유 컬럼들의 DB 컬럼명을 모은다.
  const dbColumnNames = (target: Function): string[] =>
    getMetadataArgsStorage()
      .columns.filter((column) => column.target === target)
      .map((column) => column.options.name ?? column.propertyName);

  it('베이스 2단(Standard+Base)의 컬럼 집합 = STANDARD_COLUMN_NAMES', () => {
    const declared = [...dbColumnNames(StandardOrmEntity), ...dbColumnNames(BaseOrmEntity)];
    expect([...declared].sort()).toEqual([...STANDARD_COLUMN_NAMES].sort());
  });
});
