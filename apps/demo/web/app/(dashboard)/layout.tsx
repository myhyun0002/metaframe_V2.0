import { CommandPaletteProvider } from '@metaframe/web/components/layout/command-palette';
import { AppTopbar } from '@metaframe/web/components/layout/app-topbar';
import { DesktopSidebar } from '@metaframe/web/components/layout/desktop-sidebar';
import { getMenuTree, getMe } from '@metaframe/web/lib/api';
import { toNavItems, toNavTree } from '@metaframe/web/lib/nav';
import { DemoOptionSources } from '@/lib/demo-option-sources';
import { AccountActionModals } from '@/components/account-action-modals';
import { RoleActionModals } from '@/components/role-action-modals';
import { messages } from '@/lib/messages';

/**
 * 어드민 앱 셸 레이아웃 — 사이드바 + 상단바 + 본문의 3구획(§7.0 A).
 *
 * 역할: 모든 대시보드 화면이 공유하는 셸. 서버에서 메뉴 트리(GET /menus)를 받아 두 형태로 만든다 —
 * 사이드바·모바일 시트는 그룹 트리(상위 MENU 접기/펼치기), ⌘K·브레드크럼은 평면 화면 목록. 메뉴는
 * 코드가 아니라 DB 메타가 출처다. 데모 브랜딩("metaframe demo")은 셸 컴포넌트 props 로 주입한다 —
 * 프레임워크 기본값+재정의(§8.4) 배선의 표본. 각 페이지는 본문(children, 캐치올 엔진)에만 들어온다.
 * 운영: 메뉴 fetch 가 실패해도 셸은 빈 네비로 살아남고(getMenuTree 가 []로 떨어뜨림), 본문의 화면이
 * 연결 실패를 error 경계로 안내한다.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // 메뉴 트리와 현재 사용자(인증 호스트면 principal, 아니면 null)를 함께 받는다.
  const [tree, me] = await Promise.all([getMenuTree(), getMe()]);
  const navItems = toNavItems(tree); // 평면(⌘K·브레드크럼)
  const navTree = toNavTree(tree); // 그룹 트리(사이드바·모바일 시트)

  return (
    <CommandPaletteProvider items={navItems}>
      {/* 데모 원격 옵션 소스 등록(렌더 출력 0) — 검색 select 동적 선택지 스모크용 */}
      <DemoOptionSources />
      {/* 계정 관리 그리드 버튼(account-*) 동작 등록 + 입력 모달 호스트(추가·비번·역할) */}
      <AccountActionModals />
      {/* 역할 관리 그리드 버튼/버튼 컬럼(role-*) 동작 등록 + 모달 호스트(생성·권한·담당 계정) */}
      <RoleActionModals />
      {/* 고정 뷰포트 셸: 바깥 스크롤 0 — 본문(그리드)만 내부 스크롤한다 */}
      <div className="flex h-dvh overflow-hidden">
        {/* 데스크톱 고정 사이드바(접기/펼치기) — 좁은 화면에선 숨고 상단바 햄버거(모바일 시트)로 대체 */}
        <DesktopSidebar items={navTree} brandName={messages.app.name} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <AppTopbar
            navItems={navItems}
            navTree={navTree}
            brandName={messages.app.name}
            brandTagline={messages.app.tagline}
            account={me ? { name: me.name, loginId: me.loginId } : null}
            isSuper={me?.isSuper ?? false}
            isAdmin={me?.isAdmin ?? false}
          />
          {/* 본문은 남은 높이를 채우고(flex-1 min-h-0) 넘치면 자식이 안에서 스크롤한다 */}
          <main className="flex min-h-0 flex-1 flex-col overflow-hidden p-6">{children}</main>
        </div>
      </div>
    </CommandPaletteProvider>
  );
}
