import { Grid } from '@metaframe/web/components/data-grid/grid';
import { MasterDetail } from '@metaframe/web/components/grid/master-detail';
import {
  defaultGridSort,
  toGridColumns,
  toSearchFilters,
  type DefaultGridSort,
  type SearchFilter,
} from '@metaframe/web/lib/grid/columns';
import { getGridPage, type GridQuery, type ScreenMeta } from '@metaframe/web/lib/api';
import { messages } from '@metaframe/web/lib/messages';

/** 화면 엔진 템플릿이 공통으로 받는 props — 화면 메타 + 현재 URL 쿼리. */
export interface TemplateProps {
  meta: ScreenMeta;
  searchParams: Record<string, string | string[] | undefined>;
}

/**
 * 화면 컴포넌트의 공통 시그니처 — 내장 템플릿(grid 등)과 커스텀 화면(web/screens/*)이 모두 이 형태를 만족한다.
 * 서버 컴포넌트면 Promise<...> 를, 클라이언트('use client')면 동기 ReactNode 를 돌려줄 수 있어 엔진이 균일하게 렌더한다.
 */
export type ScreenComponent = (props: TemplateProps) => React.ReactNode | Promise<React.ReactNode>;

/** searchParams 한 칸을 문자열로(배열이면 첫 값). */
function str(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

/** searchParams 한 칸을 양의 정수로(아니면 undefined). */
function posInt(value: string | string[] | undefined): number | undefined {
  const s = str(value);
  if (s === undefined) return undefined;
  const n = Number(s);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

/** 검색 위젯 명세에서 현재 URL 의 컬럼별 필터 키-값을 추려 백엔드로 그대로 전달할 맵을 만든다. */
function collectFilters(
  searchParams: TemplateProps['searchParams'],
  searchFilters: SearchFilter[],
): Record<string, string> {
  const filters: Record<string, string> = {};
  for (const key of searchFilters.flatMap((f) => f.keys)) {
    const value = str(searchParams[key])?.trim();
    if (value) filters[key] = value;
  }
  return filters;
}

/** URL 쿼리 → 백엔드 그리드 쿼리. size 는 화면 기본 페이지 크기로, page 는 1 로 떨어뜨린다.
 *  URL 에 명시 sort 가 없으면 메타 기본 정렬(sortRank 최솟값 컬럼)을 적용한다 — 화면 표시(nuqs 기본값)와
 *  서버 조회가 같은 정렬을 보게 하는 한 쌍. 메타 기본도 없으면 백엔드 기본 정렬에 위임한다. */
function toGridQuery(
  searchParams: TemplateProps['searchParams'],
  pageSize: number,
  filters: Record<string, string>,
  defaultSort: DefaultGridSort | null,
): GridQuery {
  const sort = str(searchParams.sort);
  const dir = str(searchParams.dir);
  return {
    filters,
    sort: sort || defaultSort?.sort,
    // dir 은 sort 가 있을 때만 의미 — 명시 sort 면 URL dir(없으면 백엔드 기본), 메타 기본이면 그 방향.
    dir: dir === 'asc' || dir === 'desc' ? dir : sort ? undefined : defaultSort?.dir,
    page: posInt(searchParams.page) ?? 1,
    size: posInt(searchParams.size) ?? pageSize,
  };
}

/**
 * grid 템플릿 — 표/목록 화면 1장을 메타만으로 렌더하는 서버 컴포넌트.
 *
 * 역할: 화면 메타의 resourceUrl 을 현재 URL 쿼리(q/sort/dir/page/size)로 서버에서 fetch 해 한 페이지를
 * 받고, menu_columns 를 그리드 컬럼으로 매핑해 단일 Grid(source='server')에 넘긴다. → 새 표 화면은 코드가 아니라
 * menus+menu_columns 행으로 정의된다.
 * 운영: resourceUrl 이 없으면(메타 오설정) 친절한 실패 안내(§7.6)를 보인다. fetch 실패는 throw 되어
 * 상위 error 경계가 연결 실패를 안내하고, total 0 은 그리드가 빈 결과/검색 무매칭으로 구분한다.
 */
export async function GridScreen({ meta, searchParams }: TemplateProps) {
  const { menu, columns } = meta;

  if (!menu.resourceUrl) {
    return (
      <ScreenFailure title={messages.screen.noResource.title} body={messages.screen.noResource.body} />
    );
  }

  const searchFilters = toSearchFilters(columns);
  const filters = collectFilters(searchParams, searchFilters);
  // 메타 기본 정렬(sortRank) — 서버 조회와 클라 표시(nuqs 기본값)에 같은 값을 꽂는다(단일 출처).
  const defaultSort = defaultGridSort(columns);
  const query = toGridQuery(searchParams, menu.pageSize, filters, defaultSort);
  const page = await getGridPage(menu.resourceUrl, query);
  const gridColumns = toGridColumns(columns);

  // 마스터 그리드(서버 소스) props — 상세 섹션 유무와 무관하게 동일 계약(단일 그리드 본체).
  const masterProps = {
    columns: gridColumns,
    rows: page.items,
    total: page.total,
    idField: menu.idField,
    resourceUrl: menu.resourceUrl,
    saveUrl: menu.gridSaveUrl,
    searchFilters,
    pageSize: menu.pageSize,
    fixedColumns: menu.fixedColumns,
    buttons: meta.buttons,
    defaultSort,
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-6">
      <header className="shrink-0">
        <h1 className="text-xl font-bold tracking-tight">{menu.label}</h1>
        {menu.description && (
          <p className="mt-1 text-sm text-muted-foreground">{menu.description}</p>
        )}
      </header>
      {/* 그리드 영역이 남은 높이를 채운다(내부 스크롤은 Grid 안에서). 상세 섹션(details)이 있으면
          master-detail 합성으로 — 마스터 행 선택이 자식 조회로 이어진다(배치=detail_layout 데이터 주도). */}
      <div className="min-h-0 flex-1">
        {meta.details.length > 0 ? (
          <MasterDetail
            layout={menu.detailLayout}
            master={masterProps}
            details={meta.details.map((section) => ({
              detail: section.detail,
              columns: toGridColumns(section.columns),
              // 자식도 마스터와 동형 — 검색 명세(menu_detail_columns 검색 설정)·버튼(menu_detail_buttons)·기본 정렬.
              searchFilters: toSearchFilters(section.columns),
              buttons: section.buttons,
              defaultSort: defaultGridSort(section.columns),
            }))}
          />
        ) : (
          <Grid source="server" {...masterProps} />
        )}
      </div>
    </div>
  );
}

/** 화면 메타가 잘못됐을 때의 친절 실패 안내(§7.6 — 무슨 일·왜·이제 뭘). */
function ScreenFailure({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <p className="text-lg font-semibold text-destructive">{title}</p>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}
