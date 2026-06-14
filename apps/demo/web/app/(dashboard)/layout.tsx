import Link from 'next/link';
import { Boxes } from 'lucide-react';
import { CommandPaletteProvider } from '@metaframe/web/components/layout/command-palette';
import { AppShell } from '@metaframe/web/components/layout/app-shell';
import { Breadcrumb } from '@metaframe/web/components/layout/breadcrumb';
import { HeaderActions } from '@metaframe/web/components/layout/header-actions';
import { getMenuTree, getMyAuth } from '@metaframe/web/lib/api';
import { PermissionProvider } from '@metaframe/web/lib/auth/permission-provider';
import { toNavItems, toNavTree } from '@metaframe/web/lib/nav';
import { DemoOptionSources } from '@/lib/demo-option-sources';
import { AccountActionModals } from '@/components/account-action-modals';
import { RoleActionModals } from '@/components/role-action-modals';
import { messages } from '@/lib/messages';

// 데모 알림 — 알림 벨 위젯의 표본 데이터(도메인 중립). 실제 서비스는 서버 알림을 같은 형태로 공급한다.
const DEMO_NOTIFICATIONS = [
  { id: '1', title: '환영합니다', content: '워크스페이스가 준비됐어요.', date: '방금', read: false },
  { id: '2', title: '새 역할 부여', content: '관리자 역할이 부여됐어요.', date: '10분 전', read: false },
  { id: '3', title: '리포트 생성 완료', content: '주간 리포트가 만들어졌어요.', date: '1시간 전', read: true },
];

/**
 * 어드민 앱 셸 레이아웃 — vben 7 레이아웃 모드 셸(AppShell) 위에 데모 화면을 얹는다(§7.0 A).
 *
 * 역할: 모든 대시보드 화면이 공유하는 셸. 서버에서 메뉴 트리(GET /menus)를 받아 두 형태로 만든다 —
 * 사이드바·헤더·믹스드 메뉴는 그룹 트리, 브레드크럼은 평면 화면 목록. 메뉴는 코드가 아니라 DB 메타가
 * 출처다. 셸의 껍데기(레이아웃·트랜지션)는 vben 이지만 알맹이(메뉴 네비·헤더 위젯·본문 그리드)는 그대로
 * 동작한다. 데모 브랜딩("metaframe demo")은 로고·HeaderActions props 로 주입한다(프레임워크 기본값+재정의
 * §8.4). 각 페이지는 본문(children, 캐치올 엔진)에만 들어온다.
 * 운영: 메뉴 fetch 가 실패해도 셸은 빈 네비로 살아남고(getMenuTree 가 []로 떨어뜨림), 본문의 화면이
 * 연결 실패를 error 경계로 안내한다.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // 메뉴 트리와 현재 사용자의 인증 상태(인증 호스트면 principal+권한, 아니면 null)를 함께 받는다.
  const [tree, auth] = await Promise.all([getMenuTree(), getMyAuth()]);
  const me = auth?.principal ?? null; // 셸 계정 표기(이름·플래그)는 principal 만 쓴다.
  const navItems = toNavItems(tree); // 평면(⌘K·브레드크럼)
  const navTree = toNavTree(tree); // 그룹 트리(사이드바·헤더·믹스드 메뉴)

  return (
    <PermissionProvider me={auth}>
    <CommandPaletteProvider items={navItems}>
      {/* 데모 원격 옵션 소스 등록(렌더 출력 0) — 검색 select 동적 선택지 스모크용 */}
      <DemoOptionSources />
      {/* 계정 관리 그리드 버튼(account-*) 동작 등록 + 입력 모달 호스트(추가·비번·역할) */}
      <AccountActionModals />
      {/* 역할 관리 그리드 버튼/버튼 컬럼(role-*) 동작 등록 + 모달 호스트(생성·권한·담당 계정) */}
      <RoleActionModals />
      <AppShell
        navTree={navTree}
        navItems={navItems}
        affixPaths={['/dashboard']}
        logo={
          // 상호명(로고) 클릭 = 기본 화면(/dashboard)으로 — 어드민 관례의 "홈" 도착지.
          <Link
            href="/dashboard"
            className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Boxes className="h-5 w-5 shrink-0 text-primary" />
            <span className="truncate text-sm font-semibold">{messages.app.name}</span>
          </Link>
        }
        breadcrumb={<Breadcrumb items={navItems} />}
        headerActions={
          <HeaderActions
            account={me ? { name: me.name, loginId: me.loginId } : null}
            isSuper={me?.isSuper ?? false}
            isAdmin={me?.isAdmin ?? false}
            notifications={DEMO_NOTIFICATIONS}
          />
        }
      >
        {children}
      </AppShell>
    </CommandPaletteProvider>
    </PermissionProvider>
  );
}
