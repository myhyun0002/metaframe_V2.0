import { EntityColumnDef } from './entity-def';
import {
  comparableValue,
  deserializeValue,
  sanitizeWriteValues,
  stripHiddenColumns,
} from './row-codec';

/** 테스트용 컬럼 정의 — 이름과 값 종류만 의미 있다. */
function column(name: string, colType: EntityColumnDef['colType']): EntityColumnDef {
  return {
    id: 'c-' + name, entityId: 'e1', name, description: null, colType,
    colSize: null, nullable: true, pk: false, rank: 0, uniqRank: null, term: null,
  };
}

describe('row-codec (와이어 값 변환 순수 함수)', () => {
  it('역직렬화 — number 는 숫자로, boolean 은 불리언으로, 빈 값은 null 로', () => {
    expect(deserializeValue('number', '42')).toBe(42);
    expect(deserializeValue('number', '')).toBeNull();
    expect(deserializeValue('boolean', 'true')).toBe(true);
    expect(deserializeValue('boolean', 'false')).toBe(false);
    expect(deserializeValue('string', 7)).toBe('7');
    expect(() => deserializeValue('number', 'abc')).toThrow(/숫자만/);
  });

  it('쓰기 정제 — 메타에 없는 키와 표준 컬럼 키는 버리고(서버 권위) 보낸 키만 변환한다', () => {
    const columns = [column('title', 'string'), column('price', 'number')];
    const values = sanitizeWriteValues(columns, {
      title: '의자',
      price: '1000',
      domain_id: 999, // 클라이언트가 보내도 무시(위변조 차단).
      creator_id: 'fake',
      unknown_field: 'x', // 화이트리스트 밖 — 무시.
    });
    expect(values).toEqual({ title: '의자', price: 1000 });
  });

  it('응답 정제 — 테넌트·감사 컬럼을 떼고 식별·시각 컬럼은 남긴다', () => {
    const row = stripHiddenColumns({
      id: 'r1', title: '의자', domain_id: 1, creator_id: null, updater_id: null,
      created_at: 'ts', updated_at: 'ts',
    });
    expect(row).toEqual({ id: 'r1', title: '의자', created_at: 'ts', updated_at: 'ts' });
  });

  it('비교값 추출 — 날짜류는 epoch 숫자로(수치 gte/lte 비교 축), null 은 빈 문자열', () => {
    const epoch = Date.parse('2026-06-06T00:00:00Z');
    expect(comparableValue('datetime', new Date(epoch))).toBe(epoch);
    expect(comparableValue('date', '2026-06-06T00:00:00Z')).toBe(epoch);
    expect(comparableValue('number', 5)).toBe(5);
    expect(comparableValue('boolean', true)).toBe(1);
    expect(comparableValue('string', null)).toBe('');
  });
});
