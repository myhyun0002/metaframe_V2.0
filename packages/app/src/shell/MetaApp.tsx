import { IonApp, IonContent, IonPage, IonRouterOutlet, IonTabs, setupIonicReact } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { Redirect, Route } from 'react-router-dom';
import type { ShellConfigInput } from '../lib/config/config';
import { resolveShellConfig } from '../lib/config/config';
import type { MetaClient } from '../lib/api/client';
import { createApiMetaClient } from '../lib/api/client';
import type { AuthClient } from '../lib/auth/auth';
import { createSessionAuthClient } from '../lib/auth/auth';
import type { SurfaceResolver } from '../lib/surface/surface';
import { createLocalSurfaceResolver } from '../lib/surface/surface';
import type { ScreenGlob } from '../screens/registry';
import { createScreenRegistry } from '../screens/registry';
import { ShellProvider, useShell } from './shell-context';
import { AppTabBar } from './AppTabBar';
import { MoreScreen } from './MoreScreen';
import { LoginScreen } from './LoginScreen';
import { ScreenHost } from '../screens/ScreenHost';
import { EmptyView, ErrorView, LoadingView } from './StateView';
import { MORE_PATH } from './routes';

// Ionic React 런타임 1회 초기화 — 모드·전환 애니메이션 등록(앱 전체 한 번).
setupIonicReact();

/**
 * 모바일 앱 셸(L1 공개 진입점) — 메타 주도 셸을 한 컴포넌트로 조립한다.
 *
 * 무엇: 설정·화면 glob 를 받아 Ionic 앱(하단 탭바 + 라우터 + 화면 호스트)을 세운다. 메뉴 메타로 라우트가
 *       동적으로 생기고, 미인증이면 로그인으로 가드된다(화면 추가 = 메타 insert 의 모바일판·§0 정체성).
 * 역할: 포트(메타·인증·표면)는 기본 어댑터를 제공하되 props 로 재정의 가능하다(§8.2·§8.4 확장 지점).
 *       내비는 하단 탭바(IonTabs) — 표면 트리 최상위 화면이 탭이 되고, 나머지는 더보기(MoreScreen)로 떨어진다.
 * 운영: 소비 앱(L2)이 자기 화면 glob(`import.meta.glob('./screens/*.tsx')`)와 설정을 넘겨 부팅한다.
 *       Ionic CSS(core/structure/typography)와 토큰·테마 CSS 는 소비 앱이 import 한다(셸은 컴포넌트만).
 */
export interface MetaAppProps {
  config: ShellConfigInput;
  // L2 가 `import.meta.glob('./screens/*.tsx')` 로 만든 화면 로더 맵(빌드 시점 확정·셸에 주입).
  screens: ScreenGlob;
  // 포트 재정의(선택) — 미지정이면 기본 어댑터(세션 인증·apiFetch 메타·localStorage 표면)를 쓴다.
  meta?: MetaClient;
  auth?: AuthClient;
  surfaceResolver?: SurfaceResolver;
}

export function MetaApp(props: MetaAppProps) {
  const config = resolveShellConfig(props.config);
  const registry = createScreenRegistry(props.screens);
  // 미인증(401)이면 로그인 화면이 뜨도록 location 을 /login 으로 보낸다(셸 단일 처리).
  const meta = props.meta ?? createApiMetaClient({ apiBaseUrl: config.apiBaseUrl, onUnauthorized: redirectToLogin });
  const auth = props.auth ?? createSessionAuthClient(config.apiBaseUrl);
  const surfaceResolver =
    props.surfaceResolver ?? createLocalSurfaceResolver(config.defaultSurface, window.localStorage);

  return (
    <IonApp>
      <ShellProvider config={config} meta={meta} auth={auth} surfaceResolver={surfaceResolver} registry={registry}>
        <IonReactRouter>
          <ShellTabs />
        </IonReactRouter>
      </ShellProvider>
    </IonApp>
  );
}

/** 미인증 시 location 을 /login 으로 보낸다 — 메타 클라이언트의 401 콜백. */
function redirectToLogin(): void {
  if (window.location.hash !== '#/login') window.location.assign('#/login');
}

/**
 * 하단 탭바 셸 — IonTabs 안에 IonRouterOutlet(정적 Route 자식)과 AppTabBar(IonTabBar)를 둔다.
 *
 * IonRouterOutlet 은 IonTabs 직계 자식이어야 Ionic 이 outlet 으로 인식한다(래퍼 컴포넌트로 감싸면 throw).
 * 그래서 이 컴포넌트가 IonTabs 와 outlet 을 함께 들고, 라우트도 여기서 짠다. AppTabBar 는 IonTabsContext 로
 * 연결돼 래퍼여도 동작한다. 미인증/로그인 땐 탭바를 CSS 로 숨긴다(단일 IonTabs 유지 — outlet 리마운트 0).
 *
 * 라우트 규칙: 로그인·더보기는 정적, 보호 화면은 메뉴 메타에서 동적으로 만든다. IonRouterOutlet 직접 자식에
 * boolean false 가 섞이면 내부 스택 매니저가 라우팅을 통째로 죽이므로, 미인증일 땐 `principal && ...`(false
 * 산출) 대신 빈 배열을 매핑해 falsy 자식을 아예 만들지 않는다.
 */
function ShellTabs() {
  const { authResolved, principal, routes, config } = useShell();
  // 홈 리다이렉트 대상 — 설정 homePath 가 라우트에 있으면 그것, 없으면 첫 화면.
  const homeTarget = routes.find((r) => r.path === config.homePath)?.path ?? routes[0]?.path;

  return (
    <IonTabs>
      <IonRouterOutlet id="mf-router-outlet">
      <Route exact path="/login">
        {/* 이미 로그인 상태로 /login 에 오면 홈으로 돌려보낸다. */}
        {authResolved && principal && homeTarget ? <Redirect to={homeTarget} /> : <LoginScreen />}
      </Route>

      {/* 더보기 — 셸 화면(메뉴 아님). 정적 라우트라 falsy 자식을 만들지 않는다. */}
      <Route exact path={MORE_PATH}>
        <MoreScreen />
      </Route>

      {/* 인증 사용자 한정 화면 라우트 — 메뉴 메타에서 동적으로 생성한다(미인증이면 빈 배열). */}
      {(principal ? routes : []).map((route) => (
        <Route key={route.path} exact path={route.path}>
          <ScreenHost route={route} />
        </Route>
      ))}

      {/* 루트 — 인증 확인 전엔 대기(폴백), 미인증이면 로그인으로, 인증이면 홈으로(홈 없으면 빈 상태). */}
      <Route exact path="/">
        {!authResolved ? (
          <FallbackPage />
        ) : !principal ? (
          <Redirect to="/login" />
        ) : homeTarget ? (
          <Redirect to={homeTarget} />
        ) : (
          <FallbackPage />
        )}
      </Route>

      {/* 매칭 안 된 경로 — 미인증이면 로그인, 인증이면 메뉴 상태(로딩/빈/에러)를 안내. */}
      <Route>
        {!authResolved ? <FallbackPage /> : !principal ? <Redirect to="/login" /> : <FallbackPage />}
      </Route>
      </IonRouterOutlet>
      <AppTabBar />
    </IonTabs>
  );
}

/** 인증·메뉴 상태에 따른 폴백 페이지 — 로딩·빈·에러 3상태(§7.5). */
function FallbackPage() {
  const { authResolved, status, refresh } = useShell();
  return (
    <IonPage>
      <IonContent className="ion-padding">
        {!authResolved || status === 'loading' ? (
          <LoadingView />
        ) : status === 'error' ? (
          <ErrorView onRetry={refresh} />
        ) : (
          <EmptyView />
        )}
      </IonContent>
    </IonPage>
  );
}
