import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { templates } from '@metaframe/web/components/grid/template-registry';
import { getMenuTree, getScreenMeta, type MenuNode } from '@metaframe/web/lib/api';
import { menuPermissionBase } from '@metaframe/web/lib/menu-entity';
import { ScreenPermissionScope } from '@metaframe/web/lib/auth/permission-provider';
import { toNavItems } from '@metaframe/web/lib/nav';
import { loadCustomScreen } from '@/lib/screens';
import { messages } from '@/lib/messages';

/**
 * 단일 제네릭 화면 엔진 — 모든 대시보드 경로를 받는 catch-all 페이지(RSC).
 *
 * 역할: URL path 로 화면 메타(GET /menus/screen)를 찾아 template 값으로 화면을 렌더한다.
 *   - template 이 내장 템플릿 키(grid 등)면 → 내장 컴포넌트(코드 0, 새 표 화면 = 메타 행).
 *   - 그 외엔 screens/ 하위 상대경로로 보고 codegen pageMap 에서 그 파일을 찾아 렌더한다(커스텀 화면도 메타 행만).
 * 루트(/)는 데모 홈으로 보내고, 메타가 없으면 친절한 404, 형식 미지정·화면 파일 없음이면 친절한 실패로 안내한다(§7.6).
 * 운영: force-dynamic 으로 매 요청마다 살아있는 백엔드의 메타·데이터를 반영한다.
 *   커스텀 화면이 렌더 중 throw 하면(데이터 fetch 실패 등) 상위 (dashboard)/error.tsx 경계가 잡는다(로드 실패와 구분).
 */
export const dynamic = 'force-dynamic';

interface ScreenPageProps {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

// 라우트 <title> 을 그 화면의 라벨로 채운다 — 루트 레이아웃 template 가 "· 앱이름" 을 붙인다.
// 메타를 못 찾으면(루트·404 등) title 을 비워 레이아웃 기본(앱 이름)으로 떨어진다.
export async function generateMetadata({ params }: ScreenPageProps): Promise<Metadata> {
  const { slug } = await params;
  const path = '/' + (slug ?? []).join('/');
  if (path === '/') return {};
  const meta = await getScreenMeta(path);
  if (!meta || meta.menu.menuType !== 'SCREEN') return {};
  return { title: meta.menu.label };
}

export default async function ScreenPage({ params, searchParams }: ScreenPageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const path = '/' + (slug ?? []).join('/');

  // 루트(/) 진입은 데모 홈(시드된 /dashboard 커스텀 화면)으로 보낸다 — 사이드바 로고 클릭과 같은 도착지.
  if (path === '/') {
    redirect('/dashboard');
  }

  const meta = await getScreenMeta(path);
  if (!meta) {
    notFound();
  }

  // 그룹(MENU) 경로로 직접 들어오면 그릴 화면이 없으므로 첫 자식 화면으로 보낸다(빈 본문 방지).
  // 사이드바에서 그룹을 누르는 것은 navigate 가 아니라 펼치기/접기라, 이 경로는 직접 URL 진입에만 닿는다.
  if (meta.menu.menuType !== 'SCREEN') {
    const tree = await getMenuTree();
    const firstChild = toNavItems(findChildren(tree, path))[0]?.href;
    if (firstChild) redirect(firstChild);
    notFound();
  }

  const template = (meta.menu.template ?? '').trim();

  // 형식 미지정(SCREEN 인데 template 비어 있음) = 메타 오설정 → 친절 실패.
  if (!template) {
    return (
      <ScreenFailure
        title={messages.screen.unknownTemplate.title}
        body={messages.screen.unknownTemplate.body(meta.menu.template)}
      />
    );
  }

  // 이 화면의 권한 베이스를 게이팅 컨텍스트로 깐다 — 커스텀 화면이 useCan('delete') 로 `{base}:delete` 를 묻는다.
  const base = menuPermissionBase(meta.menu);

  // ① 내장 템플릿 키(grid 등)면 그 컴포넌트로 렌더한다.
  const Builtin = templates[template];
  if (Builtin) {
    return (
      <ScreenPermissionScope base={base}>
        <Builtin meta={meta} searchParams={sp} />
      </ScreenPermissionScope>
    );
  }

  // ② 그 외엔 screens/ 상대경로 → codegen pageMap 에서 화면 파일을 찾아 렌더한다(레지스트리 등록 0).
  const CustomScreen = await loadCustomScreen(template);
  if (!CustomScreen) {
    return (
      <ScreenFailure
        title={messages.screen.screenFileNotFound.title}
        body={messages.screen.screenFileNotFound.body(template)}
      />
    );
  }

  return (
    <ScreenPermissionScope base={base}>
      <CustomScreen meta={meta} searchParams={sp} />
    </ScreenPermissionScope>
  );
}

/** 메뉴 트리에서 주어진 경로의 노드를 찾아 그 자식 목록을 돌려준다(없으면 빈 배열) — 그룹 첫 자식 redirect 용. */
function findChildren(tree: MenuNode[], path: string): MenuNode[] {
  for (const node of tree) {
    if (node.path === path) return node.children;
    const found = findChildren(node.children, path);
    if (found.length > 0) return found;
  }
  return [];
}

/** 엔진 단의 친절 실패 안내(§7.6) — 화면은 못 찾았지만 셸/원인/다음 행동은 보여준다. */
function ScreenFailure({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <p className="text-lg font-semibold text-destructive">{title}</p>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}
