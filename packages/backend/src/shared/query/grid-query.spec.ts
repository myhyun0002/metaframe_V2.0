import { applyGridQuery, GridQueryOptions, parseGridFilters } from './grid-query';

interface Row {
  name: string;
  score: number;
}

const rows: Row[] = [
  { name: '나이키', score: 30 },
  { name: '휠라', score: 50 },
  { name: '푸마', score: 40 },
  { name: '아디다스', score: 10 },
  { name: '구찌', score: 20 },
];

const opts: GridQueryOptions<Row> = {
  filterable: {
    // 이름 부분일치(like) — URL 키 = 컬럼명
    name: { op: 'like', extract: (r) => r.name },
    // 점수 하한(gte) — URL 키 = 컬럼명_gte
    score_gte: { op: 'gte', extract: (r) => r.score },
    // 점수 상한(lte) — URL 키 = 컬럼명_lte
    score_lte: { op: 'lte', extract: (r) => r.score },
    // 점수 멀티 선택(in) — 콤마 결합 값 중 하나와 일치(OR)
    score: { op: 'in', extract: (r) => r.score },
  },
  sortKeys: {
    name: (r) => r.name,
    score: (r) => r.score,
  },
  defaultSort: 'score',
  defaultDir: 'desc',
  defaultSize: 2,
};

describe('applyGridQuery', () => {
  it('쿼리가 비면 기본 정렬·기본 페이지 크기로 첫 페이지를 낸다', () => {
    const page = applyGridQuery(rows, {}, opts);

    expect(page.total).toBe(5);
    expect(page.items.map((r) => r.name)).toEqual(['휠라', '푸마']); // score desc, size 2
  });

  it('빈 필터 배열은 무동작(기존 동작 보존)', () => {
    const page = applyGridQuery(rows, { filters: [] }, opts);

    expect(page.total).toBe(5);
    expect(page.items.map((r) => r.name)).toEqual(['휠라', '푸마']);
  });

  it('page 로 다음 페이지를 슬라이스한다(total 은 전체 기준 고정)', () => {
    const page = applyGridQuery(rows, { page: 2, size: 2 }, opts);

    expect(page.total).toBe(5);
    expect(page.items.map((r) => r.name)).toEqual(['나이키', '구찌']);
  });

  it('like 필터는 대상 필드를 부분일치(대소문자 무시)로 거른다', () => {
    const page = applyGridQuery(rows, { filters: [{ field: 'name', op: 'like', value: '아' }] }, opts);

    expect(page.total).toBe(1);
    expect(page.items.map((r) => r.name)).toEqual(['아디다스']);
  });

  it('gte 필터는 추출값이 하한 이상인 행만 남긴다', () => {
    const page = applyGridQuery(
      rows,
      { filters: [{ field: 'score_gte', op: 'gte', value: 40 }], size: 5 },
      opts,
    );

    expect(page.total).toBe(2); // 휠라50, 푸마40
    expect(page.items.map((r) => r.name)).toEqual(['휠라', '푸마']);
  });

  it('여러 필터는 AND 로 결합한다(범위 = gte + lte 두 필터)', () => {
    const page = applyGridQuery(
      rows,
      {
        filters: [
          { field: 'score_gte', op: 'gte', value: 20 },
          { field: 'score_lte', op: 'lte', value: 40 },
        ],
        size: 5,
      },
      opts,
    );

    expect(page.total).toBe(3); // 30, 40, 20
    expect(page.items.map((r) => r.score).sort((a, b) => a - b)).toEqual([20, 30, 40]);
  });

  it('in 필터는 콤마 결합 값 중 하나와 정확일치하는 행만 남긴다(OR)', () => {
    const page = applyGridQuery(
      rows,
      { filters: [{ field: 'score', op: 'in', value: '30, 40' }], size: 5 },
      opts,
    );

    expect(page.total).toBe(2); // 나이키30, 푸마40 (공백은 trim)
    expect(page.items.map((r) => r.name)).toEqual(['푸마', '나이키']);
  });

  it('in 필터에 값이 1개면 eq 와 동치다', () => {
    const page = applyGridQuery(
      rows,
      { filters: [{ field: 'score', op: 'in', value: '50' }], size: 5 },
      opts,
    );

    expect(page.total).toBe(1);
    expect(page.items.map((r) => r.name)).toEqual(['휠라']);
  });

  it('in 필터는 어느 값과도 일치하지 않으면 전부 거른다', () => {
    const page = applyGridQuery(
      rows,
      { filters: [{ field: 'score', op: 'in', value: '999,888' }], size: 5 },
      opts,
    );

    expect(page.total).toBe(0);
  });

  it('화이트리스트에 없는 field 필터는 무시한다(클라 필드명 불신)', () => {
    const page = applyGridQuery(
      rows,
      { filters: [{ field: 'evil', op: 'like', value: 'x' }], size: 5 },
      opts,
    );

    expect(page.total).toBe(5); // 무시 → 전체
  });

  it('op 는 클라가 보낸 값이 아니라 화이트리스트의 것을 쓴다(백엔드 권위)', () => {
    // 클라가 name 필드에 gte 를 우겨도, 화이트리스트의 name.op=like 로만 적용된다.
    const page = applyGridQuery(
      rows,
      { filters: [{ field: 'name', op: 'gte', value: '아' }], size: 5 },
      opts,
    );

    expect(page.items.map((r) => r.name)).toEqual(['아디다스']); // like 로 거름
  });

  it('빈 문자열 값 필터는 무시한다(검색칸 비움)', () => {
    const page = applyGridQuery(
      rows,
      { filters: [{ field: 'name', op: 'like', value: '  ' }], size: 5 },
      opts,
    );

    expect(page.total).toBe(5);
  });

  it('sort+dir 로 허용 필드 정렬한다', () => {
    const page = applyGridQuery(rows, { sort: 'name', dir: 'asc', size: 5 }, opts);

    expect(page.items.map((r) => r.name)).toEqual(['구찌', '나이키', '아디다스', '푸마', '휠라']);
  });

  it('허용 목록에 없는 sort 는 무시하고 기본 정렬로 떨어진다(백엔드 화이트리스트)', () => {
    const page = applyGridQuery(rows, { sort: 'evil; DROP', size: 5 }, opts);

    expect(page.items.map((r) => r.name)).toEqual(['휠라', '푸마', '나이키', '구찌', '아디다스']);
  });

  it('잘못된 dir 은 기본 방향으로 떨어진다', () => {
    const page = applyGridQuery(rows, { sort: 'score', dir: 'sideways' as never, size: 5 }, opts);

    expect(page.items.map((r) => r.name)).toEqual(['휠라', '푸마', '나이키', '구찌', '아디다스']);
  });

  it('0·음수·소수 page/size 는 무시하고 기본값으로 떨어진다', () => {
    const page = applyGridQuery(rows, { page: 0, size: -3 }, opts);

    expect(page.items.map((r) => r.name)).toEqual(['휠라', '푸마']); // 기본 size 2, 1페이지
  });

  it('범위를 벗어난 page 는 마지막 페이지로 clamp 한다(빈 결과 아님, total 유지)', () => {
    // 5건·size 2 → lastPage=3. page 99 요청은 3페이지(마지막 1건)로 떨어진다.
    const page = applyGridQuery(rows, { page: 99, size: 2 }, opts);

    expect(page.total).toBe(5);
    expect(page.items.map((r) => r.name)).toEqual(['아디다스']); // score desc 정렬의 마지막 행
  });

  it('초과 page clamp 후에도 정상 범위 page 는 불변이다(회귀 0)', () => {
    // page=2, size=2 → start=20 규칙(정상 슬라이스) 그대로
    const page = applyGridQuery(rows, { page: 2, size: 2 }, opts);

    expect(page.total).toBe(5);
    expect(page.items.map((r) => r.name)).toEqual(['나이키', '구찌']);
  });

  it('전체가 0건이면 lastPage=1 — 초과 page 도 빈 첫 페이지로 떨어진다', () => {
    const page = applyGridQuery(
      rows,
      { filters: [{ field: 'score', op: 'in', value: '999' }], page: 99, size: 2 },
      opts,
    );

    expect(page.total).toBe(0);
    expect(page.items).toEqual([]);
  });

  it('입력 배열을 변형하지 않는다(부수효과 없음)', () => {
    const input = [...rows];
    applyGridQuery(input, { sort: 'name', dir: 'asc' }, opts);

    expect(input.map((r) => r.name)).toEqual(rows.map((r) => r.name));
  });
});

describe('parseGridFilters', () => {
  it('화이트리스트 키에 값이 있으면 GridFilter 로, op 는 화이트리스트 것으로 채운다', () => {
    const filters = parseGridFilters(
      { name: '아디다스', score_gte: '40', sort: 'name', page: '2' },
      opts.filterable,
    );

    expect(filters).toEqual([
      { field: 'name', op: 'like', value: '아디다스' },
      { field: 'score_gte', op: 'gte', value: '40' },
    ]);
  });

  it('화이트리스트에 없는 키·빈 값은 필터로 만들지 않는다', () => {
    const filters = parseGridFilters(
      { evil: 'x', name: '', score_lte: '  ' },
      opts.filterable,
    );

    expect(filters).toEqual([]);
  });
});
