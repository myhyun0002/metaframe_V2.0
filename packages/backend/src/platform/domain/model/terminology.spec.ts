import { buildTermMap, resolveTerm, termKey, Terminology } from './terminology';

describe('termKey', () => {
  it('카테고리와 이름을 {category}.{name} 키로 합친다', () => {
    expect(termKey('menu', 'brands')).toBe('menu.brands');
    expect(termKey('label', 'brandName')).toBe('label.brandName');
    expect(termKey('button', 'export')).toBe('button.export');
  });
});

describe('buildTermMap', () => {
  it('용어 목록을 {category}.{name}→value 맵으로 만든다', () => {
    const terms: Terminology[] = [
      { category: 'menu', name: 'brands', locale: 'ko-KR', value: '브랜드 랭킹' },
      { category: 'label', name: 'brandName', locale: 'ko-KR', value: '브랜드' },
    ];
    const map = buildTermMap(terms);
    expect(map['menu.brands']).toBe('브랜드 랭킹');
    expect(map['label.brandName']).toBe('브랜드');
  });
});

describe('resolveTerm', () => {
  const map = buildTermMap([
    { category: 'label', name: 'brandName', locale: 'ko-KR', value: '브랜드' },
  ]);

  it('등록된 키는 값과 missing=false 를 돌려준다', () => {
    expect(resolveTerm(map, 'label', 'brandName')).toEqual({ text: '브랜드', missing: false });
  });

  it('미등록 키는 ⚠{category}.{name} 마커와 missing=true 를 돌려준다(빈 문자열·침묵 금지)', () => {
    expect(resolveTerm(map, 'menu', 'unknown')).toEqual({ text: '⚠menu.unknown', missing: true });
  });
});
