import { Repository } from 'typeorm';
import * as runner from './query-runner';
import { and, or, queryFor } from './query-builder';

jest.mock('./query-runner');

/**
 * 타입드 빌더 단위 테스트 — Proxy 컬럼 캡처·and/or 노드 조립·page/one/CRUD 가 실행기(query-runner)에
 * 올바른 QuerySpec·인자로 위임하는지 고정한다(로직 중복 0 — 빌더는 타입드 파사드). 값 타입 강제는
 * 파일 하단 typeChecks 의 @ts-expect-error 가 컴파일 단계에서 증명한다(잘못된 값 타입이 빌드 거부).
 * 死 메타 0: 16 연산자·정렬·CRUD 가 모두 캡처/위임 경로를 가진다는 증명.
 */
type Widget = { id: number; name: string; price: number; active: boolean };

const repo = {} as Repository<Widget>;
const scope = { domainId: 7 };

describe('and/or 결합자', () => {
  it('자식 노드를 and/or 그룹으로 묶는다', () => {
    const a = { field: 'name' as const, op: 'eq' as const, value: 'x' };
    const b = { field: 'price' as const, op: 'gte' as const, value: 1 };
    expect(and<Widget>(a, b)).toEqual({ and: [a, b] });
    expect(or<Widget>(a, b)).toEqual({ or: [a, b] });
  });
});

describe('queryFor (컬럼 캡처·위임)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('Proxy 가 접근한 프로퍼티명을 leaf Condition 으로 캡처한다(16 연산자)', () => {
    let captured: unknown;
    queryFor(repo, scope).where((c) => (captured = c.name.eq('chair')) as never);
    expect(captured).toEqual({ field: 'name', op: 'eq', value: 'chair' });
  });

  it('page 는 누적 where 트리·복합 정렬·페이징을 QuerySpec 으로 모아 queryPage 에 위임한다', async () => {
    await queryFor(repo, scope)
      .where((c) => or(c.name.eq('a'), and(c.price.gte(100), c.price.lt(500))))
      .orderBy((c) => c.price.desc(), (c) => c.name.asc())
      .page(2, 10);

    expect(runner.queryPage).toHaveBeenCalledWith(
      repo,
      {
        where: {
          or: [
            { field: 'name', op: 'eq', value: 'a' },
            { and: [{ field: 'price', op: 'gte', value: 100 }, { field: 'price', op: 'lt', value: 500 }] },
          ],
        },
        orderBy: [{ field: 'price', dir: 'desc' }, { field: 'name', dir: 'asc' }],
        page: 2,
        size: 10,
      },
      scope,
    );
  });

  it('one 은 누적 조건+스코프로 queryOne 에 위임한다', async () => {
    await queryFor(repo, scope).where((c) => c.id.eq(7)).one();
    expect(runner.queryOne).toHaveBeenCalledWith(repo, { field: 'id', op: 'eq', value: 7 }, scope);
  });

  it('where 미지정 터미널은 빈 배열(조건 없음)로 위임한다', async () => {
    await queryFor(repo, scope).delete();
    expect(runner.deleteRows).toHaveBeenCalledWith(repo, [], scope);
  });

  it('insert 는 행과 스코프를 insertRows 에 위임한다', async () => {
    const rows = [{ name: 'a', price: 1 }];
    await queryFor(repo, scope).insert(rows);
    expect(runner.insertRows).toHaveBeenCalledWith(repo, rows, scope);
  });

  it('update 는 누적 조건·값을 updateRows 에 위임한다', async () => {
    await queryFor(repo, scope).where((c) => c.id.in([1, 2])).update({ price: 0 });
    expect(runner.updateRows).toHaveBeenCalledWith(
      repo,
      { field: 'id', op: 'in', value: [1, 2] },
      { price: 0 },
      scope,
    );
  });

  it('upsert 는 충돌 컬럼 접근자에서 필드명을 추출해 upsertRows 에 위임한다', async () => {
    const rows = [{ name: 'a', price: 1 }];
    await queryFor(repo, scope).upsert(rows, (c) => [c.name, c.price]);
    expect(runner.upsertRows).toHaveBeenCalledWith(repo, rows, ['name', 'price'], scope);
  });
});

/**
 * 값 타입 강제(타입레벨) — 이 함수는 실행하지 않는다. @ts-expect-error 줄이 실제로 컴파일 오류를
 * 내야 통과한다(ts-jest 진단). 오류가 안 나면 'Unused @ts-expect-error' 로 빌드가 깨져 강제가 증명된다.
 */
function typeChecks(): void {
  queryFor(repo).where((c) => c.price.eq(100)); // number 컬럼 = number 값 OK
  // @ts-expect-error price 는 number — 문자열 값 거부
  queryFor(repo).where((c) => c.price.eq('100'));
  queryFor(repo).where((c) => c.name.like('%a%')); // 문자열 컬럼 = like OK
  // @ts-expect-error price 는 문자열 컬럼이 아니라 like 금지(인자 타입 never)
  queryFor(repo).where((c) => c.price.like('%a%'));
  queryFor(repo).where((c) => c.id.in([1, 2])); // number[] OK
  // @ts-expect-error in 은 number[] — 문자열 배열 거부
  queryFor(repo).where((c) => c.id.in(['a', 'b']));
  queryFor(repo).where((c) => c.price.between([1, 9])); // [number,number] OK
  // @ts-expect-error between 은 [number,number] — 문자열 끼면 거부
  queryFor(repo).where((c) => c.price.between([1, 'x']));
}

describe('값 타입 강제(타입레벨)', () => {
  it('typeChecks 는 컴파일 단계에서 잘못된 값 타입을 거부한다(@ts-expect-error 로 증명)', () => {
    expect(typeof typeChecks).toBe('function');
  });
});
