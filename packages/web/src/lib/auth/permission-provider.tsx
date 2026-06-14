'use client';

import * as React from 'react';
import { canFor, toPermissionPrincipal, type MeLike, type PermissionPrincipal } from './can';

/**
 * 권한 게이팅의 React 배선 — 순수 코어 canFor 를 두 컨텍스트(계정 권한 + 현재 화면 base)로 감싼다.
 *
 * 역할: 셸 루트가 PermissionProvider 로 현재 계정의 권한(me)을 한 번 깔고, 화면 엔진이
 *       ScreenPermissionScope 로 그 화면의 권한 베이스(menuPermissionBase)를 중첩으로 더한다. 커스텀 화면은
 *       useCan() 으로 두 컨텍스트를 합쳐 `can('delete')` 처럼 묻는다 — 화면 컨텍스트에서 CRUD 토큰만 적으면
 *       `{base}:delete` 로 자동 결합된다.
 * 운영: Provider 가 없거나 me 가 null(미인증/미도입)이면 빈 권한이라 모든 게이팅이 닫힌다(super 우회도 없음).
 *       게이팅은 opt-in — 화면이 useCan 을 import 해 분기할 때만 효과가 있고, 안 쓰면 영향 0. 이건 클라
 *       가시성/UX 전용이며 최종 강제는 서버가 한다.
 */

// 화면 무관 계정 권한 — Provider 가 채운다. 기본값은 빈 권한(Provider 미배선 시 게이팅 닫힘).
const PrincipalContext = React.createContext<PermissionPrincipal>({
  isSuper: false,
  isAdmin: false,
  permissionKeys: new Set(),
});

// 현재 화면의 권한 베이스 — ScreenPermissionScope 가 채운다. 화면 밖이면 null(CRUD 결합 불가).
const BaseContext = React.createContext<string | null>(null);

/** 셸 루트가 현재 계정(me)의 권한을 깐다 — me 는 서버(RSC)에서 /auth/me 로 받아 주입한다(미인증=null). */
export function PermissionProvider({
  me,
  children,
}: {
  me: MeLike | null;
  children: React.ReactNode;
}) {
  // me 가 바뀔 때만 권한 셋을 다시 만든다(렌더마다 새 Set 생성 방지).
  const principal = React.useMemo(() => toPermissionPrincipal(me), [me]);
  return <PrincipalContext.Provider value={principal}>{children}</PrincipalContext.Provider>;
}

/** 화면 엔진이 그 화면의 권한 베이스를 중첩으로 더한다 — 커스텀 화면 컨텐츠를 감싼다. base 없으면 CRUD 결합 불가. */
export function ScreenPermissionScope({
  base,
  children,
}: {
  base: string | null;
  children: React.ReactNode;
}) {
  return <BaseContext.Provider value={base}>{children}</BaseContext.Provider>;
}

/**
 * 화면 무관 권한(플래그·보유 키 셋)을 그대로 돌려준다 — base 결합 없이 위임 경계 표시(grantableScreens·
 * grantableActions)처럼 화면 단위가 아닌 계산이 필요한 곳이 쓴다. Provider 미배선이면 빈 권한.
 */
export function usePermissionPrincipal(): PermissionPrincipal {
  return React.useContext(PrincipalContext);
}

/**
 * 두 컨텍스트(계정 권한 + 화면 base)를 합쳐 canFor 를 호출하는 판정 함수를 돌려준다.
 * 화면에서  const can = useCan();  if (can('delete')) {...}  처럼 쓴다.
 */
export function useCan(): (token: string) => boolean {
  const principal = React.useContext(PrincipalContext);
  const base = React.useContext(BaseContext);
  return React.useCallback(
    (token: string) => canFor({ ...principal, base }, token),
    [principal, base],
  );
}
