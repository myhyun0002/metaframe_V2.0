# 2026-06-13 — vben UI/UX 전면 이식 (전수 매핑 + 갭 + 슬라이스 계획)

> 상태: 설계 확정(코드 0·s0) · 대상: vue-vben-admin(Vue3·Reka-UI+Tailwind v4) → metaframe(@metaframe/web·React/Next+shadcn)
> 관련 ADR: [0076 동적 테마 엔진+HSL 토큰+다크모드](../decisions/0076-dynamic-theme-engine-and-dark-mode.md) · [0077 다중 탭바+keep-alive 전략](../decisions/0077-multi-tabbar-and-keepalive.md) · [0078 ECharts 대시보드·차트](../decisions/0078-echarts-charts-adoption.md) · [0079 마이크로 인터랙션·애니메이션 토대](../decisions/0079-micro-interactions-and-animation.md)
> CLAUDE.md §7.1 "다크모드·애니메이션 YAGNI 보류" 해제(이 작업이 해제 근거).

---

## 0. 목적·원칙

vben이 가진 모든 UI/UX(셸·레이아웃·탭바·테마·다크모드·대시보드·차트·컴포넌트·인터랙션·셸 위젯)를 metaframe으로 **충실 이식**한다 — **모양·동작·트랜지션·치수·인터랙션은 vben 그대로(픽셀·애니메이션 수준 동일)**, **콘텐츠·데이터는 도메인 중립**(vben의 用户量/访问量/중국어/특정 숫자는 베끼지 않고 범용 데모·메타 주도로).

### L1 적격성 (§8.1 — 선판정)
vben의 테마·레이아웃·탭바·차트·컴포넌트·셸 위젯은 **전부 도메인 무색 프레임워크 인프라**다(vben 자체가 범용 어드민 프레임워크). 따라서 이식은 L1에 적격하다. **단 콘텐츠(대시보드 데이터·라벨·중국어)는 L1에 들어오면 안 되므로 중립화**한다 — 모양 100% 동일·데이터만 중립이 핵심 경계.

### 같은 토대 (재구현이 아니라 포팅인 이유)
vben = Reka-UI(=Radix Vue) + Tailwind v4 + CSS변수 토큰 + shadcn. metaframe = Radix(shadcn) + Tailwind v4 + CSS변수. → **Vue 템플릿→React JSX만 바꾸면 토큰·CSS·애니메이션·로직이 거의 동일**하게 옮겨진다. Vue 코드 직접 import/복사는 금지(JSX 재작성).

### ★기존 UI/UX 과감 폐기 (방향 — 2026-06-13 사용자 확정·비협상)
기존 metaframe 의 셸·레이아웃·컴포넌트·모달·페이지의 **모양은 보존하지 않는다** — vben 모양으로 **통째 교체**한다. 화면·셸·컴포넌트를 vben 기준으로 갈아끼우는 게 이 작업의 본질이다("옛 모양을 살리며 얹기"가 아니라 "갈아끼우기").

- **버리는 것 = 모양/UX**(껍데기): 기존 셸·레이아웃·모달·컴포넌트 스타일을 vben 으로 100% 교체. 픽셀·치수·트랜지션·인터랙션까지 vben 그대로.
- **유지하는 것 = 기능·데이터·동작**(알맹이): 메타 주도 엔진·CRUD·그리드·라우팅·권한이 *실제로 도는 것*은 죽이지 않는다. vben 셸 위에서 metaframe 기능이 그대로 돈다.
- **"회귀 0"의 정의(§3.1)**: 기능·데이터·동작(테스트 수치·CRUD·그리드·라우팅) 회귀만 막는다 — **옛 UI 모양을 지키라는 뜻이 아니다.** 모양이 vben 으로 바뀌는 건 회귀가 아니라 이 작업의 목적이다.
- 단 §8.1 경계 유지: vben 의 콘텐츠·데이터·라벨(중국어·특정 숫자)은 도메인 중립화(모양만 이식·데이터는 중립).

---

## 1. 전수 인벤토리 (vben 실측 — 파일 경로·수치 포함)

> 출처: vben 레포 7영역 병렬 실측(2026-06-13). 모든 수치는 vben 소스에서 직접 확인.

### 1.1 동적 테마 / 디자인 토큰
- **색 포맷**: HSL 채널 `H S% L%`(예 `212 100% 45%`) — `hsl()` 래퍼 없이 CSS 변수로 저장(알파는 `H S% L% / a`). 출처 `packages/@core/base/design/src/design-tokens/{default,dark}.css`.
- **기본 토큰(라이트 :root)**: `--background 0 0% 100%`·`--background-deep 216 20% 95%`·`--foreground 210 6% 21%`·`--card`·`--card-foreground 222 84% 5%`·`--popover`·`--muted 240 5% 96%`·`--muted-foreground 240 4% 46%`·`--primary 212 100% 45%`·`--primary-foreground 0 0% 98%`·`--destructive 359 100% 65%`·`--success 144 57% 58%`·`--warning 42 84% 61%`·`--info`·`--secondary`·`--accent`(+`-dark`/`-darker`/`-lighter`/`-hover`)·`--border 240 6% 90%`·`--input`·`--input-placeholder`·`--input-background`·`--ring`·`--radius 0.5rem`·`--overlay 0 0% 0% / 45%`·`--font-size-base 16px`·`--menu-font-size calc(base*0.875)`·`--sidebar`·`--sidebar-deep`·`--menu`·`--header`·`color-scheme`.
- **다크(.dark)**: 같은 변수 전부 다크값 재정의(`--background 222 10% 12%`·`--card` 동일·`--popover 0 0% 14%`·`--muted 240 4% 16%`·`--border 240 4% 22%`·`--overlay 0 0% 0% / 40%`·`color-scheme: dark`). 선택자 = `.dark` 클래스 + `[data-theme='...']` 속성 병행.
- **14 빌트인 프리셋**(`packages/@core/preferences/src/constants.ts`·primary HSL): `default 212 100% 45%`·`violet 245 82% 67%`·`pink 347 77% 60%`·`yellow 42 84% 61%`·`sky-blue 231 98% 65%`·`green 161 90% 43%`·`zinc 240 5% 26%`(light primary `240 6% 10%`/dark `0 0% 98%`)·`deep-green 181 84% 32%`·`deep-blue 211 91% 39%`·`orange 18 89% 40%`·`rose 0 75% 42%`·`neutral 0 0% 25%`(zinc류 light/dark override)·`slate 215 25% 27%`(동)·`gray 217 19% 27%`(동) + `custom`(사용자 지정). 일부 프리셋은 라이트/다크별 토큰 override 블록을 별도로 둠(violet 예: `--ring 262 83% 58%` 등).
- **색 파생(1색→50~950 11단계)**: `theme-colors` npm(`getColors(hex)`) + `@ctrl/tinycolor`(hex↔HSL). `packages/@core/base/shared/src/color/{generator,convert}.ts` — `getColors` → 각 단계 `convertToHslCssVar`(round h, s%, l%) → `--{name}-{50..950}` 주입. semantic 4종(primary·success(green)·warning(yellow)·destructive(red)) 각각 11단계 파생, 500=base.
- **런타임 주입**: `update-css-variables.ts` — `document.documentElement.style.setProperty(...)`(리렌더 0)·`.dark` 클래스 토글·`data-theme` 속성 set·`--radius`/`--font-size-base` set·semantic 11단계 일괄 주입. 다크 시 프리셋 `darkPrimaryColor` 우선.
- **다크모드**: `mode: 'light'|'dark'|'auto'`. auto = `matchMedia('(prefers-color-scheme: dark)')` 추종(리스너로 변경 반영). `isDarkTheme()` 단일 판정.
- **프리퍼런스 스토어**: 전체 Preferences 객체(app·breadcrumb·copyright·footer·header·logo·navigation·shortcutKeys·sidebar·tabbar·theme·transition·widget). theme 필드 = `builtinType·colorPrimary·colorDestructive·colorSuccess·colorWarning·mode·radius·fontSize·semiDarkHeader·semiDarkSidebar·semiDarkSidebarSub`. localStorage 키 `{namespace}-preferences`(JSON·150ms debounce). `preferences.ts` 단일 매니저.

### 1.2 레이아웃 / 앱 셸 (`packages/@core/ui-kit/layout-ui`)
- **사이드바**: 펼침 224px·접힘 60px·mixed 80px. 접힘 트랜지션 `transition-all duration-150`. hover 펼침(`expandOnHover`·collapsed 시 mouseenter offsetX≥10). 드래그 리사이즈(min 60·max 320px·`use-sidebar-drag.ts`·드래그 중 트랜지션 제거·오버레이 z-9999). 접기 버튼=좌하단(`absolute bottom-2 left-3 bg-accent rounded-sm`)·고정(pin) 버튼.
- **헤더**: 50px. 모드 `fixed`·`static`·`auto`·`auto-scroll`(스크롤 방향 throttle 300ms·트리거 12px). 트랜지션 `transition-[margin-top] duration-200`.
- **푸터**: 32px(기본 off). copyright 포함.
- **반응형**: `md=768px`(`breakpointsTailwind`). <768 = 강제 sidebar-nav·사이드바=드로어(width 0+오버레이 mask `bg-overlay` 200ms·z +1).
- **콘텐츠**: 폭 `wide`(전폭)/`compact`(1200px 중앙). 패딩 4변 0 기본. `transition-[margin-top] duration-200`.
- **레이아웃 모드(7)**: `sidebar-nav`(기본)·`header-nav`·`mixed-nav`(=header-sidebar-nav)·`sidebar-mixed-nav`(2단 사이드바 224+60 hover)·`header-mixed-nav`·`full-content`(모든 셸 숨김). `use-layout.ts`.
- **z-index**: base 200·사이드바 +1·헤더 mixed +1·드래그 9999.
- **컴포넌트**: `vben-layout.vue`(루트)·`layout-{sidebar,header,tabbar,content,footer}.vue`·widgets(collapse/fixed 버튼).

### 1.3 탭바 (`packages/@core/ui-kit/tabs-ui` + `packages/stores` tabbar)
- **스타일(4)**: `chrome`(기본·곡선 코너 SVG 7×7·title radius 5px·`-mr-3` 겹침)·`brisk`(밑줄 1.5px)·`card`(`h-[calc(100%-6px)]`·테두리)·`plain`. 컨테이너 높이 38px·`--gap 7px`·아이콘 16px·닫기 12px·핀 14px.
- **탭 내용**: 아이콘+제목(`text-sm`·active=text-primary)+닫기 X(비고정·다수일 때)/핀 표시(고정 시).
- **드래그 정렬**: SortableJS(`use-sortable.ts`·animation 300·delay 400 touch). 고정/비고정 섞임 차단·모바일 비활성.
- **컨텍스트 메뉴(9·`use-tabbar.ts`)**: close·affix(핀/언핀)·maximize(최대화/복원)·reload(현재 탭만)·open-in-new-window(구분선)·close-left·close-right(구분선)·close-other·close-all. 각자 disabled 조건.
- **휠 스크롤**: `scrollBy({left: deltaY*3})`·overflow 시 좌우 chevron 버튼(150px/클릭).
- **고정 탭**: `meta.affixTab`(+`affixTabOrder`)·항상 앞·닫기 불가.
- **keep-alive**: Vue `<KeepAlive>` + 스토어 `cachedTabs:Set`/`cachedRoutes:Map`(markRaw VNode)/`excludeCachedTabs`. refresh=exclude 추가→200ms renderRouteView=false→복원. → **React/Next는 다른 전략 필요**(ADR 0077 §스파이크).
- **스토어 액션**: addTab·closeTab·closeTabByKey·closeLeft/Right/Other/AllTabs·pin/unpin/toggleTabPin·sortTabs·refresh·setTabTitle·setMenuList·updateCacheTabs·addCachedRoute. 영속 = sessionStorage(tabs+visitHistory).
- **우측 툴바**: ToolMore(전체 탭 드롭다운)·ToolRefresh·ToolScreen(최대화) — 각 `border-l px-2 hover:bg-muted`.

### 1.4 마이크로 인터랙션 / 애니메이션
- **라이브러리**: `tw-animate-css` v1.4(Tailwind v4 플러그인·`internal/tailwind-config`). `animate-in`/`animate-out`·`fade-in/out`·`zoom-in/out`·`slide-in-from-*`·delay 토큰(0~1000ms).
- **페이지 전환**(`transition.css`·기본 `fade-slide`): fade(0.2s ease-in-out)·fade-slide(0.3s·translateX ∓30px)·fade-down(opacity .25s/transform .3s)·fade-up.
- **모달/다이얼로그**: `fade-in-0 zoom-in-95 slide-in-from-top-[48%]`(open) / `fade-out-0 zoom-out-95 slide-out-to-top-[48%]`(close)·open 500ms·close 300ms·오버레이 fade 200ms.
- **드로어/시트**: `slide-in-from-{side}`·open 500ms/close 300ms·`ease-in-out`.
- **드롭다운/팝오버/툴팁**(`ui.css`): side별 slide·0.3s·**`cubic-bezier(0.16,1,0.3,1)`**(elastic ease-out).
- **버튼/인풋/행**: `transition-colors`·hover `bg-primary/90`·focus-visible ring. 아이콘 버튼 `transition-all duration-300`.
- **로딩**: 스피너(`loader-jump-ani` 0.5s linear infinite + shadow scale)·버튼 `animate-spin`·오버레이 `backdrop-blur-xs`.
- **collapse**(메뉴/아코디언): JS maxHeight 애니 + CSS `.collapse-transition 0.2s ease-in-out`·아코디언 `accordion-down/up 0.2s ease-out`(`--reka-accordion-content-height`).
- **브레드크럼**: enter `translateX(30px) skewX(-30deg)`·0.4s `cubic-bezier(0.76,0,0.24,1)`·staggered delay.
- **이징 토큰**: `ease-in-out`(일반)·`ease-out`(collapse)·`cubic-bezier(0.16,1,0.3,1)`(팝오버)·`cubic-bezier(0.25,0.8,0.5,1)`(slide)·`cubic-bezier(0.76,0,0.24,1)`(브레드크럼).

### 1.5 컴포넌트 전수 (vben 138개 — 갭 분석)
> 현 metaframe `ui/` 16개: badge·button·calendar·card·checkbox·command·dialog·dropdown-menu·input·label·popover·select·skeleton·sonner·dynamic-icon·icon-picker.

- **base 프리미티브 갭(19종·shadcn 표준 이식)**: accordion·alert-dialog·context-menu·form(스키마)·hover-card·number-field·pagination·pin-input·radio-group·resizable·scroll-area·separator·sheet·switch·tabs·textarea·toggle·toggle-group·tree.
- **커스텀 컴포넌트(vben shadcn-ui 14)**: back-top·collapsible·count-to-animator·descriptions·expandable-arrow·full-screen·input-password·logo·render-content·scrollbar·segmented·spine-text·spinner·table-action·icon.
- **popup-ui 컴포저블**: VbenModal/Drawer/Alert + `useVbenModal`/`useVbenDrawer`/`useVbenAlert`(명령형 모달/드로어 API).
- **form-ui(스키마 폼)**: VbenForm(zod+vee-validate·필드 의존성 show/disabled/required·반응형 그리드 1~13컬럼). → metaframe 폼 엔진(I-43)과 합류 가능.
- **effects/common-ui**: Page·ColPage·Loading·CountTo·EllipsisText·Cropper·ApiComponent·Tippy·IconPicker·Captcha·JsonViewer 등.
- **인증 UI 스위트**: AuthenticationLogin/Register/ForgetPassword/CodeLogin/ThirdParty/LoginExpiredModal/QrcodeLogin(이미 metaframe `/login` 존재 — 모양만 정렬).
- **대시보드/에러/프로필 UI**: analysis·workbench(§1.6)·fallback(404/403/500)·profile.
- **플러그인**: Tiptap(에디터)·ECharts(차트)·VXE(데이터 그리드 — metaframe는 자체 그리드 보유, 이식 제외).

### 1.6 대시보드 / 차트 (ECharts v6)
- **래퍼**: `EchartsUI`(div+ref·height/width props) + `useEcharts()` 훅(`renderEcharts(option)`·`setOption`). 등록 차트 = Bar·Line·Pie·Radar + Grid/Legend/Tooltip/Title/Toolbox/Dataset/Transform 컴포넌트·CanvasRenderer.
- **Analytics 화면**: ① AnalysisOverview 4 통계카드(grid 1/2/4·CardHeader 제목·CountTo 애니 숫자+아이콘 size-8·CardFooter 총계 CountTo). ② AnalysisChartsTabs 2탭(트래픽 추세=area+line 듀얼Y / 월방문=bar). ③ 3컬럼 차트 그리드(radar / donut pie radius 40-65% / rose pie roseType radius). 색 `#5ab1ef·#b6a2de·#67e0e3·#2ec7c9`.
- **Workspace 화면**: WorkbenchHeader(아바타+인사+통계3) · WorkbenchProject(6 카드 3컬럼) · WorkbenchQuickNav(6 아이콘) · WorkbenchTodo(체크박스 5) · WorkbenchTrends(활동 피드) · donut 차트.
- **series 타입(5)**: line(areaStyle)·bar·radar·pie(donut)·pie(rose). 그 외 차트 사용 없음.
- **중립화 대상**: 用户量/访问量/下载量/使用量·중국어 라벨·프로젝트 인용구·날씨 인사·활동 피드 전부 → 범용 데모(Users/Visits/Downloads/Activity·영문 데모 라벨·중립 숫자). **레이아웃·차트 타입·색·애니·반응형은 동일**.

### 1.7 셸 / 헤더 위젯 (`packages/effects/layouts`)
- **헤더 좌**: 로고/접기 트리거·브레드크럼(아이콘·home·hideOnlyOne·normal/background)·refresh.
- **헤더 우(인덱스순)**: 글로벌 검색 ⌘K(global-search·메뉴 fuzzy·키보드 nav·최근 검색 localStorage)·preferences 버튼·테마 토글(light/dark/auto 드롭다운)·언어 토글·타임존·전체화면(VbenFullScreen)·알림 벨(dot 배지+팝오버 리스트+읽음/삭제/모두읽음)·사용자 드롭다운(아바타+상태점·커스텀 메뉴·설정·잠금화면 Alt+L·로그아웃 Alt+Q).
- **프리퍼런스 드로어**(Sheet·segmented 탭): **외관**(테마모드 3·14 프리셋 그리드+커스텀 컬러피커·radius toggle 0~1·폰트 15~22·weak/gray 모드)·**레이아웃**(7 레이아웃 모드·콘텐츠폭·사이드바 세부·헤더 모드·내비 스타일·브레드크럼·탭바 세부·위젯 on/off·푸터·copyright)·**단축키**·**일반**(언어·타임존·동적 타이틀·워터마크·애니 프리셋 4)·**커스텀**. 푸터=프리퍼런스 복사·초기화+로그아웃.
- **기타**: 잠금화면 모달·업데이트 확인 모달·back-top·인증 페이지 레이아웃(panel-left/center/right·툴바 색/레이아웃/언어/테마 토글).
- **현 metaframe 보유**: 앱 셸(사이드바·탑바·⌘K command-palette·breadcrumb·mobile-nav·tenant-switcher) — 기초만. 테마/프리퍼런스 드로어·알림·전체화면·다크 토글·탭바 없음.

---

## 2. 갭 요약 (metaframe 현황 대비)

| 영역 | metaframe 현재 | vben | 갭 = 이식 대상 |
|------|----------------|------|----------------|
| 토큰 | HEX·다크 없음·primary #2563eb·103줄 | HSL 채널·라이트+다크·primary 212 100% 45%·+파생 11단계 | HSL 전환·다크 토큰·base 토큰 확장·@theme hsl() 배선 |
| 동적 테마 | 없음(정적 토큰) | 14 프리셋·1색 파생·런타임 주입·스토어·localStorage | 테마 엔진 신설 |
| 다크모드 | 없음(§7.1 YAGNI) | light/dark/auto·prefers-color-scheme | 신설(YAGNI 해제) |
| 설정 드로어 | 없음 | 프리퍼런스 드로어(외관·레이아웃·일반…) | 신설 |
| 레이아웃 | 기초 셸(접기 정도) | 224/60·hover/드래그·반응형·헤더모드·7 레이아웃모드 | 고도화 |
| 탭바 | 없음 | chrome 다중탭·드래그·9 컨텍스트·keep-alive | 신설(+React 전략) |
| 애니메이션 | 없음(§7.1 YAGNI) | tw-animate-css·전환·모달/드로어/드롭다운·로딩 | 신설(YAGNI 해제) |
| 컴포넌트 | ui/ 16 | 138(base 갭 19+커스텀 14+컴포저블…) | base 19 + 커스텀 선별 이식 |
| 대시보드/차트 | 없음 | ECharts 5 series·통계카드·workbench | 신설(중립 데이터) |
| 셸 위젯 | ⌘K·브레드크럼 기초 | +알림·전체화면·테마/언어 토글·프리퍼런스·잠금화면·back-top | 보강 |

---

## 3. 슬라이스 계획 (게이트 최대 단위·연속 자율·각 끝 보고+시각검증)

> 순서는 의존성순(토큰→엔진→드로어→레이아웃→탭바→인터랙션→컴포넌트→차트→셸). 각 슬라이스는 `/next` 한 사이클.

- **s1 토큰 HSL + 다크 토큰 + Tailwind 매핑**: `tokens.css` HEX→HSL 채널 전환·`.dark` 블록 신설·vben base 토큰 확장(background-deep·accent 변이·sidebar/header·overlay 등)·`@theme inline` 을 `hsl(var(--x))` 래핑으로 배선·기본 primary `212 100% 45%`. **계약**: tokens.css(§8.3 web 단일 출처) 값 포맷+기본값 변경 → L2 통보(ADR 0076 §호환절차). 게이트: demo:check(next build)·web.mjs·시각.
- **s2 동적 테마 엔진**: 프리퍼런스 스토어(localStorage·150ms debounce·React 컨텍스트)·색 파생(`theme-colors`+`@ctrl/tinycolor`)·런타임 주입(setProperty·리렌더0)·14 프리셋·light/dark/auto·prefers-color-scheme 리스너. **死메타0**: 프리셋/모드 바꾸면 전 화면 즉시 반영. 의존성 2 추가(ADR 0076).
- **s3 테마 설정 드로어**: Sheet 기반 드로어·외관 탭(모드 3·14 프리셋 그리드·커스텀 컬러피커·radius toggle·폰트). **死메타0**: 드로어 컨트롤이 실제 엔진을 구동(설정 칸만 만들고 미적용 금지). 게이트+시각.
- **s4 레이아웃 고도화**: 사이드바 224/60·접힘/hover/드래그(150ms)·반응형 md768 드로어+mask·헤더 50px 모드(fixed/static/auto-scroll)·콘텐츠 폭·레이아웃 모드(7). 게이트+시각.
- **s5 탭바**: chrome 다중탭(38px·gap7·min/max)·드래그 정렬·9 컨텍스트 메뉴·휠 스크롤·고정탭·**keep-alive React/Next 전략(스파이크 선행·ADR 0077)**. **死메타0**: 탭 실동작(추가/닫기/정렬/캐시). 의존성(드래그) 추가.
- **s6 마이크로 인터랙션**: `tw-animate-css` 도입·전환 토큰·모달/드로어/드롭다운/팝오버 애니(duration/easing vben값)·로딩·버튼/행 transition-colors. 게이트+시각(부드러움). 의존성 1(ADR 0079).
- **s7 컴포넌트 보강**: base 갭 19종(accordion·sheet·tabs·tooltip 확장·switch·textarea·radio-group·separator·scroll-area·toggle·toggle-group·tree·pagination·number-field·pin-input·hover-card·alert-dialog·context-menu·resizable) + popup 컴포저블(useModal/useDrawer) + 선별 커스텀(full-screen·count-to·input-password·segmented). shadcn 표준. 게이트.
- **s8 대시보드 + ECharts 차트**: ECharts 클라 래퍼(RSC 경계 — client-only)·AnalysisOverview 4 카드·ChartsTabs·5 series(area/bar/radar/donut/rose)·Workbench. **★도메인 중립**(vben 콘텐츠 0·범용 데모). **死메타0**: 차트 실렌더·테마 연동. 의존성 1(ADR 0078).
- **s9 셸 위젯 보강**: 전체화면·알림 벨·테마/언어 토글·사용자 드롭다운 정렬·잠금화면·back-top·브레드크럼/⌘K 정렬. 게이트+시각.

### 3.1 슬라이스마다 게이트 (협상 불가)
build·test·test:it·depcruise·dist·web.mjs·**demo:check(next build)**. + **死메타0**(테마 바꾸면 전체 반영·다크 실토글·탭 실동작·차트 실렌더·드로어 컨트롤 실구동) + 기능 동작 불변(순수 시각/인터랙션 추가) + **★도메인 중립(vben 콘텐츠 0 유입)**. 의존성 추가는 ADR 정당화(§3.20). 부드러움·모양 = 시각 검증(사용자·§5.2).

---

## 4. 도메인 중립화 규칙 (§8.1 — 게이트)

- vben의 **콘텐츠·라벨·숫자**(用户量·访问量·중국어·프로젝트 인용·날씨·활동 피드)는 절대 복사하지 않는다 → 범용 데모(영문/중립·메타 주도).
- **모양(레이아웃·치수·색·차트 타입·애니메이션·트랜지션)은 100% 동일**하게 옮긴다.
- L1 코드·이름·토큰에 도메인 색 0(§3.15). 데모 데이터는 `apps/demo`에만(L1 비침투).
- 차트·통계카드·workbench의 데이터는 데모 시드/메타로 공급(L1은 컴포넌트·래퍼만).

---

## 5. 공개 계약(§8.3) 영향

| 표면 | 변경 | 분류 |
|------|------|------|
| `@metaframe/web` tokens.css(디자인 토큰 단일 출처) | HEX→HSL 포맷·기본 테마값·다크 토큰·base 토큰 확장 | **값/포맷·기본값 변경 + 다크 추가** → L2 통보(ADR 0076 호환절차). 유틸리티 이름(bg-primary 등)은 보존 |
| `@metaframe/web` 공개 컴포넌트 | 테마 엔진·프리퍼런스 스토어·드로어·탭바·차트·base 컴포넌트 19종·셸 위젯 | **순수 추가(additive·비파괴)** — 소비측 0 변경, 새 능력 통보 |
| 앱 셸 props/설정 | 프리퍼런스/레이아웃 모드·브랜딩 확장 | additive |

→ 대부분 additive(비파괴). 토큰만 값/포맷/기본 변경(시각). **L2 통보 묶음**: 0076~0079 + tokens 변경을 인증·멀티테넌트 묶음과 별도로 발송 준비(실제 발송은 사용자 지시 후·§8.3). L2 안내 문구도 도메인 중립(메모 [[l2-memo-domain-neutral]]).

---

## 6. 리스크 · 스파이크(구현 슬라이스 착수 시 실측·메모 [[design-verify-spike]])

- **탭바 keep-alive(s5·최대 리스크)**: Next App Router는 Vue `<KeepAlive>` 등가물이 없다. 다중탭 페이지 상태 캐시 = React 전략(언마운트 회피 vs 상태 보존) 실측 스파이크 후 ADR 0077에 고정. 추측 금지.
- **theme-colors 파생 정확도(s2)**: `getColors(hex)` 11단계 출력이 vben과 동일한지·@ctrl/tinycolor HSL 반올림 일치 실측(it 스파이크 또는 context7).
- **RSC 경계(s8 차트·s2 엔진)**: ECharts·테마 엔진은 클라 전용(`'use client'`) — `next/headers` 값 import 금지(I-48 게이트·web .mjs/next build로 검증).
- **GridChrome 재사용**: 탭바/레이아웃이 기존 그리드 스크롤 보존(0067)·화면 엔진과 충돌 없는지.
- **Tailwind v4 @theme**: HSL 채널 → `hsl(var(--x))` 래핑이 기존 유틸리티(bg-primary 등) 전부와 호환되는지 s1에서 실측.

## 7. 성공 기준
각 슬라이스 게이트(§3.1) 통과 + 死메타0 + 도메인 중립 + 시각 검증(사용자). 최종: vben의 셸·레이아웃·탭바·테마·다크·대시보드·차트·컴포넌트·인터랙션이 metaframe에서 모양·동작 동일하게 동작, 콘텐츠는 중립.

## 8. 다음 단계
`/next`로 s1(토큰 HSL+다크) 착수. 슬라이스별 구현→게이트→커밋·push 자율 연속.
