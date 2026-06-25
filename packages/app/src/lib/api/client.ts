import type {
  MenuNode,
  ScreenMeta,
  GridPage,
  GridRow,
  GridQuery,
  VisionAnalyzeInput,
  VisionAnalyzeResult,
} from './meta-types';

/**
 * 백엔드 HTTP 메타 클라이언트(앱) — 모바일 셸의 유일한 백엔드 읽기 접점(§7.2).
 *
 * 무엇: 메뉴 트리·화면 메타·그리드 페이지를 백엔드 REST 에서 받는다(웹 lib/api 의 모바일 대응).
 * 역할: 웹과 달리 앱은 Capacitor WebView 의 브라우저 fetch 로 백엔드를 직접 친다(절대 URL·다른 origin).
 *       세션 쿠키를 싣기 위해 credentials:'include' 를 쓴다(cross-origin 쿠키 — 쿠키가 안 실리면 토큰
 *       AuthStrategy 폴백이 필요한 지점). 401(미인증)은 onUnauthorized 로 셸에 알려 로그인으로 보낸다.
 * 운영: 메뉴 조회에 표면(surface)을 실어(?device=) 표면별 메뉴를 받는다 — 미지정이면 전 표면(전체).
 */
export interface MetaClient {
  // 셸 드로어·라우팅이 그릴 메뉴 트리. surface 를 주면 그 표면 전용(+전 표면) 메뉴만 받는다.
  getMenuTree(surface?: string): Promise<MenuNode[]>;
  // 화면 1장의 렌더 메타(없으면 null — 호스트가 404 안내).
  getScreenMeta(path: string): Promise<ScreenMeta | null>;
  // 화면이 가리키는 리스트 계약 API 한 페이지.
  getGridPage(resourceUrl: string, query: GridQuery): Promise<GridPage<GridRow>>;
  // 이미지 한 장을 AI 비전 분석에 보낸다(POST /vision/analyze) — 키 없으면 백엔드가 mock 결과+안내를 돌려준다.
  analyzeImage(input: VisionAnalyzeInput): Promise<VisionAnalyzeResult>;
}

/** 메타 클라이언트 생성 옵션 — 백엔드 베이스 URL 과 미인증 콜백. */
export interface MetaClientOptions {
  apiBaseUrl: string;
  // 401 을 만났을 때 호출(셸이 로그인으로 보낸다). 미설정이면 401 도 일반 에러로 떨어진다.
  onUnauthorized?: () => void;
}

/** GridQuery 를 쿼리 문자열로 직렬화한다 — 빈 값은 싣지 않는다(웹 getGridPage 동형). */
function gridQueryString(query: GridQuery): string {
  const params = new URLSearchParams();
  if (query.filters) {
    for (const [key, value] of Object.entries(query.filters)) {
      if (value) params.set(key, value);
    }
  }
  if (query.sort) params.set('sort', query.sort);
  if (query.dir) params.set('dir', query.dir);
  if (query.page) params.set('page', String(query.page));
  if (query.size) params.set('size', String(query.size));
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/**
 * 기본 메타 클라이언트 — 브라우저 fetch(credentials include)로 백엔드를 직접 친다.
 * 셸 읽기(메뉴)는 회복형: 실패·미인증이면 빈 트리로 떨어져 셸 자체는 살아남는다(본문 화면 fetch 가 게이트).
 * 화면 메타·그리드는 실패를 throw 해 호스트의 에러 경계가 "무슨 일·왜·이제 뭘"을 안내한다(§7.6).
 */
export function createApiMetaClient(options: MetaClientOptions): MetaClient {
  const base = options.apiBaseUrl.replace(/\/+$/, '');
  // 세션 쿠키를 cross-origin 으로 싣는다 — 쿠키가 흔들리면 여기에 Bearer 헤더(토큰 전략)를 더한다.
  const get = (url: string) => fetch(`${base}${url}`, { credentials: 'include', cache: 'no-store' });

  // 쓰기(POST)용 CSRF 토큰 — /auth/me 에서 한 번 받아 캐시한다(AuthClient 와 같은 출처·미도입 호스트는 빈 값).
  let csrfPromise: Promise<string> | null = null;
  const getCsrf = (): Promise<string> => {
    if (!csrfPromise) {
      csrfPromise = get('/auth/me')
        .then((res) => (res.ok ? (res.json() as Promise<{ csrfToken?: string }>) : null))
        .then((me) => me?.csrfToken ?? '')
        .catch(() => '');
    }
    return csrfPromise;
  };

  const signalIf401 = (status: number) => {
    if (status === 401 && options.onUnauthorized) options.onUnauthorized();
  };

  return {
    async getMenuTree(surface) {
      try {
        const qs = surface ? `?device=${encodeURIComponent(surface)}` : '';
        const res = await get(`/menus${qs}`);
        if (!res.ok) return [];
        return (await res.json()) as MenuNode[];
      } catch {
        return [];
      }
    },
    async getScreenMeta(path) {
      const res = await get(`/menus/screen?path=${encodeURIComponent(path)}`);
      if (res.status === 404) return null;
      if (!res.ok) {
        signalIf401(res.status);
        throw new Error(`화면 메타 조회 실패: HTTP ${res.status}`);
      }
      return (await res.json()) as ScreenMeta;
    },
    async getGridPage(resourceUrl, query) {
      const res = await get(`${resourceUrl}${gridQueryString(query)}`);
      if (!res.ok) {
        signalIf401(res.status);
        throw new Error(`목록 조회 실패: HTTP ${res.status}`);
      }
      return (await res.json()) as GridPage<GridRow>;
    },
    async analyzeImage(input) {
      // 큰 base64 본문이라 POST — 세션 쿠키 + CSRF 토큰(쓰기 보호)을 싣고 분석 결과를 받는다.
      const token = await getCsrf();
      const res = await fetch(`${base}/vision/analyze`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'content-type': 'application/json',
          ...(token ? { 'X-CSRF-Token': token } : {}),
        },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        signalIf401(res.status);
        throw new Error(`이미지 분석에 실패했어요(HTTP ${res.status}). 잠시 후 다시 시도해 주세요.`);
      }
      return (await res.json()) as VisionAnalyzeResult;
    },
  };
}
