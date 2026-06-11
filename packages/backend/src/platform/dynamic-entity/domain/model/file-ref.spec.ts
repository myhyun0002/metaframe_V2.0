import { collectReferencedFileIds } from './file-ref';
import { DynamicBulkChanges } from '../port/out/dynamic-entity-store';

/** 빈 변경 묶음에서 필요한 부분만 덮어쓴다. */
function changes(over: Partial<DynamicBulkChanges>): DynamicBulkChanges {
  return { created: [], updated: [], deleted: [], ...over };
}

/** file envelope 셀 문자열. */
function envelope(fileId: string): string {
  return JSON.stringify({ fileId, name: 'a.pdf', mime: 'application/pdf' });
}

describe('collectReferencedFileIds (순수)', () => {
  it('파일 컬럼이 없으면 빈 배열(추가 비용 0)', () => {
    expect(collectReferencedFileIds(changes({ created: [{ doc: envelope('f1') }] }), [])).toEqual([]);
  });

  it('created·updated 행의 file 컬럼에서 fileId 를 모은다', () => {
    const result = collectReferencedFileIds(
      changes({
        created: [{ doc: envelope('f1') }],
        updated: [{ id: 'r1', values: { doc: envelope('f2') } }],
      }),
      ['doc'],
    );
    expect(result.sort()).toEqual(['f1', 'f2']);
  });

  it('같은 파일을 여러 행이 참조해도 중복을 제거한다', () => {
    const result = collectReferencedFileIds(
      changes({ created: [{ doc: envelope('f1') }, { doc: envelope('f1') }] }),
      ['doc'],
    );
    expect(result).toEqual(['f1']);
  });

  it('빈 값·깨진 JSON·fileId 없는 envelope 는 조용히 건너뛴다', () => {
    const result = collectReferencedFileIds(
      changes({
        created: [
          { doc: '' },
          { doc: 'not-json' },
          { doc: JSON.stringify({ name: 'x' }) },
          { doc: envelope('f9') },
        ],
      }),
      ['doc'],
    );
    expect(result).toEqual(['f9']);
  });
});
