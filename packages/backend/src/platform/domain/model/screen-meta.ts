import { Menu } from './menu';
import { MenuColumn } from './menu-column';
import { MenuButton } from './menu-button';
import { MenuDetail, MenuDetailButton, MenuDetailColumn } from './menu-detail';
import { CodeMap, CommonCodeDetail } from './common-code';
import { resolveTerm, resolveTermKey, TermMap, termKey } from './terminology';

/** 코드 선택지 1개 — name=저장되는 코드값·description=표시명. code-combo 셀·드롭다운이 소비한다. */
export type CodeOption = Pick<CommonCodeDetail, 'name' | 'description' | 'rank'>;

/** 화면 메타에 실리는 컬럼 — 공통코드 바인딩 컬럼은 옵션(코드값 목록)이 baked-in 된다. */
export type ScreenColumn = MenuColumn & { options?: CodeOption[] };
export type ScreenDetailColumn = MenuDetailColumn & { options?: CodeOption[] };

/** 상세(자식) 섹션 한 개의 렌더 메타 — 섹션 정의 + 자식 컬럼·버튼(마스터와 같은 해석 적용). */
export interface ScreenDetail {
  detail: MenuDetail;
  columns: ScreenDetailColumn[];
  buttons: MenuDetailButton[];
}

/** 상세 섹션 조립 입력 — 저장소에서 읽은 원본 행들(섹션·자식 컬럼·자식 버튼 평면 배열). */
export interface ScreenDetailSource {
  sections: MenuDetail[];
  columns: MenuDetailColumn[];
  buttons: MenuDetailButton[];
}

/**
 * 화면 한 장의 렌더 메타 — 화면 엔진이 소비하는 조립 뷰(메뉴 + 컬럼 + 버튼 + 상세 섹션).
 * 컬럼은 그리드 표시 순서, 버튼은 표시 순서로 정렬돼 들어오고, 라벨(menu.label·column.label·button.text)은
 * 용어 맵에서, 공통코드 바인딩 컬럼의 options 는 코드 맵에서 해석돼 채워진 상태로 들어온다.
 */
export interface ScreenMeta {
  menu: Menu;
  columns: ScreenColumn[];
  buttons: MenuButton[];
  details: ScreenDetail[];
}

/**
 * 화면 메뉴 1건과 그에 딸린 컬럼·버튼·상세 섹션을 렌더용 ScreenMeta 로 조립한다 — 순수 함수(I/O 없음).
 *
 * 무엇: GetScreenMeta 가 path 로 찾은 메뉴 + 그 컬럼들 + 버튼들(+ 상세 섹션들)을 한 객체로 합치고,
 *       라벨을 용어 맵에서(menu.label=menu.{name}·column.label=명시 키 term 없으면 label.{name}·
 *       button.text=명시 키 term 없으면 button.{name}), 공통코드 바인딩 컬럼의 options 를 코드 맵에서 해석해 채운다.
 * 규칙: 컬럼은 gridRank 오름차순(null=숨김은 뒤로), 동률이면 name asc / 버튼(마스터·상세 모두)은 rank asc,
 *       동률이면 name asc / 상세 섹션은 name asc(고유 rank 없음). 상세 컬럼·버튼도 같은 용어·코드 해석을 거친다.
 * 운영: 엔진이 이 결과를 그대로 DataGrid 컬럼·툴바(·자식 그리드)로 매핑한다. 입력 배열·객체는 변경하지
 *       않는다(복사 정렬·해석). 옵션이 baked-in 이므로 공통코드 쓰기는 화면 메타 캐시도 함께 무효화한다.
 */
export function assembleScreenMeta(
  menu: Menu,
  columns: MenuColumn[],
  buttons: MenuButton[],
  terms: TermMap,
  codes: CodeMap = {},
  details: ScreenDetailSource = { sections: [], columns: [], buttons: [] },
): ScreenMeta {
  // 컬럼 공통 해석 — 라벨(용어 맵) + 공통코드 바인딩이면 options(코드 맵). 마스터·상세가 공유한다.
  const resolveColumn = <T extends MenuColumn | MenuDetailColumn>(column: T) => ({
    ...column,
    label: resolveTermKey(terms, columnTermKey(column)).text,
    options: codeOptionsFor(column, codes),
  });
  // 버튼 공통 해석 — 표시 문구(용어 맵·유효 키 term ?? button.{name}). 마스터·상세가 공유한다.
  const resolveButton = <T extends MenuButton | MenuDetailButton>(button: T) => ({
    ...button,
    text: resolveTermKey(terms, buttonTermKey(button)).text,
  });
  return {
    menu: { ...menu, label: resolveTerm(terms, 'menu', menu.name).text },
    columns: [...columns].sort(byGridOrder).map(resolveColumn),
    buttons: [...buttons].sort(byButtonOrder).map(resolveButton),
    details: [...details.sections].sort(byName).map((section) => ({
      detail: section,
      columns: details.columns
        .filter((column) => column.menuDetailId === section.id)
        .sort(byGridOrder)
        .map(resolveColumn),
      buttons: details.buttons
        .filter((button) => button.menuDetailId === section.id)
        .sort(byButtonOrder)
        .map(resolveButton),
    })),
  };
}

/** 컬럼 라벨의 용어 키 — 명시 키(term)가 우선, 없으면 관례 키 label.{name} 파생(기존 동작 보존). */
export function columnTermKey(column: Pick<MenuColumn, 'term' | 'name'>): string {
  return column.term ?? termKey('label', column.name);
}

/** 버튼 문구의 용어 키 — 명시 키(term)가 우선, 없으면 관례 키 button.{name} 파생(컬럼 해석과 동형). */
export function buttonTermKey(button: Pick<MenuButton, 'term' | 'name'>): string {
  return button.term ?? termKey('button', button.name);
}

/**
 * 컬럼들이 바인딩한 공통코드 그룹명 목록(중복 제거) — 조립 전에 코드 맵을 한 번에 읽기 위한 수집.
 * refType='CommonCode' + refName 이 있는 컬럼만 대상이다(OptionSet 은 프론트 정적 세트라 제외).
 */
export function codeGroupsOf(columns: Array<Pick<MenuColumn, 'refType' | 'refName'>>): string[] {
  return [
    ...new Set(
      columns
        .filter((column) => column.refType === 'CommonCode' && column.refName)
        .map((column) => column.refName!),
    ),
  ];
}

/** 공통코드 바인딩 컬럼의 옵션 — 코드 맵에서 그 그룹의 코드값(이미 rank 순)을 추려 싣는다. 비바인딩=미지정. */
function codeOptionsFor(
  column: Pick<MenuColumn, 'refType' | 'refName'>,
  codes: CodeMap,
): CodeOption[] | undefined {
  if (column.refType !== 'CommonCode' || !column.refName) return undefined;
  // 그룹이 비었거나 미시드여도 빈 목록으로 싣는다 — 프론트가 "준비 중"이 아니라 빈 선택지로 정직하게 그린다.
  return (codes[column.refName] ?? []).map(({ name, description, rank }) => ({ name, description, rank }));
}

/** 컬럼 정렬: gridRank 오름차순(null 은 맨 뒤), 동률이면 name asc. */
function byGridOrder(a: Pick<MenuColumn, 'gridRank' | 'name'>, b: Pick<MenuColumn, 'gridRank' | 'name'>): number {
  const ra = a.gridRank ?? Number.POSITIVE_INFINITY;
  const rb = b.gridRank ?? Number.POSITIVE_INFINITY;
  if (ra !== rb) return ra - rb;
  return byName(a, b);
}

/** 버튼 정렬(마스터·상세 공용): rank 오름차순, 동률이면 name asc(name 은 안정적·locale 무관). */
function byButtonOrder(a: Pick<MenuButton, 'rank' | 'name'>, b: Pick<MenuButton, 'rank' | 'name'>): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  return byName(a, b);
}

/** name 오름차순 — 고유 순서 컬럼이 없는 상세 섹션의 결정적 정렬. */
function byName(a: Pick<MenuColumn, 'name'>, b: Pick<MenuColumn, 'name'>): number {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}
