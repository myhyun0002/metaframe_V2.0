import { Grid } from '@metaframe/web/components/data-grid/grid';
import { MasterDetail } from '@metaframe/web/components/grid/master-detail';
import type { ServerGridControlsProps } from '@metaframe/web/components/data-grid/server-grid-controls';
import {
  defaultGridSort,
  toGridColumns,
  toSearchFilters,
  type DefaultGridSort,
} from '@metaframe/web/lib/grid/columns';
import { mergeInitValues } from '@metaframe/web/lib/grid/search-init';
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
 * 화면 메타 + 현재 URL 쿼리로 서버 소스 그리드(source='server')의 props 한 벌을 만든다 — 한 페이지를
 * 서버에서 fetch 하고 menu_columns 를 그리드 컬럼·검색 명세로 매핑한다. grid 템플릿(GridScreen)과
 * 좌측에 같은 서버 그리드를 두는 커스텀 화면(계정 관리 등)이 이 한 곳을 공유한다(조립 중복 방지).
 * resourceUrl 이 없으면(메타 오설정) null 을 돌려 호출 쪽이 친절 실패로 안내하게 한다(§7.6).
 */
export async function buildServerGridProps(
  meta: ScreenMeta,
  searchParams: TemplateProps['searchParams'],
): Promise<ServerGridControlsProps | null> {
  const { menu, columns } = meta;
  if (!menu.resourceUrl) return null;

  const searchFilters = toSearchFilters(columns);
  // URL 키가 있으면 URL 권위, 없으면 메타 검색 초기값(searchInitVal)을 기본으로 — 폼 표시와 같은 한 쌍.
  const filters = mergeInitValues(searchParams, searchFilters);
  // 메타 기본 정렬(sortRank) — 서버 조회와 클라 표시(nuqs 기본값)에 같은 값을 꽂는다(단일 출처).
  const defaultSort = defaultGridSort(columns);
  const query = toGridQuery(searchParams, menu.pageSize, filters, defaultSort);
  const page = await getGridPage(menu.resourceUrl, query, menu.path);

  return {
    columns: toGridColumns(columns),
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
  const masterProps = await buildServerGridProps(meta, searchParams);

  if (!masterProps) {
    return (
      <ScreenFailure title={messages.screen.noResource.title} body={messages.screen.noResource.body} />
    );
  }

  const { menu } = meta;

  // 본문 상단에 페이지 제목(메뉴명)을 두지 않는다 — 현재 위치는 탭바·브레드크럼이 알린다(vben main 동형).
  // 그리드가 콘텐츠 영역을 가장자리까지 통째로 채우고 내부에서만 스크롤한다(외부 스크롤 0·sticky 헤더는 Grid 안에서).
  // 셸 콘텐츠 래퍼의 공통 패딩(p-6·24px)을 그리드 화면에서만 상쇄한다(대시보드·워크스페이스는 p-6 유지):
  //  -m-6 으로 사방 24px 를 당기고, h-[calc(100%+3rem)] 로 높이를 상하 패딩(48px)만큼 키워 콘텐츠 영역을
  //  빈틈없이 채운다 — h-full(패딩 제외 높이)만 쓰면 위·아래 패딩 폭만큼 빈 여백이 남기 때문이다.
  //  master-detail 도 이 안에 있어 한 번에 적용된다.
  return (
    <div className="-m-6 h-[calc(100%_+_3rem)] min-h-0">
      {meta.details.length > 0 ? (
        <MasterDetail
          layout={menu.detailLayout}
          splitRatio={menu.splitRatio}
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
