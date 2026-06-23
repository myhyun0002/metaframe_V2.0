# PROGRESS.md — 작업 로그 (맨 위가 최신)

> 형식: 날짜 · 무엇을 · 검증결과 · 관련 커밋 · 다음 할 일. 새 항목은 항상 맨 위에 추가한다.

---

## 2026-06-24 · 모바일 앱 전면 재설계 구현 — 표면 분리 v2 + 하단 탭바 + 시안 비주얼 (s1~s5·ADR 0115·0116)

- **무엇을**: 디자인 핸드오프 시안(`design_handoff_mobile_shell/` 7화면)을 픽셀 SSOT 로 모바일 셸을 전면 재구현했다(엔진 유지·그 위 셸/콘텐츠만). **s1 셸+탭바+로그인**: IonSplitPane/IonMenu 드로어 → **IonTabs 5-슬롯 탭바**(내비 ≤`maxNavTabs`=3·중앙 FAB=`primaryAction`·더보기=`MoreScreen` 라우팅). IonRouterOutlet 은 IonTabs 직계 자식(래퍼 throw 회피·소스 실측)·AppTabBar 는 IonTabsContext 연결 래퍼·FAB 는 href 없는 IonTabButton(changeTab early-return → 라우팅 안 죽고 onPress 만·死메타0). falsy 트랩 보존(`(principal?routes:[]).map()`). LoginScreen 시안 §4-01(그라데이션·블러 로고·헤드라인·글래스 폼)·ScreenHost 블러 헤더(translucent+fullscreen)·드로어 버튼 제거. `toAppTabs(tree,maxNavTabs)` 순수 변환·config `maxNavTabs`/`primaryAction` additive·tokens.css 모바일 팔레트 additive(`--success/-weak`·`--alert/-weak`·`--violet/-weak`·`--primary-weak/-line`·`--gradient-brand/story/hero/avatar`·`--ease-ios`·:root[+.dark]). **s2 표면 분리 v2**: `buildMenuTree` 필터 v2(device 쿼리 = `category='*'`[ALL_SURFACES]+해당 표면만·null 기본 표면[웹]·타 표면 제외 → 모바일 웹 메뉴 누수 0·웹 no-device 완전 불변)·`ALL_SURFACES='*'` 상수 backend export·단위/통합 표면 테스트 v2·데모 시드 재구성(공용 홈/탐색/알림/상세/즐겨찾기='*'·주문=sample-a·활동=sample-b·웹 어드민=null 모바일 미노출). **s3 데모 화면**: 홈(시안 02 요약카드+퀵액션+스토리+피드+표면 전환 도구)·탐색(03 검색바+필터칩+풀투리프레시+스켈레톤+섹션 리스트+바텀시트+토스트)·상세(04 히어로+시트+액션바)·알림·즐겨찾기(06 빈상태). **s4 컴포넌트 세트**: 시안 추출 L1 프리미티브 11종(SummaryCard·StoryRow·FeedCard·ListSection/ListRow/Pill·FilterChips·EmptyState·SkeletonList·PullToRefresh·BottomSheet·Toast·Avatar·AppIcon)·전부 토큰만 참조. **s5 CORS·실행**: 포트 4002·CORS 다중 오리진(이미 적용)·실기기 LAN IP 절차·README 갱신.
- **검증결과**: 완료 게이트 전부 green — ① `build`(tsc→dist 실재) ② `test` **313** ③ `test:it` **293**(표면 필터 v2 실측·웹 파리티 회귀 0) ④ `depcruise`(L2 0·301+120) ⑤ `dist` 실재 ⑥ `demo:check`. **앱 게이트**: `app:typecheck`·`vitest` **13**(+4 toAppTabs: cap·overflow·그룹·빈 내비·중복0)·demo-app `tsc`·`vite build`(home/explore/detail/notifications/favorites·컴포넌트 청크 분리=실제 번들·死메타0 증거). **런타임 스파이크(헤드리스 Chrome :4002)**: IonTabs/router-outlet/탭바 부팅·로그인 IonPage 렌더(본문 비지 않음=**falsy 트랩 0**)·로그인 탭바 CSS 숨김·콘솔 에러 0. **라이브 死메타0 실측(fresh seed·admin 로그인·라이브 service)**: `GET /menus?device=sample-a` roots=**홈·탐색·알림**(rank 0/1/2)+주문·상세·즐겨찾기 → `toAppTabs` 내비=홈/탐색/알림·더보기=나머지·`device=sample-b` 주문↔**활동** 교체·**no-device(웹)** 대시보드·워크스페이스·사용자관리·설정·잡 등 웹 어드민 전부 그대로(회귀 0)·웹 어드민 모바일 노출 0(표면 분리 실증). **코드 게이트 통과 + 시안 픽셀 시각 대조=사용자 미확인(§5.2 — preview :4002 에서 7화면 대조)**. 계약: device 필터 의미 재정의 1건 = L2 통보 대상(아래)·나머지 전부 additive(maxNavTabs?·primaryAction?·신규 export·신규 토큰).
- **관련 커밋**: 42e3bf1(s1) · 63331ee(s2) · 9397fb4(s4) · fa7e582(s3) · c6be1af(s5) · (이 문서 갱신)
- **다음 할 일**: **시안 픽셀 시각 검증(사용자 — `npm run demo:seed`[fresh: dropdb/createdb+GRANT] → `demo:service` → `app:dev` → http://localhost:4002 → admin 로그인 → 시안 7화면 대조: 로그인 그라데이션·블러 헤더·탭바 홈/탐색/알림·중앙 FAB 바텀시트·더보기 표면 배지+로그아웃·요약/피드 카드·탐색 리스트·상세 히어로·빈상태/스켈레톤/토스트)**. **L2 통보(ADR 0115 device 필터 의미 재정의·인증·디자인·모바일 묶음 합류)는 사용자 지시 후** — 메모 초안: 웹 전용 메뉴(null)는 조치 불요(모바일 자동 미노출), 모바일에 띄울 공용은 `category='*'`·표면 전용은 표면 코드로 시드("모바일에 보일 것만 명시 태깅"). 후속: packages/app depcruise 커버·built-in 모바일 메타 템플릿(resourceUrl→코드 0 모바일 grid/list/form·실수요 후 /design)·세션 쿠키 실기기 스파이크/토큰 전략.

---

## 2026-06-24 · 데모 모바일 시연 완성 — 표면별 앱 메뉴 시드 + CORS + 실행 절차/README (ADR 0114 데모 소비)

- **무엇을**: 앱 셸(0113·0114)을 실제로 띄워 볼 수 있게 데모 데이터·실행 환경을 갖췄다(전부 데모 호스트 — L1 무변경). **① 표면 공통코드 그룹**: `app_surface`(sample-a=표면 A·sample-b=표면 B) — @metaframe/app 셸이 `GET /menus?device=<코드>` 로 받는 표면 차원 코드 출처(L2 가 시드·ADR 0114). **② 표면별 앱 메뉴 시드**: 그룹 메뉴 "모바일 앱"(`/app`·menuType=MENU) 아래 중립 화면 2개(home/orders)를 표면별로 등록 — 홈(template=home·전 표면 null·표면 전환 세그먼트가 늘 닿게)·주문(template=orders·category=sample-a)·활동(template=orders 재사용·category=sample-b). `seedScreen` MenuSpec `category`+parentId 만으로(스키마 0). **③ CORS**: 데모 service main.ts 에 `app.enableCors({origin: APP_ORIGIN ?? localhost:4002, credentials:true})` — 앱(:4002 브라우저)이 :4000 을 직접 칠 때 막히지 않게(데모 호스트 배포 설정·L1 아님). **④ 실행 절차**: 루트 `app:dev`/`app:preview` 스크립트 + `apps/demo-app/README.md`(포트 4000/4001/4002·로그인 계정·표면 전환 2경로·드로어·모바일 UX·실기기 쿠키 제약). `.env.example` 에 APP_ORIGIN(service)·표면 키 설명 보강.
- **검증결과**: 완료 게이트 전부 green — ① `build`(tsc→dist 실재) ② `test` **313** ③ `test:it` **293** ④ `depcruise`(L2 0·경계 0·301+120) ⑤ `dist` 실재 ⑥ `demo:check`(next build green·exit 0). 앱 게이트: `app:typecheck`·`app:build`(home/orders 동적 청크 분리). **死메타0 fresh seed 실측(라이브 service·admin 로그인)**: `GET /menus?device=` 가 라이브로 갈림 — 전체=홈+주문\<sample-a\>+활동\<sample-b\>, **device=sample-a → 홈+주문(활동 제외)**, **device=sample-b → 홈+활동(주문 제외)**. app_surface 그룹 2코드(sample-a/sample-b) DB 실재 확인. 표면 차원이 시드 데이터로 실제 분기함을 실측 증명(설정만 아님). **코드 게이트 통과 + 앱 화면 시각 미확인(§5.2 — 앱 드로어·표면 전환·로그인·모바일 UX·인스타/토스 톤은 사용자 실행/스샷)**. **세션 쿠키 cross-origin 실기기는 환경 없어 검증 안 됨**(로컬 동일 사이트 localhost 다른 포트는 SameSite=Lax 로 동작·실기기 http cross-site 는 토큰 전략 폴백 필요·README 명시). 계약 무변경(데모 호스트만·L1 0).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: 앱 화면 시각 검증(사용자 — `npm run demo:seed` → `demo:service` → `app:dev` → http://localhost:4002 → 로그인·홈 표면 세그먼트로 sample-a↔sample-b 전환 시 드로어 주문↔활동 갈림·바텀시트·당겨서 새로고침·스켈레톤 라이브 확인). L2 통보(ADR 0113 앱 셸·0114 표면 메타) 사용자 지시 후. 후속: packages/app depcruise 커버·built-in 모바일 메타 템플릿(실수요 후 /design)·세션 쿠키 실기기 스파이크/토큰 전략·표면별 앱 전용 메뉴 세트 청결화(웹 어드민 메뉴 분리는 web getMenuTree device 파라미터+표면 태깅 설계 시).

---

## 2026-06-23 · 모바일 앱 프레임워크 구현 — 신규 L1 `@metaframe/app` + 백엔드 표면 메타 (ADR 0113·0114·s1~s5 한 사이클)

- **무엇을**: metaframe 의 모바일 쌍둥이를 끝까지 구현했다. **① 백엔드 표면 메타(s2)**: 기존 `menus.category` 死메타를 표면(surface) 필터로 소비 — 도메인 Menu·NewMenu·매퍼에 category 노출·`buildMenuTree` surface 옵션(`category IS NULL OR =surface`·미지정=전체·웹 비파괴)·`ListMenusUseCase.execute(includeHidden?, surface?)` additive(표면 경로는 캐시 우회·기본 웹 경로는 캐시 read-through 그대로)·`GET /menus?device=<표면코드>`(와이어 device=소비자 친화·내부 category)·seedScreen MenuSpec `category`(스키마 변경 0). **② 앱 셸(s1·s3·s4·s5)**: 신규 L1 패키지 `@metaframe/app`(Ionic React v8+Capacitor 7+Vite·react-router v5) — MetaApp 셸(IonApp+IonReactRouter+IonRouterOutlet+IonSplitPane/IonMenu 드로어·ShellProvider 상태 단일 출처·미인증 가드·3상태 폴백)·포트 4종+기본 어댑터(MetaClient `credentials:include`·`?device=` 표면·AuthClient 세션+CSRF·SurfaceResolver localStorage·ScreenRegistry glob 주입)·동적 라우팅(메뉴 메타→AppRoute→template→`React.lazy` 컴포넌트)·유순한 톤(tokens.css 색·폰트 공유+`ionic-theme.css` `--ion-*` 매핑+`app.css` radius/그림자/모션·바텀시트·당겨서 새로고침·스켈레톤·풀폭 카드·≥44px). 데모 호스트 `apps/demo-app`(Vite+Capacitor·tailwindcss 로 tokens.css @theme 컴파일)=중립 샘플 화면 2개(glob 등록·표면 전환 세그먼트). ★표면 코드 L1 하드코딩 0(데이터주도·§8.1)·web JS 커플링 0(앱 자체 `lib/api/meta-types`·토큰 CSS만 공유·ADR 0113 §4). Ionic React v8=react-router v5 강제는 context7/WebSearch 실측 확정(추측 0·§3.16).
- **검증결과**: 백엔드 완료 게이트 전부 green — ① `build`(tsc→dist 실재) ② `test` **313**(+3: menu-tree surface 2·list-menus surface 1) ③ `test:it` **293**(+2: 표면 필터·표면+테넌트 격리) ④ `depcruise`(L2 0·경계 0·301+120) ⑤ `dist` 실재 ⑥ `demo:check`(next build green). **앱 패키지 게이트**: vitest spike **9**(registry glob 1개→컴포넌트 동적 해석·surface 해석·nav 변환)·`tsc --noEmit` typecheck·데모 `vite build`(home/orders 가 동적 청크로 분리됨 = `import.meta.glob`+`React.lazy` 빌드 시점 실동작 실증). 死메타 점검: 표면 필터가 실제로 메뉴를 거름(it)·glob 로더가 실제 컴포넌트로 해석됨(vite 청크 분리)·추가 토큰(--shadow-*·--ease-soft) app.css 실소비. **코드 게이트 통과 + 앱 화면 미확인(§5.2 — 이 repo 엔 실기기·소비 앱 브라우저 없음·앱 시각=사용자)**. **세션 쿠키 cross-origin 실기기 동작은 환경 없어 검증 안 됨**(정직 명시·통과한 척 0) — 토큰 AuthStrategy 폴백은 백엔드 AuthStrategy 레지스트리에 가용(쿠키가 흔들리면 Bearer 구현체 추가). 계약 전부 additive(표면 메타·새 패키지)·호환 불가 0.
- **관련 커밋**: (s2 백엔드 표면 메타 / 앱 셸 패키지+데모 2~3 커밋)
- **다음 할 일**: 앱 화면 시각 검증(사용자·데모 service 표면별 메뉴 시드 후 `apps/demo-app` 빌드/실행 → 드로어·표면 전환·로그인·모바일 UX 라이브 확인). L2 통보(ADR 0113 앱 셸 출시·0114 표면 메타 계약 확장·아래 메모 초안) 사용자 지시 후. 후속: 데모 service 에 표면별 앱 메뉴 시드(표면 분기 라이브 시연 완성)·packages/app depcruise 커버·built-in 모바일 메타 템플릿(실수요 후 /design)·세션 쿠키 실기기 스파이크(또는 토큰 전략 도입).

---

## 2026-06-23 · 유순한 톤 확장 — 오버레이·셸·탭바 entrance 에 부드러운 착지 곡선 적용 (ADR 0112 후속)

- **무엇을**: 0112 가 깐 `ease-soft` 토큰을, entrance 애니가 있던 나머지 표면 전부에 적용해 "떠오르는 모든 것"이 같은 부드러운 곡선으로 튕김 없이 안착하게 통일했다. 기존엔 `animate-in zoom-in-95 slide-in-*` 만 있고 이징 토큰이 없어 tw-animate-css 기본 타이밍으로 들어오던 곳들이다. **오버레이**: dropdown-menu·popover·select content entrance 에 `ease-soft duration-(--duration-fast)` 추가(드롭다운/팝오버/선택 팝업이 빠르게 부드럽게 뜸·shadow-md 는 0112 정련값 자동 승계·command 팔레트는 DialogContent 상속이라 이미 적용·dialog 가운데 모달·login 은 0112 에서 완료). **셸**: app-shell 콘텐츠 영역 라우트 전환 entrance(`slide-in-from-left-8`)에 `ease-soft`·tab-bar 새 탭 등장(`slide-in-from-left-2`)에 `ease-soft`. 곡선 1줄씩 additive 추가 — 형상·duration·동작 불변(룩만).
- **검증결과**: 완료 게이트 전부 green — ① `build`(tsc→dist 실재) ② `test` **310** ③ `test:it` **291** ④ `depcruise`(L2 0·경계 0·301+120) ⑤ `dist` 실재 ⑥ `demo:check`(next build 6/6). 死메타 점검: `ease-soft` 소비처가 8개 컴포넌트로 확장됨을 grep 증명(card·dialog·dropdown·popover·select·login·tab-bar·app-shell) — 토큰은 0112 에서 빌드 CSS 컴파일 확인 완료(`ease-soft` 유틸 재사용). **코드 게이트 통과 + 화면 미확인(§5.2 — 소비 앱 없어 브라우저 불가, 데모 시각=사용자)**. 계약 전부 additive(곡선 유틸 1줄씩)·시각 비파괴(props/형상/duration/동작 불변·색 토큰 불변).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: 데모 시각 검증(사용자·룩 변경만) — 드롭다운/select/팝오버 soft 등장·라우트 전환·탭 등장·전체 부드러움 일관성 라이브 확인. L2 통보(룩 갱신·0111+0112 묶음)는 사용자 지시 후. 로드맵 다음(모바일 앱 프레임워크 또는 차트/폼 엔진).

---

## 2026-06-23 · 유순한(soft) 시각 톤 + 세련된 모션 — 부드러운 착지 이징·층진 그림자·마이크로 인터랙션 확장 (ADR 0112·한 사이클 통합)

- **무엇을**: 0111 토큰 단일 출처 위에 룩의 "결"을 다듬어 딱딱함을 덜었다. **토큰(tokens.css·additive+값 정련)**: 부드러운 착지 이징 `--ease-soft`(`cubic-bezier(0.05,0.7,0.1,1)` — 빠르게 떠올라 아주 천천히 내려앉아 튕김 없이 자리잡는 M3 emphasized-decelerate 계열·`ease-soft` 유틸 생성) 신설. 그림자 토큰을 **층진 값**으로 정련 — 가까운 접촉 그림자 + 멀리 퍼지는 광막을 겹쳐(lg/xl 은 3층) 더 부드럽고 깊게(blur·spread 기하만 손봄·`--shadow-color`/`--shadow-opacity` 라이트/다크 보강 메커니즘 그대로라 다크·테마 정합 보존·기존 `shadow-sm~xl` 소비처 전부 자동 승계, 컴포넌트 편집 0). **컴포넌트(룩만·비파괴)**: 버튼 전환 타이밍을 토큰(`duration-fast`·`ease-standard`)으로 참조(브라우저 기본 → 단일 출처)·입력칸 `transition-[color,box-shadow,border-color]` 로 focus 링이 부드럽게 스며들게(+선행 한글 받침 클리핑 회피 py 제거 정합)·카드 hover lift 를 `ease-emphasized`→`ease-soft`·가운데 모달 entrance 에 `ease-soft`·로그인 카드 mount 시 아래에서 부드럽게 떠오르는 등장(`animate-in fade-in slide-in-from-bottom-2`·`ease-soft`·`duration-slow`·`motion-reduce` 존중) + 표면 `shadow-lg`→`shadow-xl`(가장 떠 있는 표면) + 여백 리듬(mb-7·mt-7·space-y-5). ★색·radius·폰트는 테마 엔진이 런타임 소유하므로 한 줄도 안 건드림(radius 변경은 0111 동일 근거로 기각).
- **검증결과**: 완료 게이트 전부 green — ① `build`(tsc→dist 실재) ② `test` **310** ③ `test:it` **291** ④ `depcruise`(L2 0·경계 0·301+120 모듈) ⑤ `dist` 실재 ⑥ `demo:check`(next build 6/6). 死메타 점검: `ease-soft`(cubic-bezier(.05,.7,.1,1))가 **빌드 CSS 산출물에 실제 컴파일**됨을 grep 으로 확인(`.next/static/css` — web-gate-blindspot 존중·tsc 가짜 green 회피)·소비처 card·dialog·login 3곳 grep 증명·`shadow-xl` 은 login 이 실소비(이전 死메타였던 토큰 활성화). **코드 게이트 통과 + 화면 미확인(§5.2 — 소비 앱 없어 브라우저 불가, 데모 시각=사용자)**. 계약 전부 additive(새 `--ease-soft`/`ease-soft`)·시각 비파괴(그림자 값 정련·컴포넌트 룩만·props/형상/동작 불변·색 토큰 불변).
- **관련 커밋**: (이 작업 커밋 — soft 디자인 + 선행 lookup picker UX 별도 커밋)
- **다음 할 일**: 데모 시각 검증(사용자·fresh seed 불요·룩 변경만) — 로그인 카드 soft float-up·xl 그림자·카드 hover lift soft 곡선·입력 focus 부드러운 진입·모달 entrance·층진 그림자 깊이·reduced-motion 존중 라이브 확인. L2 통보(룩 갱신·0111+0112 묶음)는 사용자 지시 후. 로드맵 다음(모바일 앱 프레임워크 또는 차트/폼 엔진).

---

## 2026-06-21 · 디자인 시스템 고도화 — motion·shadow 토큰 단일 출처 + 마이크로 인터랙션 + 로그인 브랜딩 (ADR 0111 s1~s4·한 사이클 통합)

- **무엇을**: vben 이식(0076~0080)으로 흩어진 그림자·모션 하드코딩을 `tokens.css` 단일 출처 토큰으로 체계화하고, 그 위에 마이크로 인터랙션·로그인 브랜딩을 얹었다. **s1 토큰**: `@theme` 에 `--ease-standard/emphasized`(→`ease-*` 유틸)·`--duration-fast/base/slow`(150/300/500ms·`duration-(--duration-base)` 커스텀 프로퍼티 문법으로 참조)·`--shadow-sm/md/lg/xl`(순흑 대신 색조 `--shadow-color`+농도 `--shadow-opacity` 런타임 변수 기반 부드러운 elevation·다크에서 `:root`/`.dark` 가 농도를 키워 보강) 신설 → 기존 `shadow-*` 사용처(card·popover·dialog·dropdown·select·switch·segmented·grid-chrome·login 등)가 자동 승계(단일 출처·추가 컴포넌트 편집 0). 흩어진 `duration-150/300/500`·`ease-in-out` 하드코딩(dialog 측면시트/가운데모달·segmented·tab-bar·app-shell)을 토큰으로 수렴(값 동일=모션 비파괴). 200ms 레이아웃 값(드로어 마스크·서브메뉴·아이콘 scale)은 토큰 3단계와 미매칭 vben 고유라 유지. **s2~s3 컴포넌트·마이크로 인터랙션**: Card `interactive` opt-in prop 신설(hover lift=미세 translate + shadow 한 단계 승급, `ease-emphasized`+`duration-base`, `motion-reduce:` 로 reduced-motion 존중, 색 불변)·dialog 가속곡선 `ease-standard` 토큰화·workbench 프로젝트 셀 hover 그림자를 토큰 전환으로·AnalysisOverview 통계카드 `interactive`(실소비). **s4 로그인**: login-form 에 `brand` 슬롯 prop(additive·소비 앱 상호 브랜딩 주입 지점)·실패 안내 fade-in(`animate-in`·motion-reduce 존중)·카드 표면 `shadow-lg` 승급 + 데모 로그인 페이지를 좌우 분할(가라앉은 표면 위 포인트색 광막 브랜드 패널 + 폼·좁은 화면=폼만+브랜드 슬롯). ★색·radius·폰트는 테마 엔진이 런타임 소유하므로 한 줄도 안 건드림(색 불변).
- **검증결과**: 완료 게이트 전부 green — ① `build`(tsc→dist 실재) ② `test` **310** ③ `test:it` **291** ④ `depcruise`(L2 0·경계 0·301+120 모듈) ⑤ `dist` 실재 ⑥ `demo:check`(next build 6/6 — 커스텀 유틸 `duration-(--duration-fast)`·`ease-standard`·`ease-emphasized`·신규 shadow 토큰이 실제 CSS 로 컴파일됨을 검증). 死메타 점검: 추가 토큰 전부 컴포넌트가 실사용함을 grep 으로 증명(ease-standard=dialog·ease-emphasized=card/workbench·duration-fast/base/slow=dialog/segmented/tab-bar/app-shell/card/login·shadow-color/opacity=shadow 토큰 값 내부·shadow-sm~xl=기존 다수 사용처). 잔여 하드코딩 `duration-300/500` 0(grep). **코드 게이트 통과 + 화면 미확인(§5.2 — 소비 앱 없어 브라우저 불가, s5 데모 시각=사용자)**. 계약 전부 additive(새 토큰·Card `interactive`·LoginForm `brand`)·시각 비파괴(룩만·기존 props/형상/동작 불변·색 토큰 불변).
- **참고**: demo:check 의 `@import` 순서 경고는 tokens.css 의 Pretendard `@import`에 대한 기존 무해 경고(이번 변경은 `@import` 추가·이동 0) — 빌드 성공. 별도 정리 대상.
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: s5 데모 시각 검증(사용자·fresh seed 불요·룩 변경만) — 카드 hover lift·버튼/입력 그림자 디테일·다크 그림자 보강·로그인 좌우 분할 브랜딩·reduced-motion 존중 라이브 확인. L2 통보(룩 갱신·0111)는 사용자 지시 후. 로드맵 다음(모바일 앱 프레임워크 또는 차트/폼 엔진).

---

## 2026-06-21 · 쿼리 화면 노출 구현 — 등록 (조인) 쿼리 → GET /query/:name → 표준 그리드 (ADR 0110 s1~s2)

- **무엇을**: 0045/0046 이 미룬 "join HTTP·화면 미노출" 갭을 닫는 노출 층. **s1(백엔드)**: 신규 `platform/query-exposure` 모듈(dynamic-entity 영역 형제·헥사고날) — `ExposedQueryRegistry`(ActionRegistry 동형 화이트리스트·미등록 404·SQLi/RCE 경계)에 소비측이 타입드 join 쿼리를 register 하면 `GET /query/:name` 이 검색·정렬·페이징을 얹어 `{items,total}`(/data 동형) 반환. 변환은 순수 `exposedRawToJoinSpec`(grid-to-spec 0042 로 평면 푼 뒤 디스크립터 key→(alias,field) 로 alias 한정 JoinWhereNode/JoinSort 로 옮김·분기 0·값변환/연산자/clamp 재사용·디스크립터 밖 컬럼 거부). 빌더에 터미널 `pageWith(spec)` 1개 additive(누적 select·join·scope 에 외부 스펙 얹어 기존 `queryJoinPage` 위임·새 엔진 0·서브쿼리 래핑 불요). **s2(화면+데모)**: 데모에 중립 정적 엔티티 2개(sample_order↔sample_customer)+등록기(`DemoQueryRegistrar`)+메뉴(`template='grid'`·`resource_url=/query/sample_orders`)+menu_columns(별칭 매핑)+표본 행 멱등 시드 — 커스텀 화면 0(표준 grid 그대로).
- **검증결과**: 완료 게이트 전부 green — ① `build`(tsc→dist 실재) ② `test` **310**(+8 변환 단위) ③ `test:it` **291**(+10 노출 층: join 페이지·검색[본/조인/숫자]·정렬[조인 desc]·페이징·미등록 404·디스크립터 밖 검색/정렬 거부·테넌트 격리) ④ `depcruise`(L2 0·경계 0·데모 120모듈) ⑤ `dist` 실재 ⑥ `demo:check`(next build 6/6). 死메타 점검: 검색·정렬·페이징이 join 결과 위에서 실작동·디스크립터 밖 컬럼 거부·미등록 404 를 it 로 못박음(설정만 아님)·메뉴 template='grid' 내장값(I-58 회피). **코드 게이트 통과 + 화면 미확인(§5.2 — 소비 앱 없어 브라우저 불가, s3 데모 시각은 코디네이터)**. 계약 전부 additive(새 HTTP /query/:name·새 export QueryExposureModule/ExposedQueryRegistry/ExposedQuery/ExposedColumn·빌더 pageWith·menu resource_url 값 — 기존 불변).
- **관련 커밋**: (이 작업 2커밋 — 노출 층 / 화면 바인딩+데모)
- **s3 데모 시각 검증 완료(2026-06-21·코디네이터·라이브 서비스)**: fresh seed(멱등·메뉴+표본 5행 추가)→`/sample-orders` 표준 그리드가 join 결과 렌더(컬럼 제목·고객코드·금액·**고객명**[조인 표시명 인라인]·무매칭 주문 마 고객코드/고객명 빈칸[null]·읽기 전용 버튼 0)·HTTP 실측(GET /query/sample_orders: join+표시명·검색[제목/고객명]·정렬 amount desc·페이징 size2 total5·디스크립터 밖 domain_id=999 무시 total5[격리 유지]·미등록 /query/nope **404**)·UI 검색 `?customer_name=갑`→2건 필터(주문 가·다)·콘솔 에러 0. 死메타0 실증.
- **다음 할 일**: L2 통보(노출 쿼리 출시·ADR 0110 메모 초안)는 사용자 지시 후. 로드맵 다음(차트/폼 엔진).

---

## 2026-06-21 · 잡 그리드 [실행/중지] 토글 버튼 교체 + cell-action 후 그리드 자동 갱신 (I-60 해결·ADR 0109 후속)

- **무엇을**: jobs 그리드의 `is_active` 체크박스 컬럼을 맨 앞 [실행/중지] 토글 버튼 하나로 교체(비활성→▶실행·활성→■중지). 클릭 즉시 서버 토글 액션이 is_active 를 뒤집어 저장+스케줄러 재동기화하고, 그리드가 새 상태로 자동 갱신된다. 동반으로 **I-60(cell-action 성공 후 그리드 미갱신)** 을 일반 해결. 신규: 내장 field type `toggle-action`(셀 값=상태로 버튼 결정·분기 데이터 주도·defs.tsx)·서버 액션 `job.toggle`(`ToggleJobUseCase`/`ToggleJobService`+`JobRepository.setActive`·잡 없음 400·도메인 중립 메시지 "활성화됨"/"중지됨")·cell-action **refresh 브리지**(`setCellGridRefresh`/`requestCellGridRefresh`·읽기 그리드 크롬이 마운트 시 router.refresh 등록·언마운트 해제). `job.run`·`job.toggle` 둘 다 서버 액션 성공 후 그리드 재조회. is_active 저장 컬럼·백엔드 job.run 액션·RunJobService 는 유지(스케줄 발화·it 화이트리스트 테스트 보존). run 수동실행 컬럼 제거(토글이 대체).
- **검증결과**: 완료 게이트 전부 green — ① `build`(tsc→dist 실재) ② `test` **302** ③ `test:it` **281**(job +2: 토글 use-case is_active 뒤집힘+스케줄러 등록/해제 실증·토글 HTTP 200/없는 id 400) ④ `depcruise`(L2 0·경계 0) ⑤ `dist` 실재 ⑥ `demo:check`(next build 6/6 — 'use client'/서버경계). 死메타 점검: 토글 셀이 실제 서버 토글·resync·그리드 refresh 까지 도는지 it 로 실증(설정만 아님). 계약 전부 additive(field type `toggle-action`·서버액션 `job.toggle`·refresh 브리지·내부 포트 `JobRepository.setActive`·메시지 `grid.toggleAction` — 기존 불변). **데모 시각 검증 완료(2026-06-21·fresh seed·admin)**: 맨 앞 상태 컬럼 ▶실행→`POST /actions/job.toggle` 200·DB is_active=true·`재동기화 활성 등록 1/1`→**reload 0 으로 버튼 ■중지 자동 전환**(I-60 해소 실측)·역방향 ■중지→is_active=false·`0/1`→▶실행 복귀·run 수동실행 컬럼 사라짐(10컬럼)·콘솔 에러 0.
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: 데모 시각 검증(코디네이터). 로드맵 다음(차트/폼 엔진). L2 통보(@Cron→jobs 이전)는 인증+멀티테넌트 묶음과 함께 사용자 지시 후.

---

## 2026-06-21 · 범용 Job 스케줄러 데모 시각 검증 (ADR 0109 후속·화면 미확인 해소)

- **무엇을**: 구현(aac623c) 시 사용자 몫으로 남긴 `/jobs` 화면 시각 검증을 fresh seed 후 라이브 데모에서 직접 수행. 부팅 로그·DB·네트워크·그리드 DOM 으로 전 경로 실측.
- **검증결과**: 전부 green — ① `/jobs` 그리드가 데모 잡 행 렌더(설명·service=demo·method=heartbeat·schedule_type **코드콤보 라벨 "고정 간격(ms)"**·sched_value 60000·OK/NG·▶실행) ② 부팅 로그 `@Schedulable 화이트리스트 수집 1건: demo.heartbeat`·`수동 실행 액션 등록: job.run`·`재동기화 활성 등록 0/1`(비활성 미등록=정확) ③ **▶수동실행** → `POST /api/actions/job.run` 200 → DB `ok_count 0→1`+`last_result="OK demo.heartbeat ...Z"`(UTC) — 화이트리스트 호출+결과 기록 실증, 비활성에도 실행됨 ④ **is_active 토글→저장** → 서비스 로그 `잡 재동기화 — 활성 등록 1/1`(재시작 0·라이브 SchedulerRegistry 등록)·DB is_active=t ⑤ **FIXED_RATE 60s 자동 발화** → 등록(8:15:33) 정확히 +60s(8:16:33) 자동 실행 → `ok_count 1→2`+새 last_result. **갭 발견 I-60**: ▶수동실행 후 그리드가 자동 갱신 안 됨(새로고침 전까지 ok_count 0 표시·액션 자체는 정상) — STATUS 이슈 원장 등재.
- **관련 커밋**: (이 문서 갱신 커밋)
- **다음 할 일**: I-60(cell-action 성공 후 그리드 리프레시) 별도 /next 후보. 로드맵 다음 항목(차트/폼 엔진). L2 통보(@Cron→jobs 이전)는 인증+멀티테넌트 묶음과 함께 사용자 지시 후.

---

## 2026-06-21 · 범용 Job 스케줄러 구현 — jobs(SSOT)+동적 SchedulerRegistry+@Schedulable 화이트리스트 (ADR 0109·s1~s5)

- **무엇을**: 모든 주기 작업을 `jobs` 테이블 한 곳(SSOT)에서 등록·관리·실행하는 도메인 중립 L1 자산(opt-in `JobModule`). `@Cron` 하드코딩 대신 **DB 행이 런타임 스케줄을 구동**한다. 신규: `JobOrmEntity`(StandardOrmEntity+잡 10컬럼·`unique(domain_id,service,method)`)·`@Schedulable` 데코레이터+`SchedulableRegistry`(DiscoveryService/MetadataScanner 부팅 수집·화이트리스트=RCE 차단)·`SchedulerPort`/`NestSchedulerAdapter`(SchedulerRegistry/cron 격리·FIXED_DELAY=엔진 소유 자기 재예약 타임아웃)·`ScheduleStrategy` 전략 레지스트리(schedule_type→등록·분기 0)·`SyncJobsUseCase`(부팅·저장 후 재동기화)·`RunJobUseCase`(실행 결과 ok/ng·last_result UTC·예외 격리·domain_id 테넌트 바인딩)·`seedJobs`(jobs adopt+화면)·`SCHEDULE_TYPE` 공통코드 그룹. **K1=(A) 확정**: 코드 소유 jobs 테이블을 메타 adopt(DDL 0)해 `/data/jobs` 표준 그리드 경로 그대로 탐(신규 커스텀 화면 0). 정제: ModuleRef 대신 Discovery 수집 핸들 직접 호출·저장→재동기화는 신규 `EntityWriteNotifier`(shared·PlatformModule)·adopt 는 제네릭 `seedAdoptEntity`·▶ 수동실행은 web 내장 cell-action `job.run`(menu_buttons 에 logic 없음). 데모: `DemoHeartbeatJob`(@Schedulable 중립 샘플)+잡 1건 시드+JobModule 장착.
- **검증결과**: 게이트 green — `build`(tsc→dist 실재)·`test` **302**(신규 schedule-strategy·job 패치 spec)·`test:it` **279**(신규 `job.int-spec` 11 — K1 adopt: `/data/jobs` insert 가 id/domain_id/audit 채움 실증·is_active 토글→실등록/해제·화이트리스트 밖 등록 거부+수동 실행 **400**·예외 격리·**FIXED_RATE 50ms 실주기 발화** 실증)·`depcruise`(L2 0·dynamic-entity 경계 0)·`demo:check`(next build 6/6). 계약 전부 additive(opt-in JobModule·exports: JobModule/Schedulable/ScheduleType/seedJobs/seedAdoptEntity·새 의존성 `@nestjs/schedule`+`cron`). **화면 미확인**(이 repo 소비 앱 없음 §5.2 — 데모 fresh seed 후 토글·▶·저장 재동기화 시각 검증은 사용자).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: 데모 fresh seed 시각 검증(사용자) → 차트/폼 엔진 등 로드맵 다음 항목. L2 통보(기존 `@Cron`→jobs 이전 가이드·ADR 0109)는 인증+멀티테넌트 묶음과 함께 사용자 지시 후 발송.

---

## 2026-06-21 · 검색폼이 그리드 잠식하는 문제 — 검색 카드 높이 최대 절반 캡

- **무엇을**: 검색칸이 많거나(좁은 폭에서 1열로 쌓일 때) 펼치면(더보기) 검색폼이 무한정 길어져 그리드 영역을 화면 밖으로 밀던 문제 수정. `search-filters.tsx` 검색 카드를 GridChrome 컨테이너(검색+그리드)의 **최대 절반(`max-h-[50%]`)**으로 캡하고 `flex-col` 로 만들어, 필드 영역(`flex-1 min-h-0 overflow-y-auto`)만 내부 스크롤되고 더보기/리셋/조회 줄(`shrink-0`)은 항상 보이게 함 → 그리드 영역이 항상 절반 이상 확보됨. 짧으면 캡 무동작(자연 높이). 드롭다운/피커는 포털이라 스크롤 박스에 안 잘림.
- **검증결과**: 게이트 green — depcruise 위반 0·web .mjs 150·demo:check(next build) 6/6 Compiled. **★실브라우저(데모)**: 680×720 좁은 폭에서 검색 펼침→검색 카드 ~절반(필드 내부 스크롤바)·조회 줄+그리드+페이저 항상 보임·그리드 ≥절반(측정 cardH 361 vs gridAreaH 349). 넓은 폭(1100)에선 캡 무동작·검색 작고 그리드 큼.
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: 범용 Job 스케줄러 /design(jobs 테이블+화면·동적 SchedulerRegistry·@Schedulable 화이트리스트).

---

## 2026-06-21 · lookup 팝업 행 선택 불가 버그 수정 — onCellMouseDown 가드 컨테이너 스코프화

- **무엇을**: lookup 팝업(LookupModal·ADR 0108)에서 행을 클릭해도 푸터 [선택]이 영구 disabled 라 행 선택·다중 채움·검색 픽이 전혀 안 되던 결함 수정. 근본 원인=`draft-grid.tsx` `onCellMouseDown` 가드(`el.closest('[role="dialog"]…')` 면 return)가 포털 모달 mousedown 의 바깥 그리드 가로채기를 막으려던 것인데, lookup 팝업은 자기 그리드도 다이얼로그 안에 둬서 그 팝업 그리드 자기 셀 mousedown 까지 삼켜 활성 행이 영영 안 잡혔다. **수정**: 가드를 "이 그리드 자기 컨테이너 밖 포털만 무시"로 좁힘(`&& !selection.containerRef.current?.contains(el)`) — 팝업 자기 셀은 컨테이너 안이라 통과, 바깥 그리드로 React-버블된 모달/드롭다운 이벤트는 컨테이너 밖이라 그대로 차단(원래 파일 모달 닫힘·드롭다운 항목 유실 방지 보존).
- **검증결과**: 게이트 green — depcruise 위반 0·web .mjs 150·demo:check(next build) Compiled successfully 6/6·dist 불변·backend 무관(web 단일 파일). **★실브라우저 확인(데모 fresh seed)**: sample_doc 분류 셀 편집→팝업이 sample_category 화면대로(분류명·분류코드 2칸+검색)·베타 행 클릭→[선택] 활성화→픽→분류코드=B(동명 자동)·분류표시=베타(ref_field_map) 다중 채움·"변경 1건" dirty. s1(구성 가능 팝업)+s2(다중 채움)+s3(검색 lookup 동일 팝업) 픽 경로 전부 실동작.
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: L2 통보(0052~0108 묶음·발송 사용자 지시 후). 후속 후보: refEntity 등록 엔티티 드롭다운·resource 다대일 선택 UI·범위 date 피커 승격.

---

## 2026-06-21 · lookup 고도화 — 구성 가능 팝업·선택 시 행 다중 채움·검색 lookup (ADR 0108·s1~s5)

- **무엇을**: ADR 0104 공통 LookupModal 의 (자동 2칸·단일값·검색 보류)를 설계대로 끌어올렸다. 전부 additive — 미지정 시 기존 동작 보존. keystone 3종 전부 코드 실측으로 전제 확인 후 구현(설계대로).
  - **s1 구성 가능 팝업**: LookupModal 이 열릴 때 `resourceUrl` 로 대상 엔티티 자체 화면 메타를 시도 로드(`fetchScreenMetaByResource`)해 `toGridColumns`/`toSearchFilters` 로 그 화면대로 그린다(못 찾으면 표시/값 2칸 fallback·비파괴). 백엔드: menu out-port `findMenuByResourceUrl`·`GetScreenMeta.executeByResource`·컨트롤러 `GET /menus/screen?resource=`(택일·`?path=` 불변). 별도 팝업 빌더 0 — 그 엔티티 화면 컬럼/검색 셋업이 곧 팝업 구성.
  - **s2 선택 시 행 다중 필드 채움**: 순수 `lib/grid/lookup-fill.ts`(`resolveLookupFill` 명시 매핑 우선→동명→없는 컬럼/필드 무시·`parseRefFieldMap`). `EditRenderProps.mergeRow`/`gridColumnKeys`/`refFieldMap` additive·`LookupModal.onPick(value,displayText,row?)` 3인자 additive·draft-grid 가 mergeRow 를 setCell 다중으로 구현(편집 진입-전 스냅샷 1개라 커밋 시 undo 1동작 자동 묶임). 신규 DB 컬럼 `ref_field_map`(varchar·JSON·`menu_columns`/`menu_detail_columns`·ORM/도메인/매퍼/port 전파·마이그레이션 0).
  - **s3 검색 lookup**: `lookup` 필드 def 에 search capability 추가(`SearchLookup`=같은 LookupModal 공유)·`SearchFilter.lookup`/`SearchRenderProps.lookup` additive·`toSearchFilters` 가 `lookupSourceOf` 로 채움·`search-filters.tsx` 가 lookup 전달·`SEARCH_FIELD_EDITOR` 시드 +`lookup`(0104 가 보류한 검색 死메타 해소).
  - **s4 빌더**: 컬럼셋업 grid 모드에 `ref_field_map` 입력칸(JSON·`validateRefFieldMap`)·검색 lookup 은 `searchEditor='lookup'` + 같은 ref* 공유(별도 입력 없음).
  - **s5 데모 시드**: sample_category 에 `code` 추가(2칸 그리드=구성 가능 팝업 실증)·sample_doc 에 `code`(동명 자동)·`categoryLabel`(ref_field_map `{"categoryLabel":"name"}` 명시) 추가·category 컬럼 `search_editor='lookup'`. fresh seed 절차는 demo-db-reset 메모.
- **검증결과**: 완료 게이트 전부 green — build(tsc→dist 실재)·test **291**(+5: executeByResource ok/null·resolveLookupFill/parseRefFieldMap)·test:it **268**·depcruise(L2 0·268+115)·dist 실재·web .mjs **150**(+5 lookup-fill)·demo:check(next build exit0·CSS 경고는 기존 I-52 Pretendard). 死메타0: 순수 fill 단위로 다중 주입 못박음·검색 lookup def 등록(isImplementedWidget)·by-resource 화면 메타 it. **화면 미확인**(§5.2·web-gate-blindspot — 팝업이 화면대로 렌더·선택 행 다중 주입·검색 픽은 데모 fresh seed 후 사용자).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: **데모 fresh seed 후 사용자 시각 검증(§5.2)** — ① sample_doc 분류 셀 편집→팝업이 sample_category 화면대로(name+code 2칸) ② 행 선택→category(=id)·code(동명 자동)·categoryLabel(ref_field_map)·읽기 표시명 ③ 검색칸 분류 lookup 픽→필터 적용. 후속 후보: refEntity 등록 엔티티 드롭다운·resource 다대일 선택 UI·범위 date 피커 승격.

---

## 2026-06-21 · 그리드 셀 mousedown 가드에 포털 모달 예외 추가 (파일/lookup 모달 즉시 닫힘 버그)

- **무엇을**: `draft-grid` 의 `onCellMouseDown` 가드 selector(`[data-radix-popper-content-wrapper],[role="listbox"]`)에 `[role="dialog"]` 를 더했다. radix Dialog(파일·lookup 팝업)는 포털이라 DOM 은 body 에 있지만 React 이벤트는 셀로 버블한다 — 모달 안 클릭이 `commitEdit(null)` 을 타고 활성 편집을 커밋, 그 리렌더가 모달을 즉시 언마운트해 "열자마자 닫힘"으로 보이던 결함. 가드에 dialog 를 추가해 모달 내부 mousedown 만 셀 선택/커밋에서 제외(다른 셀 클릭 커밋은 그대로). DOM 가드 한 줄·메타/동작 변경 0·additive.
- **검증결과**: 완료 게이트 전부 green — build(tsc→dist 실재)·test **289**·test:it **268**·depcruise(L2 0·268+115)·dist 실재·web .mjs **145**·demo:check(next build exit0·경고는 기존 I-52 Pretendard). web .mjs 무변경(DOM 이벤트 가드는 jsdom 외 브라우저 포털 동작이라 단위 비대상). **화면 미확인**(§5.2·web-gate-blindspot — 파일/lookup 셀 편집 시 모달이 떠 있고 모달 안 클릭에 안 닫히는지 실브라우저 확인은 사용자).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: 데모 fresh seed 후 사용자 실브라우저 재검증 — 파일 셀·lookup 셀 편집 모달 열림 유지·모달 안 상호작용 정상·바깥 셀 클릭 시 정상 커밋. 그 후 그리드 셋업 s5 시각 검증(§11 성공 기준 전수) 잔여 항목.

---

## 2026-06-20 · 빌더 UX 보강 묶음 — 모달 닫힘 가드·컬럼 설명·분리 비율 UI·lookup 소스 UI (ADR 0107)

- **무엇을**: 그리드 셋업 고도화(0102~0106) 후속 빌더 UX 갭 4종을 한 사이클로 구현. 전부 additive·도메인 중립·死메타0.
  - **① 파일 모달 focus-outside 닫힘 가드**: `ActionModal` 에 옵셔널 dismiss 패스스루(`onFocusOutside`·`onInteractOutside`·`onPointerDownOutside`→Radix Dialog.Content) 추가(미전달=기본 닫힘 불변). `FileUploadCell` 이 [파일 선택]→OS 파일창 떠 있는 동안(`pickingRef`)만 `preventDefault`, 파일창 닫혀 창 포커스 복귀(window focus·input change)에 해제 → 파일창 중 모달 유지·기존 닫힘(ESC·바깥클릭·X·[닫기]) 불변.
  - **② 컬럼 설명(description)**: menu_columns·menu_detail_columns ORM 의 기존 `description`(정의만) 소생 — **신규 DB 컬럼 0**. 도메인 `MenuColumn`·매퍼·`NewMenuColumn`·web `MenuColumn`·`ColumnInput` 노출 + 빌더 컬럼셋업(master) 설명 입력칸 + 표시(읽기 헤더 title 툴팁=read GridColumn.hint→draft-grid headerTitle·검색폼 라벨 title 힌트=SearchFilter.hint). 입력→PATCH→재조회→표시 한 체인.
  - **③ 분리 비율 UI**: detail-setup 배치 드롭다운 옆 비율 입력칸(1~99·비우면 50)→blur·Enter 에 `updateMenu` PATCH(splitRatio·detailLayout 패턴 동형·실패 원복). `MenuInput.splitRatio` 추가(엔진은 0105 재사용).
  - **④ lookup 소스 UI + entity_columns 정리**: 컬럼셋업(grid 모드)에 `refEntity`/`refValueField`/`refDisplayField` 텍스트 입력칸 추가→menu_columns 저장(web lookup 팝업 0104 소비). ★死메타 재발 방지: 참조 소비처 둘(팝업=menu_columns·표시 조인 buildRefSpecs=entity_columns)을 정리 — 빌더 저장 시 화면이 엔티티 화면(`entityOfMenu`)이면 web 가 같은 참조를 엔티티 컬럼에도 반영(신규 `PUT /entities/by-name/:name/columns/:column/ref`·엔티티/컬럼 없으면 no-op). web 가 menu↔entity 단일 출처라 오케스트레이션은 web·백엔드 모듈 경계 불변. 신규 in-port `setColumnRef`(ok/no-entity/no-column 단위 3).
- **검증결과**: 완료 게이트 전부 green — build(tsc→dist 실재)·test **289**(+3 setColumnRef: ok/no-entity/no-column)·test:it **268**·depcruise(L2 0·268+115)·dist 실재·web .mjs **145**(무변경 — ①③④=DOM/오케스트레이션 글루·②=데이터 매핑·핵심 백엔드는 단위)·demo:check(next build exit0·경고는 기존 I-52 Pretendard). 死메타0: setColumnRef 엔티티 참조 반영 단위로 못박음·표시 조인 자체는 0043·0106 int. **화면 미확인**(§5.2·web-gate-blindspot — 모달 유지·헤더 툴팁·비율 변경·lookup 소스 표시명은 데모 시각=사용자).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: **데모 시각 검증(사용자·§5.2)**: fresh seed 후 — ① 파일 셀 편집 모달이 OS 파일창 떠도 안 닫힘 ② 컬럼 설명 입력→헤더 호버 툴팁·검색 라벨 호버 ③ 상세 셋업 비율 입력→master-detail 공간 비율 변경 ④ 그리드셋업 lookup 소스 입력→팝업 소스·읽기 표시명(엔티티 화면이면 entity_columns 자동 반영). 별도 후속(/design 필요): refEntity 등록 엔티티 드롭다운·구성 가능한 lookup 팝업 화면(팝업 칼럼/검색을 메타로).

---

## 2026-06-20 · I-60 수정 — lookup/참조 컬럼 읽기 표시를 표시 라벨로 (ADR 0106)

- **무엇을**: 데모 시각 검증에서 발견된 I-60(lookup `category` 셀이 읽기 모드에서 raw uuid 노출)을 systematic-debugging 으로 근본부터 규명 후 한 사이클로 수정. **실측으로 두 원인 겹침**을 재현 스파이크로 확정:
  - **원인①(데모 시드)**: 참조 메타가 entity_columns 아닌 menu_columns 에만(s3 SQL UPDATE) 박혀 `buildRefSpecs`(entity_columns ref 를 읽음)가 RefSpec 0개 → leftJoin 0 → `category__display` 부재 → `refDisplay` 가 raw 값 폴백.
  - **원인②(엔진)**: lookup 이 저장하는 식별자(uuid)를 string 컬럼이 text 로 담아, 단일 참조 조인 ON `ref.id(uuid) = e.category(varchar)` 를 Postgres 가 거부(스파이크로 `operator does not exist: uuid = character varying` 확인). 0043 의 기존 it 는 업무키 text=text 만 검증해 이 경로가 안 드러났었다.
  - **수정**: ⓐ엔진 `query-runner` 단일/배열 참조 매칭 키를 `::text` 로 캐스팅(`ref.{value}::text = e.{column}::text`·배열은 멤버 `a.{value}::text = ANY(...)`) — uuid·bigint·text 를 충돌 없이 흡수, text=text 기존 동작은 `text::text` 동치라 무변경. ⓑ데모 `sample_doc.category` 엔티티 컬럼에 ref*(refEntity='sample_category'·refValueField='id'·refDisplayField='name') 선언 — 참조 관계는 엔티티 성질이라 엔티티 컬럼이 단일 출처(sync 가 menu_columns 로 전파·표시·편집·검색 한 출처 구동). 데모 `seedGridSetupSamples` 의 menu_columns lookup SQL 은 비-fresh 재시드 보장 위해 유지.
  - **web 코드 변경 0**: `refDisplay`/`resolveCellText` 는 행의 `${col}__display` 만 보면 되므로 백엔드가 실어주면 자동 표시.
- **검증결과**: 완료 게이트 전부 green — build(tsc→dist 실재)·test **286**(백엔드 무변경)·test:it **268**(+3: dynamic-entity 엔티티 ref id→'알파' 전체 스택 1·query-runner-ref uuid 참조 표시/검색 2)·depcruise(L2 0·268+115)·dist 실재·web .mjs **145**(무변경)·demo:check(next build exit0·경고는 기존 I-52 Pretendard뿐). 死메타0: uuid 식별자 참조가 표시명으로 인라인·미매칭 null·표시명 검색을 it 로 못박음. **화면 미확인**(§5.2·web-gate-blindspot — 데모 fresh seed 후 분류 셀 '알파' 시각 확인은 사용자).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: **그리드 셋업 s5 — 데모 시각 검증(사용자·§5.2)**: fresh seed 후 §11 성공 기준 전수(A 빌더 드롭다운 새 위젯·D readonly 코드콤보 라벨·B 범위 셀 편집/notBetween·E lookup 팝업 역류·**I-60 분류 셀 '알파' 읽기 표시**·F 비율·G 셋업 펼침 스크롤). 별도 후속: 검색 lookup 위젯·범위 date 피커 승격.

---

## 2026-06-20 · 그리드 셋업 고도화 s4 — master-detail 분리 비율 + 셋업 펼침 컨테인 (ADR 0105 F/G)

- **무엇을**: 스펙 s4(F splitRatio + G 셋업 펼침 레이아웃 컨테인)를 한 사이클로 구현. 전부 additive·동작 변경 0(비율 미지정=현행 5:5 보존).
  - **F splitRatio**(`menus.split_ratio` additive): ORM(nullable int)·도메인 Menu·NewMenu·매퍼(toDomain/fromNewMenu)·web Menu 타입·web MasterDetail props 에 노출. `lib/grid/split-ratio.ts` 신설(순수): `masterGrow(ratio)`(null/NaN=50·1~99 clamp)·`detailGrow(ratio,count)`((100-비율)/섹션수 동률). MasterDetail 이 마스터 div `flexGrow=masterGrow`, 상세 섹션 `flexGrow=detailGrow`(flex-basis 는 flex-1=0% 유지·좌우·상하 공통). grid-screen 이 `menu.splitRatio` 전달. 미지정=50(현행 5:5 보존=비파괴).
  - **G 셋업 펼침 컨테인**: 빌더 MenuEditor 탭 콘텐츠 패널(`min-h-0 flex-1`)이 부모 `overflow-hidden` 섹션 안에서 긴 셋업(컬럼 셋업 grid)을 펼치면 잘려 안 보이던 것을, 패널에 `overflow-auto` 를 더해 **자기 pane 안에서 세로 스크롤**하도록 컨테인(ADR 0105 패턴·메타·동작 불변·순수 CSS). 내용이 들어차면 변화 없음·넘치면 클립 대신 스크롤(비파괴).
- **검증결과**: 완료 게이트 전부 green — build(tsc→dist 실재)·test **286**(Menu 도메인 픽스처 4곳 splitRatio 보강·persistence int 에 split_ratio 70 라운드트립 단언)·test:it **265**·depcruise(L2 0·268+115)·dist 실재·web .mjs **145**(+3 split-ratio: 기본50·clamp·동률 분배)·demo:check(next build exit0). 死메타0: split_ratio ORM↔도메인↔메타 라운드트립 + masterGrow/detailGrow 단위로 못박음. **화면 미확인**(§5.2·web-gate-blindspot — 실제 비율 변경·셋업 펼침 스크롤 컨테인은 s5 데모 시각·G 의 정확한 깨짐 지점 확정도 데모 몫·ADR 0105 명시).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: **s5 — 데모 시각 검증(사용자·§5.2)**: fresh seed 후 §11 성공 기준 전수 — A 빌더 드롭다운에 새 위젯 노출+런타임 적용·D readonly 코드콤보 라벨·B 범위 셀 2칸 편집/저장·notBetween 검색·E lookup 팝업 오픈→행선택 역류·F 비율 변경·G 셋업 펼침 스크롤. 별도 후속: 검색 lookup 위젯·범위 편집 date 피커 승격(필요 시).

---

## 2026-06-20 · 그리드 셋업 고도화 s3 — 공통 lookup 팝업 + refUrl(I-43) 소생 (ADR 0104 E)

- **무엇을**: 스펙 s3(E 공통 lookup 팝업 + 예약 메타 refUrl 소비)를 한 사이클로 구현. 컬럼 참조 메타로 띄우는 메타 주도 미니 그리드 1개(커스텀 화면 0).
  - **web MenuColumn ref\* 노출**(api.ts): `refUrl`·`refEntity`·`refValueField`·`refDisplayField` 옵셔널 추가. 백엔드 직렬화는 ScreenColumn=도메인 MenuColumn(이미 ref\* 보유)을 그대로 응답하므로 **와이어엔 이미 존재** — web 타입만 노출(추가 직렬화 0·additive).
  - **lookup 소스 해석**(`lib/grid/lookup.ts` 신설·순수): `lookupSourceOf(col)` — refUrl 우선, 없으면 refEntity→`/data/:entity` 파생, 둘 다 없으면 null(미설정 안내). value=refValueField??'id'·display=refDisplayField??value. **I-43 refUrl 死메타("정의만·소비처 0") 소생**.
  - **`LookupModal` 공통 컴포넌트**(data-grid/lookup-modal.tsx): `ActionModal`(0090·size='wide') + `GridChrome`(검색폼·표·페이저·3상태) 합성 — 팝업 자체가 "검색+그리드"의 메타 주도 미니 화면. 열릴 때 대상 데이터(resourceUrl)를 한 번 받아 클라이언트 쿼리(detail 그리드 동형·참조 데이터는 작아 한 번에·LOOKUP_FETCH_MAX 상한). 행 선택=GridChrome `onActiveRowChange` 통지→푸터 [선택]이 value(valueField)·표시(displayField)를 `onPick` 으로 역류·중앙 모달(0101 정합).
  - **`lookup` 편집 필드타입**(defs): 편집 진입=팝업 자동 오픈(picker)·`LookupCell` 트리거([찾기])·닫힘에서 커밋. 셀 값=코드(refValueField), 표시는 값→라벨 단일 resolver(refDisplay `__display` 포함). 참조 메타 미설정은 死박스 대신 안내(§7.6). `lookup`·소스를 GridColumn(read·통합)·EditRenderProps 로 threading(draft-grid 가 `def.lookup` 전달). GRID_COLUMN_EDITOR 시드 +lookup.
  - **자율 결정**: 검색 lookup 위젯은 **보류**(SEARCH_FIELD_EDITOR 미시드) — 검색칸 threading(SearchRenderProps)·search-filters 배선은 별개 분량이고, 死메타0 원칙상 "시드만 하고 미동작"을 피해 편집 lookup 만 완결. 팝업 그리드 컬럼은 displayField/valueField 2컬럼 최소 그리드(대상 화면 메타 재사용은 후속).
- **검증결과**: 완료 게이트 전부 green — build(tsc→dist 실재)·test **286**·test:it **265**·depcruise(L2 0·268+115)·dist 실재·web .mjs **142**(+4 lookup: refUrl 우선·refEntity 파생·폴백·null)·demo:check(next build exit0 — defs→LookupModal→GridChrome→DraftGrid→field-types **순환 import 무해**·런타임 lazy 참조). 死메타0: refUrl/refEntity→소스 해석 단위로 못박음. **화면 미확인**(§5.2·web-gate-blindspot — 모달 오픈·팝업 그리드 검색·행선택→값 역류 실동작은 s5 데모 시각).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: **s4(F splitRatio + G 셋업 펼침 컨테인)**: `menus.split_ratio`(ORM nullable·기본 50) ORM/매퍼/직렬화 + web MenuMeta/master-detail 비율 적용 + 셋업 펼친 패널 자기 pane 세로 스크롤 컨테인(min-h-0/overflow). 이어 s5(데모 시각·사용자). 검색 lookup 위젯은 별도 후속.

---

## 2026-06-20 · 그리드 셋업 고도화 s2 — 편집 가능 범위 필드타입 + 검색 notBetween 도달 (ADR 0103 B)

- **무엇을**: 스펙 s2(B 편집 가능 날짜/숫자 범위 + 검색 between/notBetween 도달)를 한 사이클로 구현. 새 케이스는 분기 0 — 레지스트리 def·시드 코드값·연산자 데이터 추가만.
  - **편집 저장형 범위 필드타입**(`lib/grid/range-envelope.ts` 신설·순수 + defs `rangePairDef` factory): 한 컬럼에 시작~끝 **두 값을 JSON envelope `{"from","to"}`** 로 담는다(file/array envelope 선례·CellValue=string 유지). 3종 등록 — `numberRangePair`(숫자 2칸)·`dateRangePair`·`dateTimeRangePair`(ISO 텍스트 2칸). 표시=`from ~ to`(열린 범위)·`paste`=envelope 만 수용·`validate`=range-validation `pairIssue`(from>to 안내) 공유·빈 양쪽=빈 값. `RangePairEdit` 는 컨테이너 onBlur 가 위젯 밖 포커스에서만 커밋(두 칸 이동에 편집 안 끊김). **키 충돌 회피**: 검색 전용 `range`/`dateRange` 는 그대로 두고 편집 저장형은 `*RangePair` 별 key. GRID_COLUMN_EDITOR 시드에 3종 추가.
  - **검색 notBetween 도달**(死메타0): s1 이 추가한 SEARCH_OPER `notBetween` 을 실동작으로 연결. 구간 밖(< 시작 OR > 끝)은 AND 결합인 gte/lte 두 키로 못 풀어, **단일 키 `{name}_nbtw` 에 "시작~끝" 두 값**을 담아 백엔드 `notBetween` 연산자로 보낸다. urlKeysByOp +notBetween case·range/dateRange def 가 op 를 honor(between=2키·notBetween=1키)·`SearchRangePair` 가 단일/2키를 min/max 추상화로 흡수. 백엔드 `grid-to-spec` 에 `numberPair`/`datePair` value mode(“시작~끝”→[lo,hi]·한쪽 비면 버림)·`deriveGridSpec` 가 범위 컬럼에 `_nbtw` 키 추가. NOT BETWEEN SQL 은 operators/query-runner int 가 이미 못박음 — URL→Condition→SQL 전 구간 닫힘.
  - **range-validation 공유**: `rangeIssue`(검색)에서 `pairIssue(min,max,numeric)` 순수 추출 — 검색·편집 범위가 같은 from>to/숫자 규칙 단일 출처(§3.5).
  - **자율 결정**: ① 신규 colType(ENTITY_FIELD_TYPE dateRange 등)은 보류 — 범위는 text envelope 라 gridEditor 만으로 편집 동작(colType=string 그대로·DDL 무변경·YAGNI). ② date/datetime 범위 편집은 인라인 2피커 포커스 취약성을 피해 **ISO 텍스트 2칸**(datetime 필드 선례 동형)으로 — 피커 승격은 데모 시각 후 필요 시.
- **검증결과**: 완료 게이트 전부 green — build(tsc→dist 실재)·test **286**(+1 grid-to-spec notBetween·grid-options _nbtw 단언)·test:it **265**·depcruise(L2 0·268+115)·dist 실재·web .mjs **138**(+4 range-envelope: 직렬화·분해·표시·판정)·demo:check(next build exit0). 死메타0: 범위 envelope 저장/표시/검증·notBetween URL→Condition 단위로 못박음. **화면 미확인**(§5.2·web-gate-blindspot — 범위 셀 2칸 편집·notBetween 검색 단일키 실동작은 s5 데모 시각). pairIssue 는 messages 의존(별칭)이라 .mjs 직접 테스트 불가 — build/타입·검색 플로우로 커버.
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: **s3(E 공통 lookup 팝업)**: web MenuColumn 에 refUrl/refEntity/refValueField/refDisplayField 노출(백엔드 직렬화는 이미 도메인에 존재 — api.ts 타입만 추가 확인)·`LookupModal`(ActionModal+GridChrome) 공통 컴포넌트·`lookup` 편집/검색 위젯·refUrl(I-43) 소생. 이어 s4(F splitRatio+G 컨테인)·s5(데모 시각).

---

## 2026-06-20 · 그리드 셋업 고도화 s1 — 死메타 시드 보강 + 값→라벨 resolver 단일화 + def_val 死메타0 (ADR 0102·0103 A/D/C)

- **무엇을**: 스펙 2026-06-20 의 s1(A 死메타 시드 + D 변환 단일화 + C 초기값)을 한 사이클로 구현. 새 케이스는 분기 0 — 시드 코드값·순수 함수 추가만(§3.2).
  - **A 빌더 드롭다운 死메타 소생**(platform-seed): `GRID_COLUMN_EDITOR` += badge·tag·link·image·file·array(런타임 def 는 이미 존재 — 시드 코드값만 추가해 빌더 선택 가능해지고 런타임 표시/편집이 살아남), `SEARCH_FIELD_EDITOR` += textarea·datetime(text/date 가 가리던 ⚠ 닫음), `SEARCH_OPER` += notBetween(코드값만·urlKeys/위젯 도달은 s2). button 은 cell-action 전용이라 컬럼 에디터 제외 유지.
  - **★D 값→라벨 변환 단일 resolver**(`lib/grid/value-resolver.ts` 신설·순수): `optionLabelOf(value, options)`·`resolveCellText(value, ctx)`(options 라벨→read number 천단위→원값 우선순위 합성). `readonly` def 의 display/displayText 를 `formattedText`→`resolveCellText` 로 교체 — **readonly 코드콤보 컬럼이 raw 코드 대신 라벨로 보인다**(死메타 닫음·"편집 막되 변환은 그대로"). `optionLabel`(defs)→`optionLabelOf` 로 환원(중복 제거 §3.5). draft-grid read cellTitle(넘침 툴팁)에도 options 전달해 readonly 툴팁도 라벨.
  - **C def_val 死메타0**(`lib/grid/initial-values.ts` 신설·순수): `applyDefVal(defVal, emptyValue)` 로 신규 행 기본값 규칙 단일화(boolean='true' 해석). draft-grid `defaultCellValue` 가 경유. 코드콤보 def_val=코드값→표시는 D resolver 가 라벨 매칭(단위 연계). search_init_val 은 I-41 단일 출처 그대로(변경 없음).
- **검증결과**: 완료 게이트 전부 green — build(tsc→dist 실재)·test **285**(백엔드 무변경)·test:it **265**·depcruise(L2 0·268+115)·dist 실재·web .mjs **134**(+10: value-resolver 7·initial-values 3)·demo:check(next build exit0·경고는 기존 Pretendard @import뿐). **死메타 닫힘**: A 시드 6+2+1 코드값·D readonly 라벨 변환·C def_val 적용을 단위로 못박음. **화면 미확인**(§5.2·web-gate-blindspot — 빌더 드롭다운에 실제로 새 위젯이 뜨고 readonly 셀이 라벨로 보이는지는 s5 데모 시각).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: **s2(B 편집 가능 범위)**: 편집 저장형 범위 필드타입(numberRange·dateTimeRange·date 범위 — 검색 전용 range/dateRange 와 키 충돌 회피) envelope `{from,to}` 두 값 저장·표시 `from ~ to`·range-validation 재사용·GRID_COLUMN_EDITOR 시드 + notBetween urlKeys/위젯 도달. 이어 s3(E lookup)·s4(F splitRatio+G 컨테인)·s5(데모 시각).

---

## 2026-06-20 · 그리드 셋업 고도화 A~G 설계 (코드 0 — ADR 0102·0103·0104·0105)

- **무엇을**: 그리드 편집/검색 위젯의 死메타 0 + 값→라벨 변환 단일화 + 날짜 범위 편집 + 초기값 + 공통 lookup 팝업 + master-detail 분리 비율 + 셋업 펼침 버그를 A~G 한 묶음으로 **설계만**(코드 0). 실측(grep/파일 전수) 후 고정:
  - **A 死메타 감사표**(필드타입 레지스트리 `defs.tsx` 23종 × 빌더 시드 `platform-seed.ts` GRID_COLUMN_EDITOR/SEARCH_FIELD_EDITOR 대조·스펙 §2): 편집 가능 13종이나 빌더 드롭다운엔 11종(★`file`·`array` 누락 — colType 파생으로만 런타임 동작)·표시전용 `badge`/`tag`/`link`/`image` 빌더 경로 0·검색 `datetime` 드롭다운 누락·★`readonly` display=formattedText 라 options 무시(code-combo readonly=raw 코드). **메우기=시드 코드값 추가(분기 0·§3.2)**: GRID_COLUMN_EDITOR +file/array/badge/tag/link/image·SEARCH_FIELD_EDITOR +datetime·SEARCH_OPER +notBetween.
  - **★D 값→라벨 변환 단일 resolver**(0102): 현재 `codeComboDisplay`·`optionLabel`(defs.tsx 로컬)+`refDisplay`(display-ref.ts) 분산을 `lib/grid/value-resolver.ts` 한 곳(`__display`→options 라벨→formattedText 합성)으로. 편집/읽기/**readonly**/상세/검색칩 전 상황이 이 함수 경유 — readonly 死메타 닫음.
  - **B 편집 가능 범위**(0103): `range`/`dateRange` 는 검색 전용(edit 없음·실측) → 한 컬럼 JSON envelope `{from,to}` 두 값 저장하는 신규 편집 필드타입(file/array envelope 선례·colType dateRange/dateTimeRange/numberRange+동명 gridEditor def·표시 `from ~ to`·`range-validation.ts rangeIssue` 검증 공유). 검색=기존 between 재사용+notBetween 도달(연산자 16종 이미 존재).
  - **C 초기값**(0103): def_val 은 draft-grid `defaultRowValues` 가 실적용(서버그리드=writeContract.newRow 미제공 실측 확인)·search_init_val I-41 해결 — 대부분 살아있음. 엣지=코드콤보 def_val 코드값→라벨(D 연계)·死메타0 단위.
  - **E 공통 lookup 팝업**(0104): `LookupModal`(ActionModal 0090+GridChrome) 메타 주도 미니 그리드 1개(행선택→값 역류·중앙 모달 §7.5·커스텀 화면 0). 예약 메타 소비=web MenuColumn(현재 refType/refName 만)+백엔드 직렬화에 refUrl(I-43 死메타·"정의만 소비처0" 소생)/refEntity/refValueField/refDisplayField 노출(ADR 0043 참조 메타 재사용·같은 컬럼이 `__display` 표시도 lookup 소스도). 신규 `lookup` 편집/검색 위젯.
  - **F splitRatio**(0105): master-detail.tsx 양 pane 모두 `flex-1`(5:5 고정·실측) → `menus.split_ratio`(ORM nullable·기본 50) additive·master/detail flex 비율.
  - **G 셋업 펼침 컨테인**(0105): 상/하 분리 화면에서 셋업 펼침이 그리드 밀어내는 버그 → 펼친 패널 자기 pane 세로 스크롤(부모 `min-h-0`+패널 `overflow-auto`·동작 변경 0·web-gate-blindspot 라 데모 시각 최종).
- **검증결과**: 코드 0(설계·문서만) — 완료 게이트 비대상. 핵심 사실은 grep/파일 전수 실측으로 고정(추측 0·design-verify-spike): 필드타입 런타임 적용 여부·변환 resolver 현 위치·master-detail flex·refUrl/refEntity ORM 존재 vs web 미노출·def_val 서버그리드 배선.
- **관련 커밋**: (이 설계 커밋 — 스펙·ADR 0102~0105·OVERVIEW/STATUS/PROGRESS)
- **다음 할 일**: `/next` s1(A 시드+D resolver+C 초기값)→s2(B 범위 편집)→s3(E lookup)→s4(F splitRatio+G 컨테인)→s5(데모 시각·사용자). 전 슬라이스 끝까지 몰아쳐 마무리(s1만 하고 멈춤 금지·slice-coarse-grained). 死메타0(감사표 ✅ 전수)이 합격 기준. 계약 전부 additive·미발송 묶음 0052~0101 합류(L2 통보는 사용자 지시 후).

---

## 2026-06-14 · file 필드타입 편집 모달 팝업화 s1 — 셀 인라인 위젯 → 중앙 ActionModal (ADR 0101)

- **무엇을**: ADR 0101/스펙 2026-06-14-file-upload-modal 의 **s1(web)** 을 한 사이클로 구현. `FileUploadCell` 을 셀 안 인라인 위젯(좁은 셀 썸네일+[변경][삭제]·OS 파일창 직열기)에서 **공용 `ActionModal`(ADR 0090) 기반 중앙 모달**로 재작성. UX(편집 화면 모양)만 바꾸고 envelope·즉시 업로드·HTTP·시드·필드타입 키 전부 불변.
  - **편집 진입 = 모달 자동 오픈**: 기존 `picker:true`/`autoFocusOpen` 배선 그대로(그리드 엔진 변경 0). 첫 클릭=선택만, 둘째 클릭/Enter/더블클릭=편집 진입(§7.5 2단계 비협상 불변)에서 모달이 열린다(`useState(!!autoFocusOpen)`). 자동 오픈 대상만 OS 파일창→모달. 모달이 닫히면(바깥·ESC·닫기 X·[닫기]) `onCommit(null)` 로 값 유지한 채 편집 종료 → 언마운트(모달은 마운트 동안 열린 상태).
  - **모달 본문 3상태**(§7.5·§7.6): 값 있음=큰 미리보기(이미지=`fileUrl` `object-contain` 확대·로딩 실패 시 `ImageOff`+`imageError` 폴백·깨진 이미지 금지 / 비이미지=`fileIconFor` 큰 아이콘+파일명+`humanFileSize`)·빈 값=드롭존 안내+[파일 선택](자동 포커스)·업로드 중=`ActionModal status='loading'`(셸이 스피너+"업로드 중…")·실패=본문 3요소(413/415/연결)+[다시 시도]. footer=[삭제](값 있을 때·`destructive-outline`)·[닫기]. 빈/값있음 분기 제거(모달은 미리보기 먼저+교체 명시 클릭이라 덮어쓰기 위험 0·§3.2).
  - **네이티브 드롭존**: 본문 전체가 HTML5 `onDragOver`/`onDragLeave`/`onDrop` 드롭존(드래그 중 테두리 강조 `border-primary bg-primary/5`)·`dataTransfer.files[0]` 을 선택/교체와 같은 `upload()` 한 경로로 흘린다(라이브러리 0·§3.20).
  - **업로드/교체/삭제/커밋/GC 불변**: `POST /api/files`(apiFetch CSRF)→envelope `onChange`→`onCommit(null)`·삭제=`onChange('')`(temp 는 서버 GC·undo 안전)·실패 status→문구 매핑(`uploadError`). 死코드 정리: 셀 인라인 조립·`cellBtn`/`changeBtn`/`removeBtn`·`opened.current`·`cancel` 이벤트 리스너 제거. `messages.grid.upload` 키 추가(`modalTitle`·`replace`·`dropHint`·`close`)·미사용 `change` 키 제거(기존 키 불변).
- **검증결과**: 게이트 전부 green — build·test **285**(백엔드 무변경)·test:it **265**(불변)·depcruise(L2 0·268+115)·dist 실재·web .mjs **124**(file-envelope 순수 모듈 변경 0·파리티)·demo:check(next build exit0·경고는 기존 Pretendard @import뿐)·死코드 grep 잔재 0. **코드 게이트 통과 + 화면 미확인**(§5.2·web-gate-blindspot — 모달 미리보기·드롭존·교체·삭제 실동작은 빌드가 못 잡음).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: **s2 — 데모 시각 검증(사용자)**: fresh seed 불요(web-only). `sample_doc`(file 컬럼) 셀에서 ① 첫 클릭=선택만·둘째 클릭/Enter=모달 자동 오픈(첫 클릭 강제 오픈 안 됨) ② 큰 미리보기(이미지 프리뷰·비이미지 아이콘+이름+크기) ③ [파일 선택]/[교체]/드래그앤드롭→즉시 업로드·dirty ④ [삭제]→빈 값·행 저장 시 참조 끊김 ⑤ [닫기]/ESC/바깥=값 유지 ⑥ 실패 3요소(413/415/연결)+재시도·업로드 중 비활성 ⑦ 표시 셀(read 썸네일/다운로드)·image 필드타입 불변. 계약: UX 동작 변경이나 L2 비파괴(edit.render=L1 소유·자동 반영 조치 0)·미발송 파일 업로드 묶음(0055~0057)+진행 묶음 합류(L2 통보는 사용자 지시 후).

---

## 2026-06-14 · 메뉴 관리 목록 시각 정렬 — 표준 GridChrome 으로 통일 (ADR 0100)

- **무엇을**: ADR 0099 list view 의 룩이 표준 데이터 화면(공통코드 등 `MasterDetail`→`GridChrome`)과 달랐던 문제(사용자 시각 검증 피드백)를 표준 `GridChrome` 재배선으로 해소. 트리 동작은 0099 그대로 유지, **룩만** 통일.
  - **GridChrome 에 `treeConfig` 통과**(additive 공개 표면·③): 그대로 `DraftGrid` 로 넘긴다. 트리 모드는 페이지 슬라이스를 안 하므로(계층 보존) 푸터는 총건수·단일 페이지(1/1)만 보이고, 쪽나눔 없는 死선택칸을 막으려 페이지 크기 선택칸을 숨긴다(`DataGridPagination.hidePageSize` 내부 옵션·`treeMode` 일 때 set). 정렬 헤더·검색폼·총건수·우상 버튼은 표준 그대로.
  - **메뉴 목록 = `MenuListGrid`**(클라 GridChrome 합성·`MasterDetail` 자식 그리드 패턴): `ChromeQuery` 로컬 상태 + 받아 둔 행 처리. 검색=표준 `SearchFilters`(이름 `like`·상태 select), 필터링은 계층 보존 위해 `treeSearchKeep`(매치+조상)로, 정렬은 평면 행 정렬→`buildTree` 가 형제 순서에만 반영(계층 불변), 페이지 슬라이스 없음(전체 펼침). `LIST_COLUMNS` 를 `columns.GridColumn` 완전 형상으로 코드 정의(id=key·gridRank=표시순서·메타 아님이라 순위 영속 0).
  - **페이지 제목 제거**: list view 의 H1(`builder.title`)+설명(`subtitle`) 삭제(표준 화면 동형·위치는 탭바/브레드크럼). `builder.title` 은 페이지 `metadata` 가 계속 사용.
  - **버튼을 그리드 우상 바로**: [메뉴 추가]를 코드 정의 버튼(`action='menu-add'`·`registerButtonHandler`+모듈 listener 위임·cell-action 동형)으로 `GridChrome` `buttons`(top-right)에 얹고, 메타 [캐시 초기화](top-right)와 같은 바에서 뜬다. 페이지 헤더 GridActionBar 제거.
  - **죽은 코드 정리**: `ListSearchForm`/`ListError`/`toMenuRow`(봉투) 제거 + 미사용 메시지(`builder.subtitle`·`search.statusAll`/`namePlaceholder`/`reset`/`apply`) 제거. `Grid`/`makeRow`/`Plus`/`Input`/`Select*`/`GridActionBar`/`visibleButtons` import 제거.
- **검증결과**: 게이트 전부 green — build·test **285**(백엔드 무변경)·test:it **265**·depcruise(L2 0·268+115)·dist 실재·web .mjs **58**(트리 순수 로직 불변)·demo:check(next build exit0·경고는 기존 Pretendard @import뿐). **코드 게이트 통과 + 화면 미확인**(§5.2 — 소비 앱 없어 브라우저 확인 불가).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: **사용자 시각 검증**: fresh seed 후 메뉴 관리 화면이 공통코드 화면과 룩 일치하는지 — ① 한 카드(검색폼·표·페이저)·둥근 모서리·그림자 ② 헤더 정렬 화살표(형제 정렬)·검색폼(이름/상태) 카드 안 ③ 페이저 푸터(총 N건·페이지 크기칸 없음) ④ 우상 [메뉴 추가][캐시 초기화] ⑤ 트리 토글·들여쓰기·drill-down·삭제 동작 보존. 룩 미세 차이(예: 작업 컬럼 정렬 화살표·blank 헤더)는 시각 검증 후 조정.

---

## 2026-06-14 · 메뉴 관리 화면 재설계 s2+s3 — 트리 grid 목록 + drill-down 전체화면 편집 (ADR 0099)

- **무엇을**: ADR 0099 B(메뉴 빌더 UX 재설계)를 한 사이클로 구현. `menu-builder.tsx` 의 좌우 동시표시(좌 트리 + 우 MenuEditor)를 폐기하고 **`view: 'list' | 'edit'` state 토글**로 ANYWARE WCS식 2단계 UX 로 바꿨다(코드만·메타 부트스트랩 도구라 불가피·§8.1 한계). 기존 메타 편집 기능은 회귀 0, UX만 바꿨다.
  - **s2 목록 = 전체폭 트리 grid**: s1 의 L1 Grid 트리 모드를 그대로 소비 — `Grid source="draft" displayMode="read" treeConfig={{parentIdField:'parentId', idField:'id', treeColumnKey:'label'}}`. `fetchMenuTree`→`flatten`→`toMenuRow`(메뉴 1건→드래프트 봉투·`makeRow(values, menu.id)` 로 serverId=메뉴 id·parentId·상태는 사용/숨김 표시값). 컬럼(`LIST_COLUMNS` 모듈 상수): 메뉴(label·트리 컬럼)·메뉴명칭(name)·아이콘(icon-combo 미리보기)·Routing(path)·컴포넌트(template)·정렬순서(rank·우정렬)·상태(visible→사용/숨김 badge)·작업([컬럼 셋업][삭제] cell-action 버튼 컬럼 2개). **작업 버튼 = cell-action 재사용**(역할 화면 패턴): 모듈 로드 시 `registerCellAction('menu-edit'/'menu-delete')` 1회(첫 렌더부터 활성·role-actions 동형)·셀 값=메뉴 id(`ctx.rowId`=serverId)·실제 동작은 마운트한 인스턴스가 `rowActionListener`+ref 로 위임(최신 클로저). **경량 클라 검색폼**(`ListSearchForm`): 메뉴이름(contains·label/name)·상태(전체/사용/숨김 Select)+[리셋][조회]·적용값만 `treeSearchKeep`(매치+조상 보존)로 트리 행을 좁힘(인메모리·grid 의 buildTree 가 계층 재구성). 우상단 [메뉴 추가]+[캐시 초기화](기존 screenButtons GridActionBar). 4상태(로딩/에러+재시도/빈/검색결과없음 — 빈≠에러 구분 §7.6).
  - **s3 drill-down 전체화면**: 행 [컬럼 셋업]/[메뉴 추가]→`view='edit'`. 기존 `MenuEditor` 6탭(메뉴/컬럼셋업/조회셋업/그리드셋업/버튼셋업/상세)을 **그대로 재사용**(새 폼 0)·콘텐츠 영역 전체화면(좌상단 X·Escape 닫기·미저장 드래프트 가드 `useUnsavedGuard` 재사용). X→`view='list'` 복귀. **URL 불변·라우터 네비 0·레이아웃 모드 변경 0**(셸/탭바 유지·MasterDetail activeRow 선례 동형). 행 [삭제]=`useConfirmDialog` 확인 후 기존 `handleDelete`(deleteMenu→reload→router.refresh→목록 복귀). 저장/생성/삭제 결과물·동기화·캐시초기화 전부 동일.
  - **死메타0**: 트리 펼침·들여쓰기·검색의 핵심 순수 로직은 s1 의 `lib/grid/tree.ts`(buildTree/visibleTreeRows/treeSearchKeep) 단위 테스트(web .mjs 124)가 못박았고, 메뉴 빌더는 그 위 thin DOM 글루(view 토글·cell-action 위임·검색폼 적용). 화면 실동작(트리 토글·mode 전환·drill-down)은 .mjs/tsc/next build 가 못 잡으므로(web-gate-blindspot) **s4 사용자 시각 검증**으로 명시. React DOM 테스트 하니스 부재라 신규 의존성 도입 안 함(§3.20).
- **검증결과**: 게이트 전부 green — build·test **285**(불변·백엔드 무변경)·test:it **265**(불변)·depcruise(L2 0·268+115)·dist 실재·demo:check(next build exit0·경고는 기존 I-52 Pretendard @import뿐)·web .mjs **124**(불변·트리 순수 로직 s1 에서 이미 고정). 죽은 코드 정리: 구 `TreeList`/`TreeRow`/`EmptyPanel` 컴포넌트와 미사용 메시지(`newMenu`·`treeTitle`·`treeEmpty`·`treeLoading`·`emptyPanel`) 제거. **코드 게이트 통과 + 화면 미확인**(§5.2 — 이 repo 엔 소비 앱 없어 브라우저 확인 불가).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: **s4 — 데모 시각 검증(사용자)**: fresh seed 후 메뉴 관리 화면에서 ① 트리 grid 펼침/접힘·들여쓰기 ② 검색폼(이름·상태) 필터·리셋 ③ 행 [컬럼 셋업]→전체화면 편집→저장→X 복귀 ④ [메뉴 추가]→빈 상세 ⑤ 행 [삭제] 확인 ⑥ 캐시 초기화. (메뉴 행 create-only(I-46) — 구조 바뀌면 fresh seed 필요.) 계약 변경 0(treeConfig·MenuBuilder props 시그니처 불변)·미발송 묶음 0052~0099 합류(L2 통보는 사용자 지시 후).

---

## 2026-06-14 · 메뉴 관리 화면 재설계 s1 — L1 Grid 범용 트리 모드(들여쓰기·expand/collapse) (ADR 0099)

- **무엇을**: ADR 0099/스펙 2026-06-14-menu-builder-tree-grid-drilldown 의 **s1 — L1 Grid 트리 모드(범용·핵심 신규)** 구현. `parentId` 계층을 가진 어떤 데이터든 코드 0으로 트리 렌더하는 재사용 L1 자산을 데이터 그리드에 additive 로 더했다(메뉴 외 카테고리·조직도 등 재사용 가능).
  - **순수 모듈 `lib/grid/tree.ts`**(부수효과 0·React 의존 0): `buildTree(rows, getId, getParentId)` — 평면 rows 를 부모→자식 DFS 로 펼쳐 각 행에 `depth`·`hasChildren` 부여(원본 순서=정렬순서 보존·부모 부재=루트·순환은 방문 집합 차단+미도달 행 루트로 덧붙여 행 유실 0). `visibleTreeRows(ordered, expandedIds, getId)` — 접힌 노드의 모든 자손 제거. `treeSearchKeep(rows, getId, getParentId, matchFn)` — 매치 노드+그 조상 id 보존(트리 검색 시 들여쓰기 맥락 유지). 식별자는 필드명 결합 없이 accessor 로 꺼낸다(그리드=봉투 serverId/values·테스트=평범한 객체).
  - **그리드 `treeConfig` prop**(공개 표면 additive·`lib/grid/types.ts`): `{ parentIdField; idField?; treeColumnKey?; defaultExpanded? }`. 미전달=기존 평면 렌더 100% 보존(비파괴). `Grid source="draft"` 가 `DraftGridProps` 를 그대로 펼쳐 자동 전달(grid.tsx 무변경).
  - **DraftGrid 렌더 통합**(read displayMode 전용): `visibleRows` 를 트리 모드면 `visibleTreeRows(buildTree(...))` 결과로 대체(선택·복사 좌표도 이 표시 순서를 따른다·평면 동작 보존). `treeColumnKey` 셀(미지정=첫 컬럼)에 `depth*16px` 들여쓰기 + 자식 있는 행에만 expand/collapse 토글(리프=토글 자리만)·토글 클릭은 셀 선택/편집과 분리(mousedown·click stopPropagation). 토글=`expandedIds` 클라 state. lucide ChevronDown/ChevronRight·메시지 단일 출처(expandRow/collapseRow).
  - **편집(draft) 트리는 YAGNI 보류**(read displayMode 전용·셀 범위선택×접힌 행 복잡도) — ADR 0099 명시 한계.
- **검증결과**: 게이트 전부 green — build·test **285**(불변·백엔드 무변경)·test:it **265**(불변)·depcruise(L2 0·268+115)·dist 실재·demo:check(next build exit0·경고는 기존 I-52 Pretendard @import뿐)·web .mjs **124**(+8 tree: buildTree depth/고아/순환·visibleTreeRows 접힘 자손 숨김 3종·treeSearchKeep 매치+조상/빈). 死메타0: 토글·들여쓰기·검색의 **핵심 로직(보이는 행 수 변화·depth·매치+조상)**을 순수 함수 단위로 못박음 — DOM 글루(button onClick→toggleExpand)는 thin 하고 시각 검증(s4)이 덮는다(web-gate-blindspot — 렌더 런타임은 next build 컴파일+사용자 시각으로만 진짜 검증·React DOM 테스트 하니스 부재라 신규 의존성 도입 안 함 §3.20).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: **s2 — 메뉴 목록 트리 grid**: `menu-builder.tsx` list view 를 트리 grid 로 전환(`Grid source="draft" displayMode="read" treeConfig={{parentIdField:'parentId', treeColumnKey:'label'}}`·`fetchMenuTree`→`flatten`→평면 행 주입·serverId=menu id)·컬럼(메뉴[tree]·메뉴명칭·아이콘·Routing·컴포넌트·정렬순서·숨김 배지·작업[컬럼셋업][삭제] cell-action)·경량 클라 검색폼(`treeSearchKeep`)·우상 [메뉴추가][캐시초기화]·좌우 동시표시 폐기+`mode: 'list'|'edit'` state 도입. 이어 s3(drill-down 전체화면=기존 MenuEditor 재사용·X/Escape)·s4(데모 시각). 계약 additive(treeConfig prop)·미발송 묶음 0052~0099 합류.

---

## 2026-06-14 · 사용자 관리 영역 메타화 구현 s1~s4 — 도메인 관리 신설+상위 메뉴+라벨 term 분리 (ADR 0098)

- **무엇을**: ADR 0098/스펙 2026-06-14-user-management-area 를 슬라이스대로 구현. 도메인·계정·역할 3화면을 상위 메뉴 "사용자 관리" 하위로 묶고 도메인 관리를 내장 grid 메타로 신설(커스텀 0), 컬럼 라벨 전역 덮어쓰기 버그(I-59) 수정.
  - **s1(platform)**: `ManageDomains`/`DomainRegistry` 에 `update`(이름 중복 자기 제외·없는 도메인 404·`.update()` 로 우발 insert 0)·`remove`(정책 없는 순수 삭제 primitive·멱등)·`grid`(검색·정렬·페이징·선택기와 같은 `listAll` 소스) 추가 + `GET /super/domains/grid`(@RequireSuper). 평문 it 3종(update dup/self/404·delete primitive·grid).
  - **s2(auth)**: `SaveDomainGridUseCase`/Service — 표준 bulk 엔벨로프를 created=생성·updated=수정·deleted=**빈 도메인만 삭제**로 팬아웃. 빈-도메인 판정은 계정/역할(auth 소유)을 세므로 auth 가 강제(`countUsersByDomain`·`countRolesByDomain` cross-domain 신규·계정/역할 남으면 400). `POST /super/domains/save`(@RequireSuper)+application `principal.isSuper` 단언(escalation 0·이중·0097 단일출처 재사용). 死메타0 it 5종(created→listAll/grid 반영·빈 200·계정 400·역할 400·비-super 403).
  - **s3(term 분리)**: 데모 시드의 계정 이름·도메인명·역할명이 관례 키 `label.name` 공유로 충돌하던 것을 명시 term 키로 분리(`label.accountName`·`label.domainName`·`label.roleName`). `description` 은 전 화면 동일값('설명')이라 미변경(의미 다른 공유 컬럼은 `name` 뿐·grep 확인). 백엔드 응답 키(`name`) 불변. 엔진 분리 동작 못박는 it 2종(분리=해결·미지정=충돌 재현).
  - **s4(메뉴+시드)**: `seedScreen` 이 menu id 를 반환하게(`void`→`Promise<string>`·additive) → 데모가 상위 그룹 `user-management`(menuType=MENU·icon users) 시드 후 그 id 를 `parentId` 로 도메인/계정/역할에 주입("설정" 그룹 패턴). 도메인 관리 화면 시드(`template='grid'`·★`'master-detail'` 금지·resource_url=/super/domains/grid·grid_save_url=/super/domains/save·authority `@super`·컬럼 name[label.domainName]/description·버튼 내장 add/delete/save). 기존 path(/accounts·/roles) 불변·parentId 만 변경.
- **검증결과**: 게이트 전부 green — build·test **285**·test:it **265**(256→265·+9: platform domain 3·super-domains save 4·term 분리 2)·depcruise(★platform→auth 역의존 0·267+115)·dist 실재·demo:check(next build exit0·경고는 기존 I-52 Pretendard @import뿐). **★fresh seed 실측(DB 직접 점검)**: dropdb/createdb+GRANT+Redis prefix flush 후 demo:seed → 도메인 menu `template='grid'`(★master-detail 아님·I-58 재발 0)·parent_id=user-management(menuType=MENU)·resource_url/grid_save_url/authority @super 정합·accounts/roles 도 같은 parentId·path 불변·terminologies `label.accountName='이름'`/`label.domainName='도메인'`/`label.roleName='역할'` 분리(`label.name` 충돌 키 부재)·모든 SCREEN template ∈ {grid}∪{dashboard·workspace 실파일}. **화면 시각 검증은 사용자 몫(§5.2·fresh seed 필요)** — super 로그인→사이드바 "사용자 관리" 접히는 그룹+3자식·도메인 추가/수정/저장→선택기 반영·빈 도메인 삭제 OK/딸린 도메인 삭제 400 안내·라벨 화면별 정상·도메인 관리는 super 만 가시.
- **관련 커밋**: (이 작업 4 커밋 — s1 platform·s2 auth·s3 term·s4 메뉴/시드+문서)
- **다음 할 일**: **사용자 관리 영역 메타화 완료(I-59 해결)**. 남은 것은 데모 화면 시각 검증(사용자)뿐. 계약(§8.3)은 전부 additive(HTTP 2종·platform port += update/delete·auth use-case·seedScreen 반환값·term 키)·미발송 인증 묶음 **0052~0098** 합류(L2 통보는 사용자 지시 후). 다음 로드맵(roadmap-order): 폼/입력 엔진(I-43 합류) 또는 B2B 멀티테넌트 실해석 심화.

---

## 2026-06-14 · 계정 관리·도메인 배정 메타화 구현 s1~s3 — 커스텀 화면 코드 0 (ADR 0097)

- **무엇을**: ADR 0097/스펙 2026-06-14-meta-native-account-admin 을 §11 슬라이스대로 구현. 계정 관리를 커스텀 화면(account-admin)에서 **내장 master-detail 템플릿 + DB 메타**로 되돌리고, "표시는 메타·저장은 전용"의 긴장을 **표준 bulk 엔벨로프를 받아 전용 use-case 로 팬아웃하는 백엔드 엔드포인트**로 풀었다(프론트 커스텀 0).
  - **s1(백엔드)**: `SaveAccountGridUseCase`/Service 신설 — `POST /admin/accounts/save`(updated 행의 isAdmin/active 를 캐리 level/status 와 diff 해 setAccountLevel·updateAccount 로 팬아웃)·`POST /admin/accounts/:id/domain`(checked 1건→moveAccountToDomain). op 별 권한 서버 최종 강제(level/domain=principal.isSuper·status=accounts:update·Authorization.hasPermission 단일 출처 재사용·escalation 0). 단수 GET `.../domain`→`GET /admin/accounts/:id/domains`(도메인 옵션+checked) 교체. `AccountGridRow` 에 isAdmin/active 파생 표시값 추가(내장 grid 가 RSC 주입 없이 토글 컬럼 렌더). `GRID_COLUMN_EDITOR` 에 `radio`(rank 55) 시드. 死메타0 it 신설(active/isAdmin 반영·escalation 403·active⊥locked·checked≠1 400·도메인 이동·super 옵션). 게이팅/엔드포인트 표 19→21.
  - **s2(web)**: `radio` 필드타입(exclusiveSelection: true) + 그리드 단일선택 데이터 주도 처리(`applyExclusiveToggle` 순수 함수 + draft-grid 클릭·키보드 두 경로 `applyToggle` 통일·순수 .mjs 4건). `ServerGridControls.writeContractOverride` 폐기. 커스텀 3종(account-admin.tsx·account-admin-screen.tsx·account-domain-grid.tsx) 폐기·screen-map 재생성(account-admin 템플릿 등록 0).
  - **s3(데모 시드)**: accounts 메뉴 master-detail 메타 교체(좌 loginId·name·isAdmin·active / 우 detail checked(radio)·name·description / grid_save_url·search_url·save_url 전용 엔드포인트). s4 권한 시드(domain-operator·opadmin·doc-editor·viewer)는 보존.
- **검증결과**: 게이트 전부 green — build·test **285**·test:it **256**(save-account-grid 10 신규)·depcruise(L2 0·264+115)·dist 실재·demo:check(next build exit0·경고는 기존 I-52 Pretendard @import뿐)·web .mjs **116**(exclusive 4 신규). 死메타0 grep: 커스텀 3종·`writeContractOverride`·`account-admin` 템플릿 잔재 **0**. **fresh seed 실측**: 시드 clean 완료·DB 메타 정합 확인(accounts=master-detail·grid_save_url=/admin/accounts/save·detail search/save=/admin/accounts/:id/domains·domain·checked=radio·`radio` 코드값 rank 55). **radio exclusive 그리드 토글·저장 반영의 화면 시각 검증은 사용자 몫(§5.2·.mjs 미포착·fresh seed 필요 I-46)** — super 로그인→좌측 isAdmin/active 토글→저장→반영, 우측 도메인 radio→저장→소속 이동, 비-super 의 권한 외 저장 차단.
- **관련 커밋**: (이 작업 3 커밋 — s1 백엔드·s2 web·s3 시드 + 이 문서)
- **다음 할 일**: **권한/계정 관리 메타화는 완료.** 남은 것은 데모 화면 시각 검증(사용자)뿐. 다음 로드맵(roadmap-order): 파일업로드 완료 → **B2B 멀티테넌트 실해석 심화** 또는 **폼/입력 엔진(I-43 합류)**. ⚠️ PROGRESS 옛 항목의 "권한 일반화 s3→s4→s5" 지시는 이미 끝났다(s1~s4 완료·s5 불필요) — 다음 /next 는 그걸 따라가지 말고 로드맵에서 새로 고른다.

---

## 2026-06-14 · 권한 시스템 일반화 s4 — 데모 시드/리셋(admin 깡통 0 + 위임 경계 시나리오)

- **무엇을**: 데모 시드(`apps/demo/service/scripts/seed-demo.ts`)를 s1(권한 우회 super 전용화) 의미에 맞춰 정합 — **grant 없는 admin 은 깡통**(우회 제거 死메타)이므로 모든 admin 계정이 실제 grant 역할을 받게 한다.
  - **모든 admin 깡통 0**: 도메인 운영자 `acme-admin`·`globex-admin` 에 자기 도메인 운영 역할 `domain-operator`(계정·역할 두 화면 CRUD) 부여(`tenant.run` 안에서 역할/권한 생성·배정 — 둘 다 도메인 스코프). 기존 `admin`·`dadmin` 은 전 권한 `admin` 역할 유지.
  - **★잠재 깡통 결함 동반 수정**: `provisionForEntity('sample_report'/'sample_doc')` 가 `seedAuthAdmin` **뒤**에 있어, fresh seed 시 전 권한 `admin` 역할(`grantAllPermissionsToRole`)이 그 데이터 키들을 못 묶었다(admin/dadmin 이 데이터 화면에서 깡통). 두 호출을 `seedAuthAdmin` **앞**으로 이동 → 한 번의 fresh seed 로 admin 역할이 운영(accounts·roles)+데이터(sample_report·sample_doc) 키를 전부 흡수.
  - **위임 경계 시각 시나리오**: 부분권한 운영자 `opadmin`(isAdmin·역할 `screen-operator`=계정·역할 두 화면 CRUD 만) 추가 — 우회 없이 보유 grant 로만 동작. opadmin 로그인 시 역할 권한 모달엔 계정·역할 두 화면만 부여 가능(나머지 숨김·비활성), 역할 배정 모달엔 보유분 안 역할만 grantable. + 위임 표적 역할 `doc-editor`(sample_doc CRUD·미배정) — super/전권한 admin 엔 grantable, opadmin 엔 비-grantable(역할 목록 `grantable` 표시 표본).
  - 멱등 헬퍼 `grantBaseCrud(accounts, roleId, base)`(crudPermissionKeys 4키를 grantPermissionToRole 로 lazy 생성·부여) 추가. `crudPermissionKeys` import.
- **검증결과**: 게이트 전부 green — build·test **285**·test:it **246**·depcruise(L2 0·261+124)·dist 실재·demo:check(seed 스크립트 typecheck 포함·next build exit0·경고는 기존 I-52 Pretendard @import뿐). 백엔드 코드 변경 0(데모 시드만)이라 it 수치 불변. 死메타0: opadmin 부분권한·doc-editor 표적 역할이 s1/s3 에서 이미 it 로 고정한 위임 규칙(escalation 0·grantable 매트릭스)과 같은 보유분 규칙을 따르므로 표시·강제 정합. **데모 화면 시각 검증은 사용자 몫(§5.2·fresh seed 필요 I-46)** — admin/dadmin 전 화면·opadmin 두 화면만 grantable·super 전체·viewer 빈 권한.
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: 권한 일반화 시리즈(s1~s5) 구현 완료 — 남은 것은 데모 fresh seed 후 시각 검증(사용자)뿐. 다음 로드맵: 폼/입력 엔진(I-43 합류) 또는 인증+멀티테넌트 묶음(0052~0095) L2 통보(사용자 지시 후).

---

## 2026-06-14 · 권한 시스템 일반화 s3 — 위임 경계 표시(grantable 역할 + grantableScreens/Actions 격자) (ADR 0094)

- **무엇을**:
  - **서버**: `listRoles` 가 역할마다 `grantable`(요청 부여자 기준 위임 가능 — 그 역할 권한 전부가 부여자 보유분 안이면 true·super 전부 true)을 동반(`RoleListItem extends Role`). 계산은 `assignRole` 과 동일 규칙(`permissionsBeyondGrants`)·N+1 회피 위해 store 신규 `permissionKeysByRole(roleIds)`(역할-권한 링크 batch in → 권한 키 batch in 두 쿼리). 백엔드 경계 코드 변경 0(0092 우회 제거가 이미 admin 에게 물림 — 표시만 추가).
  - **L1 web(순수)**: `lib/auth/can.ts` 에 `grantableActions(base, ctx)`(비-super 는 보유 `{base}:{action}` 동작만·super 전체)·`grantableScreens(screens, ctx)`(부여 가능 동작 0 화면 숨김·super 전체) 추가 — `hasPermission` 의 클라 미러. `permission-provider.tsx` 에 `usePermissionPrincipal()` 훅(base 결합 없이 화면 무관 권한 셋 노출). `tenant-admin-client` 에 `RoleListView extends RoleView { grantable }`·`listRoles` 반환 타입 갱신.
  - **데모 모달 소비**: ① 역할 권한 모달(화면 격자) — 비-super 는 부여 가능 화면만 표시(`grantableScreens`)·칸은 `grantableActions` 밖이면 비활성(read 칸 포함). ② 역할→계정 배정 모달 — 비-super 는 `grantable` 역할만 표시(이미 가진 역할은 회수[de-escalation] 위해 부여 불가여도 표시). super 는 둘 다 전체. 모든 표시는 서버(`grantPermissionToRole`/`assignRole`)가 최종 재강제.
  - `menu-entity.ts` `cudCellState` 주석 정정(위임 칸 비활성은 모달이 grantableActions 로 얹음 — "절대 안 잠금" 문구 폐기).
- **검증결과**: 게이트 전부 green — build·test **285**·test:it **246**(delegation-boundary 표시 매트릭스 2 신규: super 전부 grantable·비-super 는 보유분 안 역할만 true·초과 역할 false)·depcruise(L2 0·261+124)·dist 실재·web .mjs **112**(grantable 4 신규)·demo:check(next build exit0·경고는 기존 I-52 Pretendard @import뿐). 死메타0: grantable 표시가 서버 경계와 같은 규칙(보유분 한정)이라 표시·강제 정합. **데모 화면 시각 검증은 사용자 몫(§5.2·미수행)** — admin 로그인 시 보유 화면·부여 가능 역할만, super 는 전체.
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: 권한 일반화 s4 — 데모 시드/리셋: 모든 admin 계정(dadmin·acme-admin·globex-admin 등)에 자기 도메인 운영 역할(필요 화면 CRUD) 부여(★admin 깡통 0·우회 제거 死메타 주의)·위임 시나리오용 부분권한 역할·viewer 일반·fresh seed·시각 검증(사용자).

---

## 2026-06-14 · 계정 관리 좌/우 grid 체크 패턴 — 커스텀 편집 폼 폐기·관리자 토글 + 도메인 배정 grid (ADR 0096)

- **무엇을**:
  - 직전(우측 편집 라디오 폼) 접근을 되돌리고 **좌/우 grid + 체크박스 패턴**으로 재설계. `account-edit-panel.tsx`(라디오 폼) 폐기.
  - 좌측: 메타 서버 그리드 유지(검색·정렬·페이징·버튼). 컬럼=아이디·이름(읽기 `readonly`)·**관리자(boolean 체크·편집)**·상태(`readonly`). 권한레벨·소속 도메인 컬럼 제거. `isAdmin` 표시값은 RSC 가 `level≠normal` 로 파생 주입(백엔드 동작 0). [저장]=전용 use-case `setAccountLevel('admin'/'normal')` 직통(서버 그리드에 `writeContractOverride` 주입). 권한레벨 super 독점은 '관리자' 컬럼 `validate` 검증가드로(비-super 변경·super 행 변경 = 셀 에러+저장 차단·서버 최종 강제).
  - 우측(`account-domain-grid.tsx`): draft 그리드(도메인 배정) — 전체 도메인 행(체크·도메인명·설명 `readonly`), 현재 소속만 체크, 단일선택 `validate`(한 행만). [저장]=`moveAccountToDomain` 직통(super 독점·이전 도메인 역할 끊김)·성공 후 좌측 재조회. 비-super 는 현재 소속만 읽기.
  - L1(additive): `ServerGridControls` 에 `writeContractOverride` prop — 서버 그리드의 [저장]을 전용 use-case 로 라우팅(미지정=기존 saveEntities 경로·불변). `readonly` 필드타입(L1 기존) 재사용.
  - per-row 동작(super 행 비활성·라디오)은 L1 그리드 계약을 안 늘리려 **클라 검증가드로 근사**(행 단위 lock/단일선택 컬럼 추가 기각). 비번·역할·잠금·계정 추가 버튼 유지.
- **검증결과**: 게이트 전부 green — build·test **285**·test:it **244**·depcruise(L2 0·261+123)·dist 실재·demo:check(next build·경고는 기존 Pretendard @import뿐). 死메타0 grep: `account-edit-panel`/`AccountEditPanel` 잔재 0. **데모 시각 검증은 사용자 몫(§5.2·미수행)** — super 계정으로 관리자 토글→저장→반영, 도메인 체크→저장→소속 이동, super 행·비-super 변경 저장 차단(셀 에러) 확인.
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: 권한 일반화 s3 — 위임 경계 표시(`grantableScreens`/`grantableActions`·역할 목록 `grantable`·모달/배정 목록 비-super 한정·데모 시나리오 it).

---

## 2026-06-14 · 계정 관리 우측 편집 패널 — 도메인 배정 모달(0091) 흡수·레벨/도메인/활성 통합 (ADR 0096)

- **무엇을**:
  - 계정 관리 화면(`/accounts`)을 메타 master-detail(grid+left-right detail)에서 **커스텀 화면(account-admin)** 으로 재설계 — 좌측 서버 그리드(아이디·이름·권한레벨·상태·소속 도메인 컬럼 제거) + 우측 편집 패널.
  - 우측 편집 패널(`account-edit-panel.tsx`): 권한레벨(라디오·super 독점·비-super 읽기)·소속 도메인(라디오·super 독점·도메인 목록 super 만 로드)·활성(토글·`accounts:update`)·[저장](바뀐 항목만 `setAccountLevel`/`moveAccountToDomain`/`updateAccount`·3상태·낙관 후 `router.refresh`). 게이팅은 `useCan()`(0093) 재사용·서버 최종 강제.
  - 흩어진 동작 흡수: 도메인 배정 모달(`DomainAssignModal`)·`account-domain` 버튼/핸들러 폐기 → 우측 라디오. 활성/비활성 버튼/핸들러 폐기 → 우측 토글. **레벨 변경 死 소생**(setAccountLevel 의 화면 경로 부활 — grid 분리 후 빠져 있던 것). 비번·역할·잠금 버튼 유지.
  - L1: `GridScreen` 의 서버 그리드 props 조립을 `buildServerGridProps(meta, searchParams)` 로 공유 추출·export(additive·동작 불변) — 데모 커스텀 화면 RSC 가 좌측 그리드를 같은 함수로 만든다.
  - 백엔드 동작 변경 0 — `AccountGridRow` 가 이미 `domainId`·`level` 포함. seed 메타(accounts) 형상만 변경(template·컬럼·버튼·detail).
- **검증결과**: 게이트 전부 green — build·test **285**·test:it **244**·depcruise(L2 0·261+125)·dist 실재·demo:check(next build·경고는 기존 I-52 Pretendard @import뿐). 死메타0 grep: 도메인 모달·account-domain/activate/deactivate 핸들러·AccountRef.domainId 잔재 0. **데모 화면 시각 검증은 사용자 몫(§5.2·미수행)** — super/accounts 권한 계정으로 행 선택→우측 변경→저장→좌측 반영.
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: 권한 일반화 s3 — 위임 경계 표시(`grantableScreens`/`grantableActions`·역할 목록 `grantable`·모달/배정 목록 비-super 한정·데모 시나리오 it).

---

## 2026-06-14 · 권한 시스템 일반화 s2 — can() L1 표면(순수 코어 + Provider/Scope/useCan) (ADR 0093)

- **무엇을**:
  - 순수 코어 `lib/auth/can.ts`(.mjs 테스트): `canFor(ctx, token)` — `'super'`/`'admin'` 플래그 질의를 super 우회보다 앞에 둬 `can('super')` 가 admin 이면 false 로 정확 식별, super 는 그 뒤 전 권한 우회, CRUD 토큰은 `{base}:{action}` 자동 결합(base 없으면 false=死메타 방지), `':' 포함은 결합 없는 리터럴 키 질의, 그 외 false. `toPermissionPrincipal(me)` — /auth/me 응답에서 플래그·권한 키 셋을 뽑는 단일 출처(null=빈 권한·우회 없음).
  - React 배선 `lib/auth/permission-provider.tsx`('use client'): `PermissionProvider`(셸 루트·me 주입·미배선/null=게이팅 닫힘)·`ScreenPermissionScope`(화면 엔진이 그 화면 base 를 중첩 제공)·`useCan()`(두 컨텍스트 합쳐 canFor 호출). opt-in — 화면이 useCan 을 import 할 때만 효과.
  - web API: `getMyAuth()`(principal+roles+permissions 전체·신규 백엔드 엔드포인트 0) 추가, `getMe()` 는 그 principal 만 떼는 래퍼로 정리(단일 출처).
  - 데모 배선: 셸 루트 `(dashboard)/layout.tsx` 가 `getMyAuth` 로 받아 `PermissionProvider` 로 감쌈, 화면 엔진 `[[...slug]]/page.tsx` 가 `menuPermissionBase` 로 `ScreenPermissionScope` 주입(내장 템플릿·커스텀 화면 둘 다). 실제 화면 게이팅 소비는 s3+.
- **검증결과**: 게이트 전부 green — build·test **285**·test:it **244**·depcruise(L2 0·261+115)·dist 실재·web .mjs **118**(can 10 신규)·demo:check exit 0. 데모 화면 시각 검증은 사용자 몫(§5.2·미수행).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: s3 — 위임 경계 표시(`grantableScreens`/`grantableActions` + 역할 목록 `grantable` 필드 + 모달/배정 목록 비-super 한정 + 데모 시나리오 시드 + it).

---

## 2026-06-14 · 권한 시스템 일반화 s5 — 운영 화면 권한 게이팅(@RequireAdmin 폐기·@RequirePermission 엔드포인트별 키) (ADR 0095)

- **무엇을**:
  - `@RequirePermission(base, action)` 데코레이터 신설(`account-flags.decorator.ts` 동거·`REQUIRE_PERMISSION_KEY`). `AuthorizationGuard.assertRoutePermission` 이 그 메타를 읽어 `crudPermissionKey(base, action)` + `hasPermission(grants, key, principal)` 로 판정 — 신규 가드·신규 판정 경로 0(기존 재사용). always-enforce(마킹 라우트는 키 보유자만)·super 는 `hasPermission` 내장 단락으로 우회.
  - `AdminController` 19개 엔드포인트 메서드별 키 매핑(accounts/roles base × read/CUD)·`MenuAuthorityController` 클래스 레벨 `roles:update`. `@RequireAdmin`·`REQUIRE_ADMIN_KEY`·`assertAccountFlag` 의 admin 분기 폐기(`@RequireSuper`·super 분기 불변). `index.ts` 공개 export 에서 `RequireAdmin` 제거(`RequireSuper` 만 잔존). `is_admin` 은 `@admin` 토큰·`can('admin')` 식별로만 남는다.
  - 데모 시드: 두 운영 화면(accounts·roles) `authority: ['@admin'] → null`(가시성/접근 분리·접근은 엔드포인트 키가 결정). 운영 base(accounts·roles) 4키를 `seedAuthAdmin` 전에 `provisionForBase` 로 선시드 → 전 권한 'admin' 역할이 그 키까지 묶어 admin/dadmin 깡통 0.
  - it 갱신: admin-accounts(★19개 엔드포인트 일반계정 403·운영키 grant→200/revoke→403·super 우회 200)·super-accounts/menu-permission/crud-permission(운영자에 운영 키 역할 부여로 진입 복원). 정적 reflection 스펙(`admin-controller-gating.spec`)으로 19개 라우트 데코 누락 0 강제(미래 키 없는 운영 메서드 추가 시 깨짐).
- **검증결과**: 게이트 전부 green — build·test **285**·test:it **244**·depcruise(L2 0)·dist 실재·web .mjs 98·demo:check exit 0. 데모 화면 시각 검증은 사용자 몫(§5.2·미수행).
- **관련 커밋**: (이 작업 커밋)
- **다음 할 일**: s2 — can() L1 표면(`canFor` 코어 + `PermissionProvider` + `ScreenPermissionScope` + `useCan`).

---

## 2026-06-14 · 권한 시스템 일반화 s1 — 우회 super 전용화 + 4키 lazy 보장 + escalation 0 (ADR 0092·0094)

- **무엇을**:
  - `grants.ts` — 권한 우회를 **super 전용**으로 좁힘(`bypassesPermission=isSuper`·`isAdminOrSuper` 분리). admin 은 우회 없는 "플래그 달린 일반 사용자"가 됨(`@super`/`@admin` 토큰·`@RequireAdmin` 진입·`can('admin')` 식별은 유지). `hasPermission`·`hasRole`·`permissionsBeyondGrants` 모두 super 만 단락(0064/0060 개정). 데이터 격리 불변.
  - 권한 부여 경로 **lazy `ensurePermission`** — `ManageAuthAccounts.grantPermissionToRole` 이 링크 전 권한 행을 멱등 생성(사전 시드 없는 시스템 화면 `{menu.name}:{action}` 도 첫 부여 시 생성). **진행 중이던 terms read 버그 흡수**. 키→이름 환원 순수 헬퍼 `permissionNameForKey`(crud-permission).
  - `CrudPermissionProvisioner` 에 **`provisionForBase`** 추가(범용 권한 선언·명시 opt-in·자동 시드 아님). `provisionForEntity` 는 위임.
  - it 갱신(admin 우회 제거의 동작-변경 churn): grants.spec·flag-authority·menu-permission·delegation-boundary·admin-accounts 를 새 의미로 고정. **★escalation 0**: admin 이 보유분 초과 권한/역할을 부여 시도→403(역할 권한 토글·assignRole 양 경로)·super 면제 200. provisionForBase·lazy ensure 死메타0 it.
- **검증결과**: build green · test **283** · test:it **242** · depcruise 0(114모듈) · dist 실재. 전 게이트 통과.
- **계약**: admin 권한 의미 동작 변경(미발송 인증 묶음 0052~0094 합류·라이브 L2 파괴 0)·`provisionForBase`/`permissionNameForKey`/grant lazy ensure 는 순수 추가·더 허용적. web 표면 무변경(s2).
- **다음 할 일**: s2 — can() L1 표면(`canFor` 코어 + `PermissionProvider` + `ScreenPermissionScope` + `useCan` 훅 + .mjs).

## 2026-06-13 · 공용 팝업 컴포넌트 통일 — 셀 액션 팝업 vben UI/UX (ADR 0090)

- **계기**: 역할/계정 관리 팝업이 제각각이라는 사용자 피드백("셀 아래 앵커 흰 박스·옛 디자인"). **진단(코드·추측 0)**: 셀 앵커 팝업 잔재는 없음 — 담당 계정·역할 부여·권한 설정 셋 다 이미 중앙 Dialog(vben dialog 동형·애니 있음). vben 실측도 셀 앵커 없음·중앙 Modal+체크리스트가 표준 → 중앙 Dialog 유지가 vben 정합. **진짜 불일치**: ①공용 모달 셸 없음(모달 6종이 Dialog 조각 인라인 조립·중복) ②공용 Checkbox 있는데 모달은 네이티브 `<input checkbox>`(각짐·옛 디자인의 정체) ③같은 부여/회수인데 담당 계정=체크리스트·역할 부여=칩+Select 로 UX 갈림.
- **무엇을**: L1 공용 컴포넌트 2종 신설 — `ActionModal`(`components/ui/action-modal.tsx`·헤더 타이틀+보조문구+우측슬롯·본문 3상태[status]·푸터·size 5단계·vben modal 구조 단일출처)·`AssignmentList`(`components/ui/assignment-list.tsx`·공용 Checkbox 기반 다중 부여/회수 체크리스트). 데모 모달 6종 전면 통일: 담당 계정·역할 부여(칩+Select 폐기→체크리스트·사용자 확정)·권한 설정(size=wide·격자 Checkbox)·역할 생성·계정 추가·비밀번호(폼). 동작·데이터 회귀 0(순수 UI 통일).
- **검증**: 게이트 green — build·test 280·test:it 233·depcruise(258+113·0위반)·dist·web .mjs 98·demo:check(next build exit 0·Compiled successfully). 死메타0 grep: 모달 3종 ActionModal·배정 2종 AssignmentList·직접 Dialog 조립/네이티브 체크박스/칩+Select 잔재 0. 계약: L1 공용 컴포넌트 2종 additive(exports `./*` 자동 노출·§8.3).
- **다음**: 데모 시각 검증(사용자 몫·§5.2 — 담당 계정·역할 부여·권한 설정 팝업이 같은 vben 스타일로 열림·애니·토큰 체크박스·회귀 0 확인). 메모리 보류였던 계정·역할 팝업 UI 항목 해소.

---

## 2026-06-13 · platform 캐시 키 네임스페이스 prefix — 공유 Redis 서비스 격리 (ADR 0089)

- **계기**: platform 메타 캐시 키 `platform:{domainId}:...` 에 서비스 식별자가 없어 두 소비 서비스가 같은 로컬 Redis·같은 domainId(기본 1)로 뜨면 `platform:1:menus:tree` 가 충돌(DB 갈려도 캐시 겹침·실증: 데모 web 이 타 서비스 메뉴를 읽음)·무효화/부팅정리 `KEYS platform:*` 와일드카드가 남의 키까지 지움.
- **무엇을**: 캐시 키 네임스페이스 prefix `REDIS_KEY_PREFIX` 도입. `shared/cache/cache-key-namespace.ts` 단일출처(`CacheKeyNamespace.scoped()`=모든 키·패턴 앞에 prefix 붙이는 유일 지점·`cacheKeyNamespaceFromEnv()`=컴포지션 루트 1회 읽기, REDIS_URL 주입과 같은 패턴). platform 캐시 어댑터 3종(menu[트리+화면]·terminology·common-code)의 set/get 키·`invalidate()` KEYS·`onModuleInit()` 부팅정리 패턴을 전부 `ns.scoped()` 경유 → 자기 네임스페이스 키만 건드림. 미설정=빈 prefix=기존 형식 그대로(비파괴). 데모 `.env`·`.env.example`·backend `.env.example` 에 키 등록, 데모는 `REDIS_KEY_PREFIX=metaframe-demo:` 로 격리.
- **범위 밖(기록)**: auth grants 캐시(`auth:{domainId}:grants:{userId}`)도 같은 부류이나 브리프 범위(platform 메타) 밖 — STATUS I-56 에 후속 관찰로 기록(§3.9). 세션 키는 랜덤 sid 라 무관.
- **검증**: 死메타0 it `cache-key-namespace.int-spec`(실 Redis) — 같은 domainId·다른 prefix 두 캐시 상호 비덮어쓰기(실 Redis 에 갈린 두 키 공존)+무효화 격리(남의 키 보존)+미설정 레거시 키 형식. 게이트 green: build·test 280·test:it 233·depcruise·dist·demo:check(next build).
- **다음**: 데모 시각 검증(사용자 몫·§5.2 — 데모 재기동 후 `redis-cli KEYS 'metaframe-demo:platform:*'` 확인·메뉴 미혼입 확인). 필요 시 I-56(grants 캐시 네임스페이스) 후속.

---

## 2026-06-13 · vben 인터랙션 파리티 — 탭 드래그(SortableJS)·탭 등장·메뉴 펼침·아이콘 hover (ADR 0080)

- **계기**: 데모 확인 중 "탭을 끌면 vben 은 형제 탭이 실시간으로 비켜나는 라이브 프리뷰가 보이는데 metaframe 은 놓을 때만 이동" + "vben 과 UI/UX 차이가 많다"(사용자). vben vs metaframe 인터랙션을 영역별(탭바·사이드바·버튼·오버레이·페이지전환) **병렬 감사** → "vben 라이브/동적 vs metaframe 정적/누락" 차이 확정. 에이전트 오주장은 직접 검증으로 걸러냄(예: "페이지 전환 부재"=틀림, `app-shell.tsx:443` 에 fade-slide 실재). 셸·탭바·메뉴 차이 4종(A~D)을 vben 범위로 메움. F(back-top·전역 로딩·라우트 래퍼)=L2 책임 가능성으로 제외(사용자 합의).
- **무엇을(A 탭 드래그)**: `tab-bar.tsx` — HTML5 native drag(놓을 때만 이동) → **SortableJS** 라이브 프리뷰. vben 옵션 동형(`animation:300·delay:400·delayOnTouchOnly:true`)·고정탭 `filter`·`onMove` 로 고정/비고정 경계 차단·`onEnd` 에서 DOM revert 후 store `sortTabs(oldIndex,newIndex)` 호출(React 가 순서 단일출처·removeChild 충돌 회피)·드래그 라이브러리는 동적 import(초기 번들 밖). 의존성 `sortablejs ^1.15.7`(+`@types`) 추가(§3.20 정당화=native 로는 라이브 프리뷰 원리상 불가·vben 동일 라이브러리·런타임 deps0).
- **무엇을(B 탭 등장)**: 새 탭이 `animate-in fade-in slide-in-from-left-2 duration-300` 로 좌측서 슬라이드인(vben slide-left enter 동형·tw-animate-css·의존성0). 안정 key 라 새 탭만 1회 재생. **닫힘/이웃시프트 exit 애니는 보류**(React 언마운트 즉시·framer-motion 필요·YAGNI).
- **무엇을(C 서브메뉴 펼침)**: `sidebar-nav.tsx` — `{open && …}` 즉시 토글 → `grid-template-rows 0fr↔1fr` 트랜지션(`duration-200 ease-in-out`)으로 높이 부드럽게(vben collapse 0.2s 동형·CSS만·의존성0). 자식 항상 렌더+닫힘 시 overflow-hidden 클리핑+`aria-hidden`.
- **무엇을(D 아이콘 hover scale)**: 메뉴 항목(NavLink·NavGroup) 행을 `group` 으로 두고 아이콘에 `transition-transform group-hover:scale-[1.2]`(vben menu 동형·의존성0).
- **검증결과**: build ✓ · test **280** ✓ · test:it **230** ✓ · depcruise ✓(256+112mod·위반0·L2참조0) · dist ✓ · **demo:check(next build) ✓**(sortablejs 동적 import 별도 청크·새 코드 컴파일·6 라우트·경고는 기존 I-52 Pretendard @import뿐) · web .mjs **98** ✓. **회귀0(기능)**: 게이트 수치 유지·tabs-model 순수함수 불변·드래그 인터페이스(`sortTabs`) 그대로.
- **계약(§8.3)**: `@metaframe/web` 탭바·사이드바 동작 보강(additive·props/인터페이스 불변). **새 의존성 sortablejs 가 모든 L2 로 전파** — L2 통보 묶음(0076~0080) 합류.
- **데모 시각 스모크(사용자·fresh seed)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① **탭을 끌면 끄는 동안 형제 탭이 애니로 비켜나고(라이브 프리뷰) 고스트가 따라오는지**(vben처럼)·고정탭은 안 끌리고 경계 안 넘는지 ② 새 화면 열 때 탭이 좌측서 슬라이드인 ③ 사이드바 그룹 펼침/접힘이 높이 애니로 부드러운지 ④ 메뉴 hover 시 아이콘 살짝 커지는지 ⑤ 탭 닫기/이동/컨텍스트메뉴 회귀0.

---

## 2026-06-13 · vben UI/UX 이식 — 애니 부드러움 복원(전역 reduced-motion 킬러 제거) (ADR 0079 §5)

- **증상**: vben 원본은 메뉴 클릭·버튼 hover·전환이 부드러운데 metaframe 은 "딱딱 끊김"(즉시 색변경·전환 없음). 품질정렬에서 `transition-colors` 를 붙였는데도 체감 0.
- **근본 원인(코드 근거)**: `packages/web/src/styles/tokens.css` 에 s6(f105fdc)가 넣은 **전역** `@media (prefers-reduced-motion: reduce) { *,::before,::after { transition-duration: 0.01ms !important } }`. OS "동작 줄이기"가 켜진 개발기에서 이 `!important` 가 메뉴/버튼의 `transition-colors`(150ms)·s6 모든 애니를 전부 0.01ms 로 눌러 무력화. `transition-colors` 를 붙여도 체감 0 인 것이 이것 말곤 설명 안 됨(전 web 패키지 유일 전역 transition 오버라이드·CSS 파일 1개). **vben 실측 대조**: vben 엔 전역 reduced-motion CSS 가 **없고**, 테마 토글 View Transition(원형 reveal) 한 곳만 JS(`matchMedia`)로 게이트(`theme-button.vue:46`). metaframe 은 그 View Transition 자체가 없어 게이트할 대상도 없음 → s6 가 vben 범위를 넘어 과구현. **死메타**(클래스만 달고 미동작·ADR 0079 §24 위반).
- **2순위(duration) 점검 결과 = 불필요**: vben 메뉴 항목 핵심 전환은 `background/color 0.15s ease`(=Tailwind `transition-colors` 기본 150ms·`menu.vue:400`). metaframe 메뉴/버튼도 동일 `transition-colors`(150ms). duration·easing 이미 vben 동일 — 전역 킬러만 제거하면 vben 과 동일하게 부드러워짐.
- **무엇을**: `tokens.css` 의 전역 `@media (prefers-reduced-motion: reduce)` 블록(13줄) 제거 = vben 범위로 환원. 정상 트랜지션 보존·접근성은 vben 수준(전역 CSS reduced-motion 없음). metaframe 엔 게이트할 큰 모션(View Transition)이 없어 추가 JS 게이트 불필요. 향후 테마 전환 같은 큰 모션 도입 시 vben 처럼 그 한 곳만 게이트(전역 재도입 금지·ADR 0079 §5).
- **검증결과**: build ✓ · test **280** ✓ · test:it **230** ✓(플레이크0) · depcruise ✓(256+112mod·위반0·L2참조0) · dist ✓ · **demo:check(next build) ✓**(6/6·경고는 기존 I-52 Pretendard @import 뿐) · web .mjs **98** ✓. **회귀0**: CSS 한 블록 제거(TS·로직·계약 표면 불변)·게이트 수치 전부 유지. **순수 시각 동작 복원**.
- **계약(§8.3)**: `@metaframe/web` 시각 동작 보정 — 컴포넌트 API·토큰 값 불변. OS reduced-motion 사용자에게 정상 애니가 보이는 동작 변화뿐(L2 코드 비파괴). L2 통보 묶음(0076~0079)에 합류(0079 §5 보정).
- **데모 시각 스모크(사용자)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① 메뉴 클릭·hover·버튼 hover·페이지 전환이 vben 처럼 부드러운지 ② **OS "동작 줄이기" 켠 상태에서도** 메뉴/버튼 전환이 살아있는지(macOS 시스템설정 > 손쉬운 사용 > 디스플레이 > 동작 줄이기 on/off 로 끄고도 켜고도 부드러움 확인) ③ 다크 전환·드로어·드롭다운 등 기존 애니 회귀0.

## 2026-06-13 · vben UI/UX 이식 묶음4 s9 — 셸 위젯 보강(전체화면·테마 빠른토글·알림 벨) (스펙 §1.7·§3 s9)

- **무엇을**: vben 셸 헤더 위젯 중 metaframe 에 없던 것 3종을 도메인 중립으로 이식(死메타0=실동작·의존성 추가 0). **① 전체화면 토글**(`full-screen-toggle.tsx`): Fullscreen API 로 문서 루트 전체화면 진입/해제·`fullscreenchange` 구독해 아이콘(확대↔축소) 동기화·미지원/거부 무시. 데이터 0 자체동작. **② 테마 빠른 토글**(`theme-toggle.tsx`): 드로어 없이 라이트↔다크 원클릭(`useTheme().setTheme({mode})` 실구동)·실제 적용 결과(`.dark` 클래스 MutationObserver)로 아이콘(해/달) 판정해 auto 모드에서도 안 어긋남. **③ 알림 벨**(`notification-bell.tsx`): Popover 알림 목록·안읽음 점 배지·항목 클릭=읽음·[모두 읽음]·[모두 지우기](로컬 상태)·빈 목록 명시(§7.5)·알림 데이터는 props(소비 앱 공급·L1 비침투). **배선**(`header-actions.tsx`): ⌘K 뒤에 테마토글·전체화면·알림벨(notifications 주입 시만) 추가·`notifications?: NotificationItem[]` prop(additive). **데모 공급**(`(dashboard)/layout.tsx`): 도메인 중립 표본 알림 3건(환영·역할 부여·리포트)→벨 실동작(死메타0). messages.widget 단일출처(전체화면·테마전환·알림·모두읽음·모두지우기·빈).
- **보류(근거 보고)**: **언어 전환·타임존** = YAGNI 제외(요구 명시·국제화 미도입). **잠금화면**(Alt+L) = 인증 세션 잠금 연동이 복잡하고 실수요 불명·별도 인증 작업과 묶을 사안이라 보류. **back-top** = metaframe 은 그리드가 자기 영역 안에서만 스크롤(외부 스크롤 0·s5 정비)이라 "본문 맨 위로" 수요가 거의 없어 YAGNI 보류(긴 비그리드 콘텐츠 수요 생기면 도입). **타임존/언어는 셸 토글이 아니라 설정 영역**으로 미룬다.
- **검증결과**: build ✓ · test **280** ✓ · test:it **230** ✓ · depcruise ✓(256+112mod·위반0·L2참조0) · dist ✓ · **demo:check(next build) ✓**(6/6 페이지·위젯 컴파일·notifications prop 직렬화·RSC 경계·경고는 기존 I-52뿐) · web .mjs **98** ✓(위젯=순수 UI). **死메타0**: 전체화면 실토글·테마토글 엔진 실구동·알림 벨 데모 알림으로 읽음/지우기 실동작. **도메인 중립**: L1 위젯에 vben 콘텐츠 0·알림 데이터는 데모 layout 공급. **회귀0(기능)**: 게이트 수치 유지.
- **계약(§8.3)**: `@metaframe/web` 순수 추가(additive) — `FullScreenToggle`·`ThemeToggle`·`NotificationBell`·`NotificationItem` 신규 export·`HeaderActions` `notifications?` prop 추가(비파괴·미주입 시 벨 숨김). messages.widget 추가. L2 통보 묶음(0076~0079) 합류. 의존성 추가 0.
- **묶음4(품질정렬·s8·s9) 완료**. vben UI/UX 전면 이식 s1~s9 전부 구현 완료. **다음(별도 세션·로드맵)**: 데모 시각 검증(사용자·fresh seed) 후 다음 로드맵 항목.
- **데모 시각 스모크(사용자·fresh seed·I-46)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① 헤더 우측에 테마토글(해/달)·전체화면·알림벨 추가됨 ② 테마토글 클릭=다크/라이트 즉시 전환(드로어 안 열고) ③ 전체화면 클릭=브라우저 전체화면(다시 클릭/ESC 해제·아이콘 동기화) ④ 알림벨=안읽음 점 배지·클릭 시 알림 3건 팝오버·항목 클릭=점 사라짐·[모두 읽음]·[모두 지우기]=빈 상태 안내 ⑤ 기존 ⌘K·테마드로어·계정메뉴 회귀 0.

## 2026-06-13 · vben UI/UX 이식 묶음4 s8b — Workbench(작업공간 대시보드·도메인 중립) (ADR 0078·스펙 §1.6·§3 s8)

- **무엇을**: s8a(Analysis)에 이어 vben Workbench(작업공간) 대시보드를 `@metaframe/web`(컴포넌트)+`apps/demo`(데이터) 분리로 이식. **모양·레이아웃·치수는 이식 원본 동형·데이터는 도메인 중립**(§8.1). **① 워크벤치 컴포넌트 5종**(`components/dashboard/workbench/`): `WorkbenchHeader`(아바타 size-20 원+인사+우측 통계 묶음·card p-4 py-6 lg:flex-row)·`WorkbenchProject`(프로젝트 셀 그리드 1→2→3열·상/우 테두리 격자+hover 떠오름·아이콘 size-8)·`WorkbenchQuickNav`(아이콘 바로가기 3열·href 링크·hover 강조)·`WorkbenchTodo`('use client'·체크박스 완료 토글[로컬 상태]·완료=취소선)·`WorkbenchTrends`(아이콘 아바타 활동 피드·divide-y). 전부 props 로만 데이터 받음(L1 비침투). **② 데모 /workspace 실배선**(`screens/workspace.tsx`·'use client'): 워크벤치 5종 + 도넛 차트(s8a `donutChartOption` 재사용)를 작업공간 레이아웃(헤더 위 / lg 3:2 분할 — 좌 Project+Trends / 우 QuickNav+Todo+ChartCard)으로 조립·**도메인 중립 데이터**(Welcome back·Project Alpha~Zeta·Quick Nav[기존 화면 링크]·To-Do·Activity 피드·Search/Direct/Email/Referral). **③ 메뉴 시드**: `WORKSPACE_MENU`(template='workspace'·label '워크스페이스'·icon layout-panel-left·rank 1)+seedScreen.
- **검증결과**: build ✓ · test **280** ✓ · test:it **230** ✓ · depcruise ✓(112mod·위반0·L2참조0) · dist ✓ · **demo:check(next build) ✓**(6/6 페이지·workspace 컴파일·catch-all 240kB·경고는 기존 I-52뿐) · web .mjs **98** ✓(워크벤치=순수 UI). **死메타0**: 5 워크벤치 컴포넌트 전부 /workspace 에 실렌더·Todo 체크박스 실토글·도넛 차트 실렌더+다크 연동. **도메인 중립**: L1 워크벤치 컴포넌트에 vben 콘텐츠(중국어·待办/项目/团队·프로젝트 인용·활동 피드) 0 — 데이터는 전부 데모 screens/workspace.tsx 의 범용 영문. **회귀0(기능)**: 게이트 수치 유지.
- **계약(§8.3)**: `@metaframe/web` 순수 추가(additive) — `components/dashboard/workbench/*` 5종 신규 export. 기존 표면 불변. L2 통보 묶음(0076~0079) 합류. **ADR 0078 구현 완료**(s8a+s8b).
- **s8(대시보드+ECharts) 완료**: Analysis(/dashboard·5 series)+Workbench(/workspace). echarts 6.1.0=web dependency. **다음(이어서)**: s9 셸 위젯 보강. 본 묶음4 = 품질정렬·s8·s9.
- **데모 시각 스모크(사용자·fresh seed·I-46)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① /workspace 진입(사이드바 '워크스페이스') ② 상단 헤더(아바타+인사+통계 3) ③ 좌 Projects 6셀 그리드(hover 떠오름)+Activity 피드 / 우 Quick Nav 6 바로가기(클릭 시 해당 화면)+To-Do(체크박스 토글=취소선)+도넛 차트 ④ 다크 전환 시 차트/카드 다크·체크 토글 동작 ⑤ /dashboard(Analysis)와 함께 회귀 0.

## 2026-06-13 · vben UI/UX 이식 묶음4 s8a — 대시보드 + ECharts(Analysis·5 series·도메인 중립) (ADR 0078·스펙 §1.6·§3 s8)

- **무엇을**: ECharts v6 기반 분석 대시보드를 `@metaframe/web`(컴포넌트/래퍼)+`apps/demo`(데이터) 분리로 이식. **모양·차트 타입·색·애니는 이식 원본 동일·데이터는 도메인 중립**(§8.1). **① echarts 6.1.0 도입**(이식 원본과 동일 버전·§3.20 정당화 ADR 0078) — **`@metaframe/web` 의 dependency 로 판정**(peer 아님): echarts 는 순수 JS 라이브러리로 React/싱글톤 제약이 없어 버전 분기가 무의미하고, L1 이 차트 모양을 책임지므로(vben 동형 보장) dep 가 단순. react·next 만 peer 유지. **② 트리셰이킹 등록**(`components/charts/echarts-core.ts`): `echarts/core` 에 Bar·Line·Pie·Radar + Grid/Legend/Tooltip/Title/Dataset/Transform + Label/UniversalTransition + CanvasRenderer 만 끼움(전체 번들 회피·이식 원본 조합). **③ 클라 전용 래퍼**(`components/charts/echarts.tsx`·'use client'): `EchartsUI`(div+ref·height/width)·마운트 init + ResizeObserver resize + 옵션/다크 변경 시 setOption(notMerge). **★RSC 경계**(I-48·비협상): 차트는 canvas/DOM 의존이라 클라 전용·`next/headers` 값 import 0. **★다크 연동**: `documentElement.classList('dark')` 를 MutationObserver 로 구독(테마 엔진 비의존·L1 독립)→다크 시 darkMode+축/범례 텍스트 색 전환. **④ 옵션 빌더**(`lib/charts/options.ts`·순수): 5 series(area/bar/radar/donut/rose) ECharts 옵션을 데이터 인자로 생성 — 색 팔레트(`#5ab1ef·#b6a2de·#67e0e3·#2ec7c9`)·radius(donut `['40%','65%']`·rose `roseType:'radius'`)·애니(scale·exponentialInOut·난수 delay)를 이식 원본 실측값으로 고정(canvas 라 색은 토큰 아닌 이름붙은 상수). **⑤ 대시보드 컴포넌트**(`components/dashboard/`): `CountTo`(rAF ease-out 카운트업·천단위/소수/접두사)·`AnalysisOverview`(4 통계카드 grid 1→2→4)·`AnalysisChartCard`(제목+차트 슬롯)·`AnalysisChartsTabs`(자체 탭 상태·밑줄 인디케이터·의존성 0). **⑥ 데모 /dashboard 실배선**: `screens/dashboard.tsx`('use client'·도메인 중립 데이터 Users/Visits/Downloads/Activity·Search/Direct/Email/Referral·Category A~D·Web/Mobile/… — 차트 옵션은 진입 애니 함수 때문에 module-scope·화면 전체 클라)→Overview+ChartsTabs(area/bar)+3차트 그리드(radar/donut/rose)로 **5 series 전부 실렌더**. 기존 home 안내 화면 폐기(대시보드가 홈 대체·`screens/home.tsx` 삭제·`messages.home`·HOME_MENU template `home→dashboard`·label `홈→대시보드`·icon `layout-dashboard`).
- **검증결과**: build ✓ · test **280** ✓ · test:it **230** ✓(첫 회 green) · depcruise ✓(256+105mod·위반0·L2참조0) · dist ✓ · **demo:check(next build) ✓**(6/6 페이지·echarts 컴파일·RSC 경계·catch-all 번들 238kB=echarts 포함·경고는 기존 I-52 pretendard @import뿐) · web .mjs **98** ✓(차트=순수 UI·로직 테스트 무관). **死메타0**: 5 series 전부 데모 /dashboard 에 실렌더·다크 연동(MutationObserver)·CountTo 실애니. **도메인 중립**: L1(echarts-core·echarts·options·dashboard 컴포넌트)에 vben 콘텐츠(중국어·用户량·특정 숫자) 0 — 데이터는 전부 데모 screens/dashboard.tsx 의 범용 영문 라벨·중립 숫자. **회귀0(기능)**: 게이트 수치 유지.
- **계약(§8.3)**: `@metaframe/web` 순수 추가(additive) — `components/charts/*`·`components/dashboard/*`·`lib/charts/options` 신규 export. **echarts 6.1.0 = web dependency 추가**(react/next 는 peer 유지). 기존 표면 불변. L2 통보 묶음(0076~0079) 합류.
- **이식 원본 정독 실측**: EchartsUI `:style="{height,width}"`(기본 300px/100%)·useEcharts resize `animation{duration:300,easing:'quadraticIn'}`·`echarts.use([...15모듈])`·Analysis grid `grid-cols-1 md:grid-cols-2 lg:grid-cols-4`·area `smooth:true areaStyle:{}`·donut `radius:['40%','65%'] borderRadius:10`·rose `roseType:'radius' radius:'80%'`·CountTo duration 1500·팔레트 `#5ab1ef·#b6a2de·#67e0e3·#2ec7c9·#019680`.
- **다음(이어서)**: s8b Workbench(통계헤더·프로젝트카드·퀵내비·todo·트렌드·donut)·별도 화면 배선 → s9 셸 위젯. 본 묶음4 = 품질정렬·s8·s9.
- **데모 시각 스모크(사용자·fresh seed·I-46)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① 첫 화면(/dashboard)=4 통계카드 숫자가 1500ms 차오름(CountTo)+아이콘 ② 차트 탭(Traffic Trends=면적/Monthly Visits=막대) 전환 ③ 3차트 그리드=레이더/도넛/로즈 실렌더(팔레트 색) ④ 테마 드로어에서 다크 전환 시 차트 축/범례 텍스트가 밝게(다크 연동)·프리셋 바꿔도 차트 팔레트는 고정(이식 원본 동형) ⑤ 그리드/계정/설정 등 기존 화면 회귀 0.

## 2026-06-13 · vben UI/UX 이식 묶음4 품질정렬 — 페이지 전환 애니·항목 hover 트랜지션·radius 정합 (스펙 §1.4·§3.1·ADR 0079)

- **무엇을**: 사용자 피드백("애니메이션 등 전반 퀄리티가 vben 원본보다 떨어진다")에 대응해, s6(오버레이 애니)이 놓친 vben 디테일을 1:1 정독 실측 후 메움(순수 시각·동작 불변·**의존성 추가 0**). vben 전 영역 실측(`vue-vben-admin`)과 metaframe 현황 전수 대조로 격차를 좁혔다 — 잘 맞던 것(버튼 active:scale·모달/시트/드롭다운 enter/exit·포커스링·탭바·세그먼트)은 그대로, 빠진 4가지만 정렬. **① 페이지 전환 애니**(`app-shell.tsx` ShellContent): vben content.vue 기본 전환 `fade-slide`(opacity 0→1 + translateX(-30px)→0·0.3s) 동형 — 본문 래퍼에 `key={pathname}` + `animate-in fade-in-0 slide-in-from-left-8 duration-300`(slide-in-from-left-8=2rem≈vben 30px·tw-animate-css 재사용=단일출처). 라우트/탭 이동마다 본문이 페이드+왼쪽에서 미끄러져 들어온다(직전엔 전환 애니 0). transform 음수(-X) 시작이라 가로 스크롤바 안 생기고 그리드 가로 스크롤 보존(0067)·refreshKey 재마운트와 독립. **② 항목 hover 트랜지션**(`dropdown-menu.tsx`·`select.tsx`·`command.tsx` 항목): vben dropdown/select/command item 은 `transition-colors`로 hover/선택 색이 부드럽게 바뀌는데 metaframe 은 즉시 색변경이었다 → 세 항목에 `transition-colors` 추가(sidebar-nav 메뉴 항목은 이미 보유 확인). **③ radius 정적 토큰 정합**(`tokens.css`): 정적 `--radius 0.625rem` 이 테마 엔진 기본값(`DEFAULT_THEME_PREFERENCES.radius=0.5`·RADIUS_OPTIONS 에도 0.625 부재)과 어긋나 있었다(엔진 장착 시 항상 0.5 주입이라 실화면 영향 0인 死값) → `0.5rem`(vben `--radius 0.5rem` 동형)으로 정합. **보류(死메타/범위/vben근거)**: 메뉴 그룹 collapse 애니(Radix Collapsible height 애니 필요·범위)·vben loader-jump 커스텀 스피너(현 Loader2 animate-spin 동작·실 로딩 오버레이 수요는 s8에서 재검토)·enter-x/enter-y stagger 유틸(vben 도 리스트 기본 미적용·s8 대시보드 카드 진입에서 실수요 시 도입)·focus ring 미세차(vben ring-1 inset/ring-3 vs metaframe ring-2 offset-2·둘 다 또렷·동작 무관 광범위 변경이라 보류).
- **검증결과**: build ✓ · test **280** ✓ · test:it **230** ✓(첫 회 green·플레이크 없음) · depcruise ✓(256+99mod·위반0·L2참조0) · dist ✓ · **demo:check(next build) ✓**(5라우트·radius 0.5 컴파일·RSC 경계·경고는 기존 I-52 pretendard @import뿐) · web .mjs **98** ✓(CSS/클래스 변경은 로직 테스트 무관). **死메타0**: 페이지 전환 애니는 본문(실 라우트 전환)에 적용·항목 transition-colors 는 실사용 컴포넌트(드롭다운/셀렉트/커맨드 전부 실화면)·radius 토큰은 전 컴포넌트 소비. prefers-reduced-motion 유지(s6 전역 미디어쿼리가 페이지 전환도 즉시 종료). **회귀0(기능)**: 검색·정렬·편집·탭·네비 동작 불변(순수 시각).
- **계약(§8.3)**: `@metaframe/web` 공개 컴포넌트(AppShell·DropdownMenu·Select·Command) 애니 클래스 정렬 + tokens.css `--radius` 0.625→0.5(값 변경·시각·엔진 기본과 일치라 실화면 영향 0) — 순수 추가/정합(additive·비파괴)·props/HTTP/시드 불변. 의존성 추가 0. L2 통보 묶음(0076~0079+tokens) 합류.
- **vben 정독 실측**: content.vue `<Transition name="fade-slide" appear mode="out-in">`·transition.css fade-slide `transition: all 0.3s`+`translateX(±30px)`·button.ts `hover:bg-primary/90`+transition-colors·dropdown/select/command item `transition-colors`·design-tokens/default.css `--radius 0.5rem`.
- **다음(이어서)**: s8 대시보드+ECharts 차트·s9 셸 위젯. 본 묶음4 = 품질정렬·s8·s9.
- **데모 시각 스모크(사용자·fresh seed·I-46)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① 메뉴/탭 이동마다 본문이 살짝 왼쪽에서 미끄러지며 페이드 인(0.3s·vben 페이지 전환 체감) ② 계정 메뉴·셀렉트·⌘K 팔레트 항목에 마우스 올리면 배경색이 뚝이 아니라 부드럽게 바뀜 ③ 버튼·카드·인풋 모서리가 직전과 거의 같음(radius 0.5 로 정합·엔진 장착 데모는 변화 거의 없음) ④ OS "동작 줄이기" 켜면 페이지 전환·hover 애니 즉시(기능 그대로).

## 2026-06-13 · vben UI/UX 이식 묶음3 s7 — 컴포넌트 보강(switch·segmented·死메타0 실수요만) (스펙 §1.5·§3 s7)

- **무엇을**: vben base 컴포넌트 갭 중 **실수요처가 확인된 2종만** shadcn 표준으로 추가(死메타0·§7.4 — 19종 무차별 금지). **의존성 추가 0**(button+aria 자체구현·Radix 미추가). **① `ui/switch.tsx`**: on/off 토글 스위치(button role=switch·트랙 `h-[1.15rem] w-8`·thumb `size-4` translate·vben Switch.vue 동형). **② `ui/segmented.tsx`**: 한 줄 등분 세그먼트(흰 인디케이터 `translateX` `duration-300` 슬라이딩·vben Segmented.vue 동형·제네릭 `T extends string|number`·등분 grid+절대위치 인디케이터). **실사용 배선(`theme-drawer.tsx`)**: 테마 모드(3·아이콘+라벨)·둥근 정도(5)·콘텐츠 폭(2)=버튼 그리드→Segmented(슬라이딩)·사이드바 hover 펼침=checkbox→Switch. 전부 `useTheme`/`useLayout` 실구동(누르면 즉시 반영=死메타0). 레이아웃 7모드·헤더 4모드는 한 줄 등분 부적합이라 버튼 그리드(toggleClass) 유지.
- **추가/보류 명시(死메타0 근거)**:
  - **추가** = `switch`·`segmented`(theme-drawer 실수요·즉시 구동 확인).
  - **보류** = `sheet`(theme-drawer 가 `DialogContent side='right'` 로 이미 시트 충족·s6 에서 duration 500/300 정렬로 vben 동형 달성·정식 sheet 신설은 동작 변경 위험·실이득 적음)·`tooltip`(아이콘 버튼은 `title` 속성으로 이미 동작·자체 tooltip 은 hover delay/positioning 과함=YAGNI·Radix 도입은 §3.20 보수·s9 셸 위젯에서 재검토)·`tabs`(현재 탭 전환 화면 0·s8 ChartsTabs 가 쓸 때)·`separator`(div `border-t`/`bg-border` 와 동일 픽셀·실이득 미미)·`scroll-area`(native overflow 충분)·`alert-dialog`(ConfirmDialogView 가 확인 모달 이미 충족·window.confirm 0)·`accordion·radio-group·toggle-group·hover-card·context-menu·pagination·number-field·pin-input·resizable·textarea·tree·full-screen·count-to·input-password`(현재 사용처 0→s8/s9 또는 해당 화면 올 때)·popup 컴포저블 `useModal`/`useDrawer`(현 Dialog open-state 패턴 충분·실이득 불명·도입 시 호출부 대규모 변경).
- **검증결과**: build ✓ · test **280** ✓ · test:it **230** ✓ · depcruise ✓(256+99mod·위반0·L2참조0) · dist ✓ · **demo:check(next build) ✓**(switch/segmented 컴파일·theme-drawer 타입) · web .mjs **98** ✓(switch/segmented=순수 UI·로직 테스트 무관). **死메타0**: 두 컴포넌트가 theme-drawer 에서 실제 테마/레이아웃 엔진 구동(설정 칸만 있고 미적용 0)·미사용 컴포넌트 0. **회귀0(기능)**: 모드/radius/폭/hover 선택 동작 불변(시각만 슬라이딩 인디케이터로).
- **계약(§8.3)**: `@metaframe/web` 순수 추가(additive) — `Switch`·`Segmented` 신규 export·theme-drawer 내부 마크업 정렬. props/HTTP/시드 불변. 의존성 추가 0. L2 통보 묶음(0076~0079) 합류.
- **vben 정독 실측**: Switch.vue `h-[1.15rem] w-8 size-4 thumb translate-x-[calc(100%-2px)] data-[state=checked]:bg-primary`·segmented.vue TabsList grid w-full+TabsIndicator `translate-x-(--reka-tabs-indicator-position) transition-[width,transform] duration-300`(metaframe 은 Radix 없이 등분 grid+absolute 인디케이터 translateX 로 동형·의존성 0).
- **묶음3(s6·s7) 완료**. 다음(별도 세션): 묶음4(s8 대시보드+ECharts 차트·s9 셸 위젯).
- **데모 시각 스모크(사용자·fresh seed·I-46)**: 테마 드로어(상단바 팔레트) ① 모드(라이트/다크/시스템)·둥근 정도·콘텐츠 폭=흰 인디케이터가 선택 칸으로 부드럽게 미끄러짐(0.3s)·기능은 기존과 동일 ② 사이드바 hover 펼침=토글 스위치(켜면 thumb 오른쪽+포인트색)·동작 동일 ③ 레이아웃 7모드·헤더 4모드는 버튼 그리드 그대로.

## 2026-06-13 · vben UI/UX 이식 묶음3 s6 — 마이크로 인터랙션(오버레이 애니 vben 정렬·prefers-reduced-motion) (ADR 0079)

- **무엇을**: `tw-animate-css`(이미 데모 `globals.css` 에 `@import`·`^1.4.0` 기도입)를 토대로 기존 오버레이/피드백 컴포넌트의 enter/exit 애니를 vben 실측값으로 정렬(순수 시각·동작 불변·**의존성 추가 0**). **① 모달**(`dialog.tsx`): 가운데 모달에 `zoom-in-95`+`slide-in-from-top-[48%]`(열림)/`zoom-out-95`+`slide-out-to-top-[48%]`(닫힘)·`duration-300`·overlay `bg-foreground/40`→`bg-overlay` 토큰(vben SheetOverlay 동형). 측면 시트(`side`)는 `ease-in-out data-[state=open]:duration-500 data-[state=closed]:duration-300`(vben sheet 500/300). **② 팝오버·셀렉트·드롭다운**: vben 풀세트 `fade+zoom95+data-[side]별 slide-in-from-*-2`(드롭다운은 애니 0→풀세트 신규·팝오버/셀렉트는 fade만→zoom+side slide 보강). **③ 토스트**(`sonner.tsx`): 토큰 `var(--popover)`→`hsl(var(--popover))`(HSL 채널을 hsl() 로 안 감싸면 무효값이라 s1 HSL 전환 후 토스트 색이 깨져 있던 것 수정). **④ 탭바**(`tab-bar.tsx`): 우측 툴바·스크롤 chevron 5버튼 `transition-colors` 보강(hover 색 뚝뚝→부드럽게). **⑤ prefers-reduced-motion**(`tokens.css`): OS "동작 줄이기" 켜면 모든 애니/트랜지션을 즉시 종료하는 전역 미디어쿼리(접근성·기능 불변). 트랜지션 토큰: vben shadcn 컴포넌트는 tw-animate 기본 ease 사용(cubic-bezier 커스텀 없음)이라 추가 토큰 불필요.
- **검증결과**: build ✓ · test **280** ✓ · test:it **230** ✓(첫 회 green·플레이크 없음) · depcruise ✓(256+99mod·위반0·L2참조0) · dist ✓ · **demo:check(next build) ✓**(5라우트·RSC 경계·경고는 기존 I-52 pretendard @import뿐) · web .mjs **98** ✓(불변·CSS 클래스 변경은 로직 테스트 무관). **死메타0**: 애니 클래스가 실제 오버레이 컴포넌트(전부 실사용)에 붙어 동작·reduced-motion 실존중. **회귀0(기능)**: 검색·정렬·편집·탭·모달 동작 불변(순수 시각).
- **계약(§8.3)**: `@metaframe/web` 공개 컴포넌트(Dialog·Popover·Select·DropdownMenu·Toaster) 애니 클래스 정렬·overlay 토큰화 — 순수 추가(additive·시각)·props/HTTP/시드 불변. 의존성 추가 0(tw-animate-css 는 데모에 기도입). L2 통보 묶음(0076~0079) 합류.
- **vben 정독 실측**: DialogContent `fade-in-0 zoom-in-95 slide-in-from-top-[48%]`·sheet.ts `data-[state=open]:duration-500 data-[state=closed]:duration-300 ease-in-out side별 slide`·드롭다운/팝오버/셀렉트 `data-[side=bottom]:slide-in-from-top-2 …`·overlay `bg-overlay`·spinner `loader-jump-ani 0.5s`(metaframe 은 Button `animate-spin` 기존 패턴 유지)·reduced-motion=theme-button View Transition 한정(metaframe 은 전역 미디어쿼리로 확대).
- **다음(이어서)**: s7 컴포넌트 보강. 본 묶음3 = s6·s7.
- **데모 시각 스모크(사용자·fresh seed·I-46)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① 확인 다이얼로그·역할 생성 모달 열 때 살짝 확대(zoom)+위에서 내려오며 페이드 ② 테마 드로어·모바일 사이드바=우/좌에서 부드럽게 슬라이드(열림 0.5s·닫힘 0.3s) ③ 드롭다운(계정 메뉴·탭 전체목록)·셀렉트·날짜 팝오버=뜨는 방향에서 살짝 미끄러지며 페이드+줌 ④ 토스트=우상단 슬라이드+색 정상(흰 배경·테두리·직전 깨짐 해소) ⑤ 탭바 툴바 hover 색 부드럽게 ⑥ OS "동작 줄이기" 켜면 애니 사라지고 즉시 전환(기능 그대로).

## 2026-06-13 · vben UI/UX 이식 — main 콘텐츠 카드 구획(검색폼·그리드·패널을 카드로) (스펙 §1.2·§7.3·§3.5)

- **무엇을**: 화면 본문이 카드 구획 없이 콘텐츠 바닥(`--background-deep` 회색) 위에 투명하게 놓여 테두리·구분·대비가 0이던 것을 vben main 규격으로 정비. vben 실측 = 검색폼+그리드가 **한 카드**(use-vxe-grid 래퍼 `h-full rounded-md bg-card`·내부 `p-2`·검색폼/표 사이 `bg-background-deep` 얇은 separator)·일반 Card 는 `bg-card border rounded-xl shadow-sm`·토큰 `--card 100%` vs `--background-deep 95%`(명도차 ~4.5%)+border+shadow 로 떠 보이게. **① GridChrome 최상위를 카드로**(`grid-chrome.tsx`): `flex h-full min-h-0 flex-col gap-3` → `+rounded-md border border-border bg-card p-3 shadow-sm`. GridChrome 이 검색폼·표·페이저·4분면 버튼을 묶는 단일 표면이라, 이 한 곳 수정으로 **grid-screen 단일 그리드·master-detail 좌/우 패널·detail 섹션·settings 셋업 그리드(빌더 우측 패널 안)** 전부에 카드가 일원 적용된다(§3.5). master-detail 은 좌/우가 각각 이 카드가 돼 자동으로 "좌 카드 / 우 카드"로 갈라진다(컨테이너 gap-4). **② 빌더 좌/우 패널**(`menu-builder.tsx`): 이미 `rounded-lg border` 구획이던 좌 트리 aside·우 편집 section 에 `bg-card shadow-sm` 추가 → background-deep 위에 떠 보이게(border 만으론 약함). 셋업 draft 그리드(detail/button/column-setup)는 이 우측 카드 패널 안이라 별도 카드 불필요. **③ 토큰 무변경**: `--card`/`--background-deep` 명도차가 이미 vben 실측값(4.5%)과 동일 — 구분은 border+shadow 가 만든다(vben 동형). 토큰을 키우면 vben 이탈이라 그대로 둔다.
- **검증결과**: build ✓ · test **280** ✓(불변) · test:it **230** ✓(I-45 플레이크 첫 회 전체 병렬 실패→재실행 230/230 green·web CSS 클래스만 변경이라 백엔드 무관·규약대로 green 재실행 채택) · depcruise ✓(256+99mod·위반0·L2참조0) · dist ✓ · **demo:check(next build) ✓**(6/6 페이지·RSC 경계·경고는 기존 I-52 pretendard @import뿐) · web .mjs **98**(불변·CSS 클래스 변경은 로직 테스트 무관). **死메타0**: 카드가 catch-all 엔진을 거치는 모든 grid/master-detail 화면(GridChrome 단일 경로)+빌더 패널+셋업 그리드에 일괄 적용(draft 그리드 직접 사용처=빌더 셋업 3종뿐·전부 우측 카드 패널 안으로 검증). **회귀0(기능)**: 검색·정렬·페이징·편집·버튼·스크롤(외부0/내부 sticky·가로 0067) 불변(시각만 정렬=목적).
- **계약(§8.3)**: `@metaframe/web` 공개 컴포넌트(GridScreen·GridChrome·MenuBuilder) 내부 마크업 정렬 — props·시드 형상·HTTP 불변. 비파괴(시각). L2 통보 묶음(0076~0079) 합류.
- **vben 정독 실측**: Card.vue `bg-card text-card-foreground flex flex-col gap-6 rounded-xl border py-6 shadow-sm`·CardContent `px-6`·use-vxe-grid.vue 그리드 래퍼 `h-full rounded-md bg-card`+내부 `p-2`+검색폼 `py-3`+separator `bg-background-deep h-2 md:h-3`·design-tokens/default.css `--card 0 0% 100%`·`--background-deep 216 20.11% 95.47%`(명도차 4.53%)·`--radius 0.5rem`. metaframe 은 검색폼/표 통합 패딩 p-3 으로 단순화(자식별 패딩 대신 카드 통합·§3.2).
- **vben 이식 묶음2(s4·s5) 후속 정비 완료**: main 콘텐츠 규격 정비(페이지 제목·외부 스크롤)에 이어 카드 구획까지. 본문이 vben main 처럼 카드로 떠 보인다. **다음(별도 세션)**: 묶음3(s6 마이크로 인터랙션~).
- **데모 시각 스모크(사용자·fresh seed·I-46)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① **카드 구획 보임**: 계정·공통코드·용어 등 grid 화면에서 검색폼+그리드가 흰 카드(테두리+옅은 그림자)로 회색 바닥(background-deep) 위에 떠 보임(직전 "전부 밋밋·구분 0" 해소) ② **master-detail**: 좌 마스터 카드 / 우 상세 카드로 갈라짐 ③ **빌더**(/settings/menus): 좌 메뉴 트리 카드 / 우 편집 카드 ④ **외부 스크롤 0 유지**: 긴 그리드도 카드 안에서만 세로 스크롤(sticky 헤더)·가로 보존·main 외부 스크롤 0(직전 정비 유지) ⑤ **다크 모드**: 테마 드로어에서 다크 전환 시에도 카드(어두운 카드)가 더 어두운 바닥 위에 구분돼 보임 ⑥ 탭바·레이아웃 7모드 그대로.

## 2026-06-13 · vben UI/UX 이식 — main 콘텐츠 영역 규격 정비(페이지 제목 제거·외부 스크롤 0 복원·진행번호 정리) (스펙 §1.2·§7.0 B·§7.5)

- **무엇을**: vben main(layout-content.vue·page.vue) 정독 후 콘텐츠 영역 규격을 화면 엔진에 정렬. **① 페이지 제목(메뉴명 H1) 전면 제거**: `grid-screen.tsx` 본문 상단 `<header>`(H1 menu.label + menu.description) 삭제 — vben main 은 페이지 제목을 두지 않는다(현재 위치는 탭바·브레드크럼이 알림·중복). 제목 래퍼 제거로 그리드가 콘텐츠 영역을 통째로 차지(검색폼·그리드·버튼 등 기능 요소 불변·master-detail/grid-chrome 자체엔 메뉴명 H1 없음 확인). **② main 외부 스크롤 0 복원(§7.0 B·§7.5 비협상)**: vben 실측 = main 은 overflow 미지정(스크롤 안 함)·콘텐츠 높이를 ResizeObserver→CSS 변수로 노출해 페이지/그리드가 *자기 안에서* 스크롤. metaframe 은 flexbox 로 동형 — 회귀 원인은 `ShellContent` 콘텐츠 래퍼의 `min-h-full`(콘텐츠 따라 늘어나 grid-screen 의 `h-full` 기준 붕괴→검색폼+그리드 통째가 main 에서 스크롤). 래퍼를 `h-full`(고정)로 교체 → 그리드 화면은 콘텐츠가 main 가용 높이를 정확히 채워 GridChrome(`h-full`·검색폼 shrink + 표본체 `flex-1 min-h-0` 내부 스크롤·sticky 헤더)이 자기 영역 안에서만 스크롤(외부 0·가로 스크롤 0067 보존). main 의 `overflow-auto` 는 유지 — 헤더 auto-scroll 의 스크롤 소스(死메타 회피)·그리드 아닌 긴 콘텐츠 스크롤용(그리드 화면은 외부 스크롤 0 이라 트리거 안 됨). **③ §3.1 진행번호 주석 정리**: `preferences.ts` "탭바는 s5 에서 장착(현재 0)"→진행번호 제거, `defs.tsx` "태그 셀은 Phase 4 검토"→"후속 검토"(둘 다 진행번호 전면 금지·발견 즉시 제거).
- **검증결과**: build ✓ · test **280** ✓(불변) · test:it **230** ✓(I-45 플레이크 첫 회 super-active-domain 9건 실패→단독·재실행 230/230 green·web-only 변경과 무관·규약대로 green 재실행 채택) · depcruise ✓(256+99mod·위반0·L2참조0) · dist ✓ · **demo:check(next build) ✓**(6/6 페이지·RSC 경계·경고는 기존 I-52 pretendard @import뿐) · web .mjs **98**(불변). **死메타0**: 제목 제거·`h-full` 고정이 catch-all 엔진을 거치는 모든 grid/master-detail 화면에 일괄 적용(grid-screen 단일 경로). auto-scroll 헤더 스크롤 소스(main overflow-auto) 보존. **회귀0(기능)**: 검색·정렬·페이징·편집·버튼 불변(모양만 정렬=목적).
- **계약(§8.3)**: `@metaframe/web` 공개 컴포넌트(GridScreen·AppShell) 내부 마크업 정렬 — props·시드 형상·HTTP 불변. 비파괴(시각). L2 통보 묶음(0076~0079) 합류.
- **vben 정독 실측**: `layout-content.vue` main = `flex-1`·`padding`·`bg-background-deep`·`relative`(overflow 미지정)·`page.vue` = 페이지 제목 옵션(title slot)·autoContentHeight 면 콘텐츠 div 가 `calc(var(--vben-content-height)-...)`+`overflowY:auto` 로 내부 스크롤. metaframe 은 CSS 변수 측정 대신 flexbox 고정 높이로 동형 효과.
- **다음(별도 세션)**: 묶음3(s6 마이크로 인터랙션~). 본 항목은 묶음2(s4·s5) 후속 정비.
- **데모 시각 스모크(사용자·fresh seed·I-46)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① **페이지 제목 없음**: 모든 화면 본문 상단에 메뉴명 H1 이 사라짐(위치는 탭바·브레드크럼) ② **main 외부 스크롤 0**: 긴 그리드 화면(공통코드·용어·계정)에서 브라우저 바깥 스크롤바 0 — 그리드가 자기 영역 안에서만 세로 스크롤(헤더 sticky)·가로 스크롤(0067 보존) ③ 7 레이아웃 모드·full-content·compact(1200) 폭 전부에서 외부 스크롤 0 ④ **탭바 유지**: 헤더 아래 다중 탭바 그대로 동작(추가/닫기/드래그/우클릭) ⑤ 그리드 아닌 긴 화면은 본문이 스크롤되며 헤더 auto-scroll 동작(드로어에서 헤더 모드 auto-scroll 선택 시).

## 2026-06-13 · vben UI/UX 이식 s5 — 다중 탭바(chrome·드래그·9컨텍스트·keep-alive) (ADR 0077 보강)

- **무엇을**: vben tabs-ui·stores 전수 정독 후 chrome 다중 탭바를 `@metaframe/web` 으로 충실 이식. **① keep-alive 스파이크 고정**(ADR 0077 보강): metaframe 지배 상태가 이미 외부화돼 있음을 실측 — 그리드 스크롤=모듈 Map(`scrollKey=resourceUrl`·0067)·검색/정렬/페이지=nuqs URL(탭 fullPath 에 실림). → **(B) 상태 외부화 확정**(탭 클릭=router.push(fullPath)→재마운트가 외부화 상태 복원=동작 동일). (A) 상시마운트는 RSC 엔진 우회·충돌·메모리로 기각. **② 탭 모델**(`lib/tabs/tabs-model.ts`·순수): 정렬(고정 앞)·추가/갱신(중복0)·닫기 5종(고정 보존)·고정 토글·이동·이웃·컨텍스트 disabled. **③ 탭 스토어**(`tabs-store.tsx`): 라우트 추적 자동 추가·sessionStorage 영속·고정 탭 보강(홈 상시)·닫기 시 이웃 이동·refresh=화면 key 재마운트. useSearchParams 대신 window.location(정적 프리렌더 Suspense 제약 회피). **④ 탭바 UI**(`tab-bar.tsx`): chrome 스타일(38px·gap7·곡선 코너 SVG 7×7·겹침 -mr-3·rounded-t·활성 bg-primary/15+text-primary·아이콘16/닫기X/핀)·9 컨텍스트 메뉴(커서 팝업·disabled·구분선)·휠 가로 스크롤(deltaY*3)·넘침 chevron·네이티브 HTML5 드래그 재정렬(고정/비고정 섞임 차단)·우측 툴바(전체탭 드롭다운·새로고침·최대화). **⑤ 셸 장착**: AppShell 이 TabsProvider 로 감싸고 헤더 아래 TabBar·본문 refreshKey 재마운트·최대화(full-content)+떠있는 해제 버튼. 의존성 추가 0(드래그·컨텍스트 메뉴 자체 구현·§3.20). messages.tabbar.
- **검증결과**: build ✓ · test **280** ✓(불변) · test:it **230** ✓(불변·아래 플레이크 주의) · depcruise ✓(L2참조0) · dist ✓ · **demo:check(next build) ✓**(/settings/menus 정적 복구·RSC 경계) · web .mjs **98**(+8 탭 모델). **死메타0**: 탭 추가/닫기/좌우/기타/전체/고정/정렬/새로고침/최대화·휠·드래그 전부 useTabs 실동작. keep-alive=상태 외부화로 그리드 탭 복원(스크롤·필터·페이지). **회귀0(기능)**: 게이트 수치 유지.
- **계약(§8.3)**: `@metaframe/web` 순수 추가(additive) — `lib/tabs/*`·`TabBar`·AppShell `navItems`/`affixPaths` props. opt-in(셸이 장착). L2 통보 묶음(0076~0079) 합류. 의존성 추가 0.
- **vben 정독 실측**: chrome 탭 곡선코너 SVG path(`M 0 7 A 7 7 0 0 0 7 0 L 7 7 Z`)·`-mr-3` 겹침·`--gap 7`·9 메뉴(close·affix·maximize·reload·open-new·close-left/right/other/all)·tab key=fullPath·affix 정렬·sessionStorage(tabs+visitHistory)·휠 deltaY*3·chevron 150px·드래그 onMove 고정섞임 차단.
- **★test:it 플레이크 재발(I-45·기존 관찰·미수정)**: 전체 병렬 실행 첫 회 `super-active-domain.int-spec` 2건 실패(menus 기대 'a-open'→'dashboard/settings' 수신) → 단독·재실행 230/230 green. 스위트 간 `_test` DB 공유+jest 병렬 격리 부족(메뉴 시드 교차 오염) = I-45 그 현상. **web-only s5 변경과 무관**(백엔드·테스트 코드 0 변경)·게이트 판정은 green 재실행 채택(I-45 규약).
- **다음(별도 세션)**: s6 마이크로 인터랙션(tw-animate-css). 본 세션은 묶음2(s4·s5) 완료 — 멈춘다.
- **데모 시각 스모크(사용자·fresh seed·I-46)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① 헤더 아래 탭바 — 홈(/dashboard) 고정 탭(핀·닫기 불가) ② 메뉴 이동마다 새 탭 추가(아이콘+라벨·활성=포인트색+밑 코너 틴트) ③ 탭 X=닫기(활성 닫으면 이웃으로 이동)·고정 탭 X 없음 ④ **우클릭**: 9 메뉴(닫기/고정/최대화/새로고침/왼쪽·오른쪽·기타·전체 닫기·disabled 조건) ⑤ **고정**(우클릭 고정): 탭이 앞으로·핀 표시·닫기 불가 ⑥ **드래그**: 비고정 탭 좌우로 끌어 재정렬(고정 탭과 섞이지 않음) ⑦ 탭 많을 때: 휠로 가로 스크롤·좌우 chevron·우측 ⌄로 전체 탭 드롭다운 ⑧ **새로고침**(툴바 ↻ 또는 우클릭): 현재 화면 재요청 ⑨ **최대화**(툴바 ⤢): 셸 숨고 본문 전체·우상단 해제 버튼으로 복귀 ⑩ **keep-alive**: 그리드에서 스크롤·검색·페이지 바꾸고 다른 탭 갔다 오면 스크롤·필터·페이지 복원(미저장 편집은 이탈 경고). 새로고침 후 탭 유지(sessionStorage).

## 2026-06-13 · vben UI/UX 이식 s4 — 레이아웃 고도화(7모드·접힘/hover/드래그·반응형·헤더모드) (스펙 §1.2·§3 s4)

- **무엇을**: 기존 셸(desktop-sidebar·mobile-nav·app-topbar)을 **과감 폐기**하고 vben layout-ui 를 `@metaframe/web` 으로 충실 이식(껍데기=vben·알맹이=기능). vben 소스 정독 후 computed 로직을 데이터 주도로 React 포팅. **① 레이아웃 스토어**(`lib/layout/*`·테마 스토어 패턴 동형): `LayoutPreferences`(layout·headerMode·contentCompact·sidebarCollapsed·sidebarExpandOnHover·sidebarWidth)·정규화(클램프·깨진값 방어)·`LayoutProvider`(localStorage `metaframe-layout`·150ms debounce·matchMedia md768 isMobile)·상수(224/60/80·드래그 min60 max320·헤더50·z200·트리거12). **② 드래그 훅**(`use-sidebar-drag.ts`): 투명 오버레이 z-9999·드래그 중 트랜지션 제거·[min,max] 클램프+not-allowed·뗄 때 반올림 폭 저장. **③ AppShell**(`app-shell.tsx`): 7모드(sidebar-nav·header-nav·mixed-nav·sidebar-mixed-nav[2단80+224]·header-mixed-nav·full-content)를 **구조 분기로**(if-사다리 0) 렌더·fixed aside+스페이서로 hover 떠서 펼침(콘텐츠 안 밀림)·접기/고정(pin) 버튼(좌하단/우하단 bg-accent)·드래그 바(`-right-px w-0.5 hover:bg-primary`)·반응형 드로어+`bg-overlay` 마스크·헤더 자동숨김(auto=마우스 상단12px·auto-scroll=콘텐츠 스크롤 방향 300ms 스로틀·콘텐츠 내부 스크롤 소스)·콘텐츠 wide/compact(1200 중앙). **④ 메뉴 적응**(`shell-menu.tsx`): 헤더 가로 메뉴(그룹=드롭다운·header-mixed=첫 화면 이동)·믹스드 1단 아이콘 컬럼. SidebarNav `showBrand` 옵션 추가(셸이 로고 배치). **⑤ 헤더 위젯 분리**(`header-actions.tsx`): 도메인 선택기·⌘K·테마 드로어·계정 메뉴를 헤더 슬롯으로. **⑥ 드로어 레이아웃 구획**: 테마 드로어에 레이아웃 섹션(7모드·헤더동작4·콘텐츠폭·hover고정) 추가 — 死메타0 실구동. **⑦ 셸 토큰 additive**: `--background-deep`·`--header`·`--sidebar-deep`·`--overlay`·`--accent-hover`(라이트/다크·@theme 매핑). **⑧ 데모 배선**: 루트 layout LayoutProvider·(dashboard) layout AppShell(로고·브레드크럼·헤더위젯 슬롯).
- **검증결과**: build ✓ · test **280** ✓(불변) · test:it **230** ✓(불변) · depcruise ✓(256+99mod·위반0·L2참조0) · dist ✓ · **demo:check(next build) ✓**(6/6 페이지·RSC 경계·새 셸 컴파일) · web .mjs **90**(+4 레이아웃 정규화). **死메타0**: 드로어 7모드/헤더동작/콘텐츠폭/hover고정 컨트롤이 전부 LayoutProvider 실구동(누르면 셸 배치 즉시 변경·localStorage 저장)·접힘/hover/드래그 실동작. **회귀0(기능)**: 게이트 수치 유지·메뉴 네비·헤더 위젯·그리드 기능 보존(모양만 vben 교체=목적). demo:check 경고는 기존 I-52(pretendard @import)뿐.
- **계약(§8.3)**: `@metaframe/web` — **신규 셸 컴포넌트**(AppShell·HeaderActions·shell-menu·layout 스토어·use-sidebar-drag) 순수 추가, **구 셸 컴포넌트 삭제**(DesktopSidebar·MobileNav·AppTopbar — 소비처는 데모뿐, L2 미발송이라 라이브 영향 0). tokens.css 셸 토큰 additive(비파괴). L2 통보 묶음(0076~0079+tokens) 합류 — 옛 셸 import 하던 소비측은 AppShell 로 이전(통보 시 마이그레이션 노트).
- **vben 정독 실측**: 사이드바 224/60/80(앱 preferences config.ts 가 layout-ui 컴포넌트 기본 180 을 덮음)·드래그 min=collapseWidth/max=320·접기 `bottom-2 left-3 bg-accent`·hover offsetX≥10·헤더 50·z200(±1·mixed+1·드래그9999)·반응형 md768. 7모드는 use-layout.ts 파생. metaframe 고정 뷰포트(h-dvh 내부 스크롤·0067 정합)에 맞춰 헤더 auto-scroll 을 콘텐츠 스크롤 소스로 적응.
- **다음(s5·이어서)**: 탭바(chrome 다중탭·드래그·9컨텍스트·★keep-alive React 스파이크). 본 세션은 묶음2(s4·s5).
- **데모 시각 스모크(사용자·fresh seed·I-46)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① 기본(sidebar-nav): 좌측 사이드바·로고 상단·헤더 토글/브레드크럼/위젯 ② **접기**(좌하단 ≪): 사이드바 224↔60 아이콘만·트랜지션 150ms ③ **고정해제**(우하단 PinOff): 접힌 상태에서 사이드바에 마우스 올리면 떠서 펼침(콘텐츠 안 밀림)·벗어나면 다시 접힘 ④ **드래그**: 우측 경계 끌어 폭 조절(60~320·60 이하=접힘)·드래그 중 잔상 없음 ⑤ **레이아웃 모드**(테마 드로어 레이아웃 구획): 7모드 클릭마다 배치 즉시 변경 — header(상단 가로 메뉴·사이드바 없음)·헤더+사이드바·2단 사이드바(80 아이콘+224 자식)·헤더 혼합(상단 상위메뉴+사이드바 자식)·전체 화면(셸 숨김) ⑥ **헤더 동작**: 자동 숨김(마우스 상단 벗어나면 숨음)·스크롤 숨김(아래로 스크롤 시 숨음) ⑦ **콘텐츠 폭**: 고정폭(1200 중앙) ⑧ 좁은 창(<768): 사이드바=드로어·햄버거로 열고 마스크 클릭으로 닫기 ⑨ **유지**: 새로고침 후 마지막 레이아웃 그대로. 기존 화면(계정·역할·설정·그리드)·그리드 가로 스크롤 보존 확인.

## 2026-06-13 · vben UI/UX 이식 s3 — 테마 설정 드로어(외관 탭) (ADR 0076)

- **무엇을**: s2 엔진을 구동하는 외관 설정 UI 를 `@metaframe/web` 셸 자산으로 추가. **① 우측 시트**: 기존 `DialogContent` 에 `side='right'`(w-80 sm:w-96·border-l·slide-in-from-right) 추가 — 신규 Sheet 컴포넌트 없이 기존 프리미티브 재사용(§3.5). **② ThemeDrawer**(`components/layout/theme-drawer.tsx`·'use client'): 상단바 진입 버튼(팔레트 아이콘)→우측 드로어. 외관 탭 4구획 — 테마 모드 3(라이트/다크/시스템·아이콘 세그먼트)·14 프리셋 스와치 그리드(선택 시 ring+체크)+커스텀 컬러피커(`<input type=color>`·hex 저장·deriveScale 가 hex 직접 파싱)·radius toggle(0~1 5단)·글자 크기 슬라이더(15~22·accent-primary). 활성 토글은 §7.3 또렷 스타일(연블루 틴트+테두리+읽히는 글자). **③ 배선**: app-topbar 우측 클러스터에 `<ThemeDrawer />`·문구는 messages.theme 단일출처.
- **검증결과**: build ✓ · test **280** ✓ · test:it **230** ✓ · depcruise ✓(256+97mod·위반0) · dist ✓ · **demo:check(next build) ✓**(드로어·Sheet 변형·토픽바 컴파일) · web .mjs **86**(불변·드로어=UI 글루). **死메타0**: 모든 컨트롤이 `useTheme().setTheme` 으로 s2 엔진 실구동(누르면 computeThemeVars 주입→전 화면 반영·localStorage 저장·새로고침 유지). demo:check 경고는 기존 I-52(pretendard @import)뿐.
- **계약(§8.3)**: `@metaframe/web` 순수 추가(additive) — `ThemeDrawer`(셸 컴포넌트)·`DialogContent side='right'`(기존 union 확장·비파괴)·messages.theme. 기존 표면 불변. L2 통보 묶음(0076~0079+tokens) 합류.
- **vben 이식 s2·s3 라운드 완료**: 동적 테마 엔진 + 설정 드로어. 프리셋/모드/둥근/글자를 드로어에서 바꾸면 전 화면이 즉시 반영되고 새로고침해도 유지된다. **다음(별도 세션)**: s4 레이아웃 고도화(사이드바 224/60·접힘/hover/드래그·반응형·헤더모드·7 레이아웃모드).
- **데모 시각 스모크(사용자·fresh seed 권장·I-46)**: `npm run demo:seed`→`demo:service`+`demo:web`→http://localhost:4001. ① 상단바 우측 팔레트 아이콘 → 우측 테마 드로어 ② **프리셋**: 14 스와치 중 violet/green 등 클릭 → 버튼·링크·포커스 링·hover 색이 전 화면 즉시 바뀜(리렌더 없이) ③ **모드**: 다크 클릭 → 배경·카드·사이드바·그리드 전부 다크 전환(라이트/시스템도) ④ **둥근 정도**: 0/1 클릭 → 버튼·카드·인풋 모서리 변화 ⑤ **글자 크기**: 슬라이더 15↔22 → 전 화면 글자 비례 확대/축소 ⑥ **커스텀**: 컬러피커로 임의 색 → 포인트 컬러 반영 ⑦ **유지**: 새로고침 후 마지막 설정 그대로(FOUC 없이 다크면 다크로 바로 뜸). 기존 화면(계정·역할·설정·그리드) 정상 렌더 확인. **주의(의도된 변화)**: 기본 radius 가 vben 기준 0.5 로 정렬돼 직전보다 모서리가 살짝 덜 둥글 수 있음(옛 모양 보존 아님·STATUS 비협상 항).

## 2026-06-13 · vben UI/UX 이식 s2 — 동적 테마 엔진(파생·주입·스토어·프리셋·다크) (ADR 0076)

- **무엇을**: 정적 토큰(s1) 위에 동적 테마 엔진을 `@metaframe/web` 순수 추가. **① 색 파생**(`lib/theme/colors.ts`·`theme-colors 0.1.0`+`@ctrl/tinycolor 4.2.0` 정확 핀): 1색→11단계(50~950)·500=입력색 그대로·`toHslChannel` 반올림. **② 프리셋 테이블**(`presets.ts`): 14 프리셋(vben HSL 채널 실측값)+custom·`resolvePrimaryColor`(라이트=primaryColor→color·다크=darkPrimaryColor→primaryColor→color·중립계열 명암 뒤집힘). **③ 프리퍼런스**(`preferences.ts`): builtinType·colorPrimary·mode(light/dark/auto)·radius·fontSize·`normalizeThemePreferences`(깨진 값 방어·클램프)·기본값=현재 룩(light·212 100% 45%). **④ 런타임 주입**(`apply-theme.ts`): `computeThemeVars`(순수)→`--primary`(500)·`--primary-hover`(600)·`--ring`(500)·`--radius`(rem)·`--font-size-base`(px)·`applyTheme`(setProperty 리렌더0·`.dark` 토글·`data-theme`). **⑤ Provider**(`theme-provider.tsx`·'use client'): localStorage 단일출처(150ms debounce)·마운트 시 저장값 적용·mode='auto' matchMedia 리스너·`useTheme`. **⑥ FOUC 스크립트**(`theme-script.tsx`): 하이드레이션 전 다크/둥근/폰트 선적용. **⑦ 데모 배선**: 루트 layout 에 ThemeScript+ThemeProvider(전 화면)·tokens.css `html{font-size:var(--font-size-base,16px)}` additive(폰트 死메타0 소비처·기본 16px 무변경).
- **검증결과**: build ✓ · test **280** ✓(불변) · test:it **230** ✓(불변) · depcruise ✓(256+97mod·위반0) · dist ✓ · **demo:check(next build) ✓**(6/6 페이지·RSC 경계·새 테마 컴파일) · web .mjs **86**(+16: colors 6·preferences 5·presets 6 — 형제 값 import 0 leaf 컨벤션 준수). **死메타0**: 주입 토큰 전부 소비처 있음(primary-hover=버튼 hover·ring=포커스·font-size-base=html 규칙)·파생 500/600 실측 fixture·프리셋 해석 단위 고정. **회귀0**: 게이트 수치 유지·기본값=현재 룩(radius 만 vben 0.5 정렬·아래 시각검증 항목). demo:check 경고는 기존 I-52(pretendard @import)뿐.
- **계약(§8.3)**: `@metaframe/web` 순수 추가(additive·비파괴) — `lib/theme/*` 신규 export(colors·presets·preferences·apply-theme·ThemeProvider·useTheme·ThemeScript). tokens.css 값 변경 0(html 폰트 규칙 additive). 의존성 2 추가(theme-colors·@ctrl/tinycolor·ADR 0076 §2 정당화·정확 핀). L2 통보 묶음(0076~0079+tokens) 합류 — 엔진은 opt-in(Provider 미장착 시 정적 토큰=파리티).
- **다음**: s3 — 테마 설정 드로어(Sheet·외관 탭·모드 3·14 프리셋 그리드·커스텀 컬러피커·radius toggle·폰트). 死메타0=드로어 컨트롤이 s2 엔진 실구동.
- **데모 시각 스모크(s3 후 일괄·사용자)**: ① 기본 로드 = 현재와 동일(라이트·블루 포인트·radius 0.5 로 약간 덜 둥글어짐 확인) ② localStorage 에 `metaframe-theme` 직접 넣고(예 mode:'dark') 새로고침 → 전 화면 다크 유지(FOUC 없음). 프리셋/모드 전환 UI 는 s3 드로어가 제공.

## 2026-06-13 · 계정·역할·권한 화면 결함 수정 + UI/UX (ADR 0086·0087·0088)

- **무엇을**: 메타 전환된 계정·역할 화면(0082~0085) 위 4가지 결함·UX 를 한 번에. **① 권한 모달 CUD 항상 활성(0086)**: `cudCellState({has,busy})` 로 `canGrant` 게이트 제거 — 조회·생성·수정·삭제 체크는 위임 여부와 무관하게 늘 켤 수 있다(서버 403 롤백이 최종 강제). 위임 게이팅 클라 헬퍼 `myAuthority`(실측 버그: `me.isSuper` 평면을 읽어 super 도 항상 false — 실제는 `me.principal.isSuper`)·`myPermissionKeys`(소비처 0) 제거. **② 모달 UI 통일(순수 UI)**: 계정/역할 6 모달에 Button `loading` 스피너(§7.5)·PasswordModal Label+Input 쌍·일관된 한 줄 설명(messages.ts 단일출처에 addDesc/passwordDesc/createRoleDesc/roleAccountsDesc 추가)·담당 계정 모달 넓힘(max-w-lg)+sticky 헤더+건수. **③ 역할 그리드 [권한 설정] 버튼 컬럼(0087)**: `DisplayCtx.rowId`(idField 값) additive 추가→버튼 필드타입이 컬럼명과 무관하게 행 id 디스패치(`(menu_id,name)` 유일과 양립)→[담당 계정]·[권한 설정] 두 버튼 컬럼 나란히·그리드 하단 [권한 설정] 폐기·`role-permissions` 그리드 버튼→셀 액션 전환·`RolePermissionModal` 이 roleId 로 역할 해석(담당 계정 모달 동형). **④ 계정 그리드 도메인 스코프 가시화(0088)**: 백엔드(0083 super=cross-domain·admin=자기 도메인) 보존·확인 + `TENANT_CONTEXT`/`RequestTenantContext` backend 루트 export(additive)→데모 시드가 `tenant.run(domainId,…)` 로 acme/globex 에 계정 생성(super 전역 보기 표본).
- **검증결과**: build ✓ · test **280** ✓ · test:it **230**(+1: 계정 그리드 super cross-domain·admin 자기 도메인 스코프 강제) ✓ · depcruise ✓(256+95mod·위반0) · dist ✓ · **demo:check(next build) ✓** · web .mjs **70**(cudCellState canGrant 제거 반영). **死메타0**: 권한 모달 토글 후 서버 재조회 경로 불변·계정 그리드 스코프 it·버튼 컬럼 미등록 비활성. **화면 미확인**(§5.2 — fresh seed 후 사용자 일괄). demo:check 경고는 기존 I-52(pretendard @import)뿐.
- **계약(§8.3)**: 호환 불가 — `cudCellState` 시그니처(canGrant 제거)·`myAuthority`/`myPermissionKeys` export 제거(0086). additive — `DisplayCtx.rowId`(0087)·`TENANT_CONTEXT`/`TenantContext`/`RequestTenantContext` export(0088). 백엔드 권한 경로·시드 형상 불변. L2 통보 묶음(0052~0088) 합류.
- **데모 시각 스모크(사용자·fresh seed 필요·I-46)**: ① 권한 모달(super/admin) 조회·생성·수정·삭제 체크 전부 활성·토글 후 "저장됨" ② 6 모달 저장 중 스피너·비번 Label·담당 계정 sticky 헤더 ③ /roles 각 행 [담당 계정]·[권한 설정] 두 버튼 → 각 모달 ④ super 로그인=계정 그리드에 acme/globex/default 전부·dadmin 로그인=default 만.

## 2026-06-13 · 계정·역할 화면 메타화 s1 — 권한 모달 독립 게이팅 + 즉시반영 재조회 확인 (ADR 0082)

- **무엇을**: 작동 불능이던 역할 권한 모달(`roles/role-permission-modal.tsx`)을 재작성. **① 독립 게이팅**: 생성·수정·삭제 체크박스의 `!readOn`(조회 선행) 게이트 제거 — 조회를 꺼둔 채로도 CUD 를 켤 수 있다(백엔드 `grantPermissionToRole` 은 read 선행을 요구하지 않음을 실측). `canGrant`(위임)만 유지. **② 토글 후 서버 재조회**: 각 토글 성공 시 `rolePermissions`/메뉴 트리 authority 를 재조회해 화면을 서버 truth 로 맞춘다(설정이 진짜 반영됐는지 매 토글 확인 = 死메타 0 증거). **③ 즉시반영 피드백**: 헤더에 "저장 중…/저장됨"(스피너/체크). 별도 저장 버튼 없음(앱 낙관적 토글 패턴 일관). **④ 게이팅 셀 상태 = L1 순수 함수**: `cudCellState`(read 인자 없음=독립 게이팅을 타입으로 못박음)·`readCellState` 를 `menu-entity.ts` 에 추가·`.mjs` 가 "조회 꺼둬도 CUD 활성"을 핀(회귀 방지).
- **검증결과**: build ✓ · test **280** ✓ · test:it **224** ✓ · depcruise ✓(위반0·256+90mod) · dist ✓ · **demo:check(next build) ✓**(/roles 컴파일) · web .mjs **68**(+2). 백엔드 파리티 불변(FE만 수정). **死메타 0**: 토글 후 서버 재조회로 확인하는 경로 신설·순수 셀 상태 회귀 테스트. **화면 미확인**(§5.2 — 코드 게이트 통과·브라우저 시각 검증은 s3 후 일괄).
- **계약(§8.3)**: `cudCellState`·`readCellState`·`PermissionCellState`(`@metaframe/web/lib/menu-entity` 신규 export·순수·additive). 백엔드 권한 경로·시드 형상 불변. 모달은 데모 자산. L2 통보 묶음(0052~0082) 합류.
- **다음**: s2 — 계정 관리 master-detail 메타 전환(좌 계정·우 도메인·액션 버튼 grid).
- **데모 시각 스모크(s3 후 일괄)**: /roles → 역할 선택 → [권한 설정] → 조회 끈 채로 생성/수정/삭제 체크 가능·"저장됨" 표시·모달 닫았다 다시 열어도 같은 상태(재조회)·권한 회수 시 해당 화면 버튼 사라짐.

## 2026-06-13 · 계정·역할 화면 메타화 s3 — 버튼 컬럼 필드타입 + 역할 관리 메타 grid (ADR 0085)

- **무엇을**: 역할 관리(`/roles`)를 커스텀 page.tsx 에서 **메타 grid 화면**으로 전환하고 **버튼 컬럼 필드타입**을 L1 신설. **① `button` 필드타입**(표시 전용·`lock:always`): 셀 값=행 식별자·`ctx.format`=`action:label`·클릭 시 `dispatchCellAction`(레지스트리 contract 변경 0). 미등록 액션이면 비활성(死버튼 0). **② `cell-actions.ts`(L1 순수)**: `registerCellAction`/`dispatchCellAction`/`hasCellAction`/`parseButtonFormat`(등록형·`registerOptionSource` 동형). **③ 백엔드**: `GET /admin/roles/grid`(grid-query)·`GET /admin/roles/:id/accounts`(역할 보유 계정)·store `userIdsByRole`. **④ 데모**: roles 메뉴를 grid 메타로 시드(역할·설명·버튼 컬럼[담당 계정]·그리드 버튼 역할추가/권한설정)·커스텀 `roles/page.tsx` 폐기(catch-all 렌더)·`role-permission-modal.tsx`(s1) `components/` 이동·`RoleActionModals` 호스트(생성·권한[s1]·담당 계정 팝업)·`registerCellAction('role-accounts')`+`registerButtonHandler('role-create'/'role-permissions')`.
- **검증결과**: build ✓ · test **280** ✓ · test:it **229**(+2) ✓ · depcruise ✓(backend+demo) · dist ✓ · **demo:check(next build) ✓**(/roles→`[[...slug]]`·버튼 필드타입·셀액션 컴파일) · web .mjs **70**(+2). **死메타0**: 버튼 컬럼은 등록 액션 없으면 비활성·6+2 버튼 전부 핸들러 등록. **화면 미확인**(§5.2 — 아래 스모크 절차). 라우트 삭제 후 `.next`/`.next-build` 청소 필요(스테일 타입).
- **계약(§8.3)**: `button` 필드타입·`registerCellAction`/`dispatchCellAction`/`hasCellAction`/`parseButtonFormat`(web export·additive)·`accountsOfRole`(client)·`GET /admin/roles/grid`·`/admin/roles/:id/accounts`·`userIdsByRole`(store). 기존 표면 불변. L2 통보 묶음(0052~0085) 합류.
- **계정·역할 화면 재설계 라운드 완료(s1~s3)**: 권한 모달 독립 게이팅(s1)·계정 master-detail 메타(s2)·역할 grid+버튼 컬럼(s3). 두 화면 모두 커스텀 page 폐기·catch-all 엔진이 메뉴 메타로 렌더.
- **데모 시각 스모크(사용자·fresh seed 필요·I-46)**: 아래 §스모크 참조.

## 2026-06-13 · 계정·역할 화면 메타화 s2 — 계정 관리 메타 master-detail 전환 (ADR 0083·0084)

- **무엇을**: 계정 관리(`/accounts`)를 커스텀 page.tsx 에서 **메타 master-detail 화면**으로 완전 전환. **s2a(백엔드·ADR 0083)**: `GET /admin/accounts/grid`(grid-query 마스터 소스·admin=자기 도메인/super=전 도메인·소속 도메인 동반·해시 비노출) + `GET /admin/accounts/:id/domain`(자식 소속 도메인 1줄·`{items}` 래핑). 검색·정렬·페이징은 공유 `applyGridQuery` 인메모리(store/SQL 무수정). **s2b(L1 web·ADR 0084)**: `registerButtonHandler(action,handler,ui?)` 클라 버튼 핸들러 확장점 신설(`registerOptionSource` 동형·additive·`ButtonHandler`/`ActionUi` export). **s2c(데모)**: accounts 메뉴를 master-detail 메타로 시드(좌 계정 그리드·우 소속 도메인·account-* 버튼 6종)·커스텀 `accounts/page.tsx` 폐기(catch-all 엔진이 렌더)·데모가 `registerButtonHandler` 로 액션 배선(활성/비활성/잠금=즉시·추가/비번/역할=이벤트 버스→모달 호스트 `AccountActionModals`·layout 마운트·제출 후 router.refresh).
- **검증결과**: build ✓ · test **280** ✓ · test:it **227**(+3) ✓ · depcruise ✓(backend+demo) · dist ✓ · **demo:check(next build) ✓**(/accounts→`[[...slug]]` catch-all·새 web 컴파일·클라/서버 경계) · web .mjs **68**. **死메타0**: 6 버튼 전부 핸들러 등록(미등록이면 visibleButtons 가 제거). **화면 미확인**(§5.2 — s3 후 일괄). **stale `.next` 주의**: 라우트 삭제 후 `.next`/`.next-build` 청소 후 재빌드해야 함(삭제된 page 타입 잔재).
- **계약(§8.3)**: `registerButtonHandler`·`ButtonHandler`·`ActionUi`(web export·additive)·`GET /admin/accounts/grid`·`/admin/accounts/:id/domain`(신규 HTTP). 기존 표면 불변. L2 통보 묶음(0052~0084) 합류.
- **다음**: s3 — 역할 관리 grid + 버튼 컬럼 필드타입 신설 + 계정 선택 팝업 + 권한 모달(s1) 버튼 연결.
- **데모 시각 스모크(s3 후 일괄)**: /accounts → 좌 계정 그리드(검색·정렬·페이징)·계정 선택 → 우 소속 도메인 1줄·하단 버튼(활성/비활성/잠금/비번/역할) 동작·우상단 [계정 추가] 모달.
- **후속(관찰)**: 마스터 그리드 권한레벨·상태가 코드값 원문(normal/active) 표시 — 한국어 라벨화는 후속(코드그룹 code-combo).

## 2026-06-13 · vben UI/UX 이식 s1 — tokens.css HSL 전환 + 다크 토큰 + @theme hsl() 매핑 (ADR 0076)

- **무엇을**: 디자인 토큰 단일 출처(`packages/web/src/styles/tokens.css`)를 동적 테마·다크의 토대로 전환.
  **① 색 포맷 HEX→HSL 채널**(28 토큰 전부·`H S% L%`·hsl() 래퍼 없이 — 알파 합성·1색 파생·런타임 주입 대비).
  **② @theme inline `hsl(var(--x))` 래핑**(유틸리티 이름 bg-primary·text-muted-foreground 등 전부 보존·알파 변형 /90 동작). **③ 기본 primary `212 100% 45%`**(vben default·기존 #2563eb 대체)·ring=primary·primary-hover 파생. **④ `.dark` 블록 신설**(28 토큰 다크값 — 변수 오버라이드 방식이라 화면은 의미 토큰만 쓰고 `<html>.dark` 가 변수만 덮으면 전 화면 전환)+**`@custom-variant dark (&:is(.dark *))`**(`dark:` 유틸 활성). 중립 그레이는 shadcn zinc(hue 240) HSL 변환 유지.
- **검증결과**: build ✓ · test **280** ✓ · test:it **223** ✓ · depcruise ✓(위반0·87+백엔드) · dist ✓ · **demo:check(next build) ✓**(클린 `.next` 8/8 페이지·CSS "Compiled successfully"). 백엔드 파리티 불변(CSS 변경=백엔드 무영향). **격리 증명**: 첫 빌드의 `/accounts` "Cannot find module" 은 직전 세션 stale `.next` 캐시였음(baseline·내 변경 둘 다 클린 빌드 시 통과). **死메타 점검**: `.dark` 토큰 정의 완료·런타임 토글은 s2 엔진 — 수동 `.dark` 클래스로 즉시 전환 검증 가능(토대 슬라이스·s2 가 바로 이음). **화면 미확인**(§5.2 — 코드 게이트 통과·브라우저 시각 검증은 사용자).
- **계약(§8.3)**: tokens.css(web 단일 출처) 값/포맷(HEX→HSL)·기본 primary 변경+다크 토큰 추가. **유틸 이름 보존이라 소비 화면 0 변경**(bg-primary 등 동일). L2 통보 묶음(0076~0079+tokens) 합류 — 실제 발송 사용자 지시 후.
- **다음**: `/next` s2 — 동적 테마 엔진(프리퍼런스 스토어·1색→11단계 파생[theme-colors+@ctrl/tinycolor]·setProperty 런타임 주입·light/dark/auto·14 프리셋). 의존성 2 추가(ADR 0076·정당화 완료).
- **데모 시각 스모크(사용자)**: `<html>` 에 `class="dark"` 수동 부여 시 전 화면(셸·그리드·팝오버) 다크 전환·라이트 primary 가 vben 블루(212 100% 45%)로 또렷한지 확인.

## 2026-06-13 · vben UI/UX 전면 이식 — s0 전수 매핑(설계·코드 0) (ADR 0076·0077·0078·0079·스펙 2026-06-13-vben-uiux-port)

- **무엇을**: vben(vue-vben-admin·Vue3·로컬)의 전 UI/UX 를 metaframe(React/Next+shadcn)으로 충실 이식하기 위한
  s0 전수 매핑 + 갭 + 슬라이스 계획을 스펙·ADR 로 고정(코드 0). **모양·치수·트랜지션은 vben 그대로·데이터는
  도메인 중립(§8.1)**. **① 7영역 병렬 실측 전수 매핑**(vben 소스 직접): 동적테마(HSL 채널·14 프리셋 primary
  값·theme-colors+@ctrl/tinycolor 11단계 파생·setProperty 주입·light/dark/auto·프리퍼런스 스토어)·레이아웃
  (사이드바 224/60·hover/드래그 150ms·헤더 50px 4모드·반응형 md768·7 레이아웃모드)·탭바(chrome 38px gap7·
  SortableJS 드래그·9 컨텍스트 메뉴·휠 스크롤·고정탭·Vue KeepAlive 캐시)·애니메이션(tw-animate-css·모달
  fade+zoom95+slide 500/300·팝오버 cubic-bezier(0.16,1,0.3,1)·duration/easing 전부)·컴포넌트(vben 138개·
  base 갭 19종+커스텀 14+컴포저블)·대시보드/차트(ECharts v6·5 series·통계카드·workbench)·셸 위젯(⌘K·알림·
  전체화면·테마/언어 토글·프리퍼런스 드로어 전 컨트롤·잠금화면·back-top). **② 갭 분석**(metaframe ui/16·
  토큰 HEX·다크/탭바/차트/동적테마 없음). **③ 슬라이스 s1~s9**(토큰HSL→테마엔진→드로어→레이아웃→탭바→
  인터랙션→컴포넌트→차트→셸위젯)·각 게이트(死메타0·도메인 중립). **④ ADR 4건**: 0076 동적테마+HSL 토큰+
  다크(디자인 시스템 v2)·0077 다중탭바+keep-alive React 전략(★스파이크 후 고정)·0078 ECharts 차트(중립
  데모)·0079 마이크로 인터랙션(tw-animate-css). **⑤ CLAUDE.md §7.1 다크·애니 YAGNI 보류 해제**.
- **검증결과**: 코드 0(설계 전용). 문서만 — 스펙 1·ADR 4·OVERVIEW(ADR 인덱스 4행+스펙 인덱스+최신 줄)·
  STATUS(다음 후보+마지막 갱신)·PROGRESS·CLAUDE.md §7.1. 완료 게이트(build/test 등)는 구현 슬라이스(/next)에서.
- **계약(§8.3)**: tokens.css(web 디자인 토큰 단일출처) 값/포맷(HEX→HSL)·기본 테마값 변경+다크 토큰 추가
  →L2 통보(ADR 0076 호환절차·유틸 이름 보존이라 소비 화면 0 변경·엔진 opt-in 파리티). 나머지(테마 엔진·
  탭바·차트·base 컴포넌트 19·셸 위젯)=순수 additive. L2 통보 묶음(0076~0079+tokens)=실제 발송 사용자 지시 후.
- **다음**: `/next` 로 s1(토큰 HSL+다크 토큰+@theme 매핑) 구현 착수. 슬라이스별 구현→게이트→커밋·push 자율 연속.
- **스파이크 보류(구현 시 실측)**: 탭바 keep-alive React/Next 전략(s5·최대 리스크)·theme-colors 파생 정확도
  (s2)·RSC 경계(s2 엔진·s8 차트 클라 전용)·Tailwind v4 @theme hsl() 래핑 호환(s1).

## 2026-06-13 · 계정·역할·권한 화면 s3+s4 — account-admin 분리(계정/역할) + 데이터 화면 버튼 강제 + 데모 시드/DB통일 (ADR 0074·0075·0073)

- **무엇을**: 화면 분리 + 데모 정합(s3·s4 통합 — 라우트·시드 동시 갱신으로 깨진 중간상태 회피).
  **① 데이터 화면 버튼 실강제(L1·0073)**: screen-sync `DEFAULT_BUTTONS` 에 `permissionAction`(행추가→create·
  저장→update·삭제→delete) 부여 — 빌더 생성 포함 모든 데이터 화면이 `{entity}:{action}` 없으면 버튼이 화면
  메타에서 제거된다(CrudPermissionGuard 와 이중·death메타0). **② account-admin 폐기 → 계정 관리(`/accounts`)·
  역할 관리(`/roles`) 두 화면**: 맨 table 폐기·**GridChrome 재사용**(검색·정렬·페이징·3상태). 계정 화면=
  **다중선택+하단 액션바**(활성/비활성/잠금해제 일괄·비번/수정·역할 단건 모달)+super 도메인 구역(전환·생성·
  운영자 지정), 역할 화면=역할 그리드+행 선택→[권한 설정] 모달+역할 생성 모달. 데모 클라 쿼리 훅
  `useClientGrid`+`textColumn`/`textFilter`. 모달은 /roles 로 이동. **③ 데모 시드**: 메뉴 accounts·roles 분리·
  `/account-admin` RETIRED. **④ I-49 데모 DB 통일(0075)**: `demo-env.ts`(DB_NAME ??= metaframe_demo·main·seed
  최초 import)로 메타 DataSource·L1 동적 store 가 한 DB 로 수렴(L1 비침투).
- **검증결과**: build·test 280·test:it **223**(screen-sync permissionAction 파리티 — 기존 it 불변)·depcruise
  (255+87 위반0)·dist·web .mjs 62·demo:check(next build green — /accounts·/roles 빌드·/account-admin 제거).
  **死메타0**: 데이터 화면에서 역할이 entity:update 없으면 저장 버튼이 서버 응답에서 사라짐(s1 it 가 증명한
  메커니즘을 L1 기본 버튼에 적용). 도메인 중립(L1 코드/이름 0·계정 컬럼=users 스키마). 화면 시각검증=데모 몫.
- **데모 스모크(fresh seed·사용자)**: dropdb/createdb metaframe_demo + GRANT → `npm run demo:seed` →
  demo:service+demo:web → http://localhost:4001. ① admin/super 로그인 → 사이드바에 계정 관리·역할 관리 분리 확인
  ② 계정 그리드 다중선택→하단 액션바 일괄 활성/비활성 ③ 역할 관리→viewer 역할 [권한 설정]→sample_doc 조회 켜고
  생성/수정/삭제 토글 ④ viewer/viewer1234 로그인 → 권한 준 화면만 보이고, update 끈 화면은 저장 버튼이 사라짐
  (death메타0)·조회 끈 메뉴는 사이드바에서 사라짐 ⑤ 메뉴·/data 데이터가 한 DB(metaframe_demo)에서 일관.

## 2026-06-13 · 계정·역할·권한 화면 s2 — 권한 모달을 모든 SCREEN 메뉴 × 조회/생성/수정/삭제로 확장 (ADR 0073)

- **무엇을**: 권한 모달을 메뉴 단위 권한 모델로 전환. **① 순수 헬퍼(packages/web `menu-entity.ts`)**:
  `menuPermissionBase`(데이터→entity·시스템 SCREEN→name·그룹→null·웹측 단일 출처)·`collectPermissionScreens`
  (트리에서 **모든 SCREEN 메뉴** 평탄화 — 기존 collectScreenMenus 는 데이터 화면만·신규는 시스템/커스텀 포함·
  base/isData/authority/depth). **② 클라(`tenant-admin-client.ts`)**: `addMenuAuthority`·`removeMenuAuthority`
  (s1 `/admin/menus/:id/authority` 토글). **③ 모달 재작성(데모)**: 좌 전체 메뉴 트리·우 선택 서브트리의 모든
  SCREEN × **조회·생성·수정·삭제** 격자. **조회=authority 토글(가시성 단일 출처)** — 데이터 화면은 `{base}:read`
  동반 부여/회수·**조회 끄면 같은 행 CUD 비활성**(상위 게이트). 생성·수정·삭제=`{base}:{action}` 부여/회수
  (낙관적·실패 롤백·canGrant 위임 경계). 기존 "강제 예정" 배지·CRUD만 격자·하단 버튼키 섹션 폐기(시스템 CUD
  실강제로 불필요). 메시지 컬럼 라벨 조회/생성/수정/삭제+read 게이트 힌트.
- **검증결과**: web .mjs **62**(+2·menuPermissionBase·collectPermissionScreens)·depcruise(위반0)·demo:check
  (next build green — 클라/서버 경계·noUnusedLocals 통과)·unit 280(백엔드 무변경·test:it/dist/build s1 그대로).
  s2 변경=web/demo only(백엔드 0). 계약: packages/web 순수 헬퍼·클라 함수 additive(§8.3). 화면 시각검증=데모 몫.
- **다음 할 일**: s3(계정/역할 화면 분리·GridChrome 다중선택·모달을 /roles 로 이동) → s4(데모 시드/리셋·death-meta 표본).

## 2026-06-13 · 계정·역할·권한 화면 s1 — 메뉴 가시성 토글 API + 버튼 action 서버 필터(시스템 CUD 실강제) + I-49 (ADR 0073 보강·0074·0075)

- **무엇을**: 메뉴 단위 권한 모델의 백엔드 엔진. **① I-49(ADR 0075)**: `data-source-options.ts`·`test/it-db-name.ts`
  기본 DB명 `ecommerce_copilot`→`metaframe`(L1 중립·§8.1). **② 메뉴 가시성(read) 토글 API**: platform
  `ManagePlatformUseCase.add/removeMenuAuthorityRole`(authority 배열 read-modify-write·멱등·캐시 무효화·테넌트
  스코프) + auth `MenuAuthorityController`(`POST·DELETE /admin/menus/:id/authority`·@RequireAdmin·타도메인 404).
  auth→platform 은 `application/port/in` 공개 포트로만(depcruise 통과). **③ 버튼 action 권한 실강제(I-50 해소·
  ADR 0073 보강)**: 버튼 메타 `permissionAction`(create|update|delete|null) 명시 필드(+`menu_buttons.permission_action`
  컬럼) 신설 → auth 순수 `menu-permission.ts`(`menuPermissionBase`·`requiredButtonKey`)가 `{베이스}:{동작}` 로
  환원 → `ScreenMetaAuthorityInterceptor`(기존 buttons.auth 필터)를 마스터 버튼 action 기반으로 발전해 권한 없는
  버튼을 화면 메타 응답에서 제거(우회 불가·이름/동작키 추론 금지). 데이터=버튼 제거+CrudPermissionGuard 이중.
- **검증결과**: build·**test 280**·**test:it 223**(메뉴 가시성 토글·@admin 게이트·타도메인 404·시스템/데이터
  화면 버튼 action 강제·super/admin 단락=escalation 0·기존 crud 파리티 — 신규 `menu-permission.int-spec.ts`)·
  depcruise(255모듈 위반0)·dist 실재·demo:check(next build green·s1 web 무변경) 전부 green. **死메타0 증명**:
  역할에서 `{base}:update` 회수 시 그 화면 update 버튼이 서버 응답에서 실제로 사라짐(it). 도메인 중립(L1 코드/이름 0).
  계약: 전부 비파괴 additive(permissionAction 옵셔널·기본 null·기존 시드/응답 형상 불변). 화면 시각검증은 s2~s3 데모 몫.
- **다음 할 일**: s2(web 권한 모달 — 모든 SCREEN 메뉴×조회/생성/수정/삭제·read=authority 토글·CUD role_permission·
  permissionAction 반영) → s3(계정/역할 화면 분리·GridChrome 다중선택) → s4(데모 시드/리셋·death-meta 표본).

## 2026-06-12 · 통합 계정 관리 + 파일 업로드 UI/UX 전면 수정 (4슬라이스 자율·ADR 0071·0069후속·0057§6.2·0072)

- **무엇을**: 두 화면의 UI/UX 전면 손질 + 파일 업로드 미구현분 완성. **[s1 공통 컴포넌트(ADR 0071)]** `ui/`에
  없던 **Card**(Header/Title/Description/Content/Footer)·**Label**(native·radix-label 미도입·의존성 0·§3.20)를
  shadcn 표준으로 신설(토큰만 참조·공개 표면 additive). **[s2 account-admin 재설계(ADR 0069 후속)]** 섹션 맨
  나열 폐기→전체 Card 시스템(계정·운영·도메인·역할·권한). 모든 폼 입력 **Label+Input 쌍**, native `<select>` 4종
  →공용 **Select** 통일(역할 부여는 리마운트 키로 placeholder 복귀), 계정 그리드 **정렬 가능 컬럼**(아이디·이름)·
  또렷한 선택 하이라이트(blue 틴트+inset ring·§7.3)·역할 칩 blue 틴트. 권한 모달=더 큰 크기(max-w-4xl)·격자 헤더
  sticky·로딩 스피너·트리 카드 배경. **동작·백엔드 API 불변(순수 재구성·死메타0)**. **[s3 파일 업로드(ADR 0057
  §6.2)]** 값 있는 file 셀에 **[변경]+[삭제]** 버튼(삭제=셀 값 비우기·temp 는 서버 GC 회수·undo 안전)·**비이미지
  MIME별 lucide 아이콘** 단일 출처(`file-icon.tsx`·`fileCategory` 순수·표시/편집 공유·§3.5)·**썸네일 32→40px**·
  envelope **+sizeBytes? 옵셔널**로 인간친화 크기(2.3 MB)·버튼 또렷(변경=primary·삭제=destructive 테두리). 계약
  비파괴 additive(옵셔널 확장·옛 envelope 호환·paste/validate/표시/POST 흐름·상태 3종 불변). **[s4 데모 표본(ADR
  0072)]** 공개 시드 헬퍼 **`seedEntities`**(7종째·정의·컬럼 upsert+DDL 게이트로 실 테이블 생성+화면 sync·멱등·
  use case 캡슐화로 토큰 노출 0) 신설 + seed-demo 에 `sample_doc`(도메인 중립·title·**attachment[file]**·memo) 표본
  +CRUD 권한 자동 시드. fresh seed 로 파일 업로드 UX 를 빌더 없이 바로 검증 가능.
- **검증**: 완료 게이트 전종 green — ① build · ② test **265**(불변) · ③ test:it **217**(불변·파리티) · ④ depcruise
  0(251+79) · ⑤ dist 실재 · ⑥ web .mjs **60**(기존 57 + file-envelope sizeBytes·humanFileSize·fileCategory 3) ·
  ⑦ demo:check(next build) green. **死메타 0 실증**: 실제 demo:seed 로 `sample_doc` 테이블 생성(attachment=**text**
  =file colType)·화면 메뉴(`/settings/sample_doc`)·CRUD 권한 4종 확인, 재실행 멱등("DDL 변경 없음"). 삭제·아이콘·
  크기·정렬·Select 통일 전부 실 동작. **★데모 동적 데이터 DB 는 `DB_NAME` 환경변수 해석**(현 환경=`ecommerce_copilot`·
  메타/데이터 동일 DB)·메뉴 행 create-only(I-46)라 시각 검증은 **fresh seed 후**. **화면(브라우저) 미확인** — 시각
  검증은 사용자(§5.2).
- **데모 스모크(사용자 — fresh seed)**: ① 계정 관리: 카드 레이아웃·Label 폼·정렬 컬럼·선택 하이라이트·권한 모달
  (더 큰·sticky 헤더)·공용 Select 드롭다운 ② `/settings/sample_doc` 화면: 빈 file 셀 클릭→업로드→썸네일/값셀
  미리보기(이미지=썸네일·비이미지=아이콘+이름+크기)·[변경]/[삭제]·삭제=빈 셀.
- **다음 할 일**: 데모 시각 스모크(사용자). 후속 후보: 로드맵 순서대로 폼/입력 엔진 또는 쿼리 화면 노출. **L2
  통보**: Card/Label(0071)·account-admin 재설계(데모 화면·계약 아님)·파일 업로드 §6.2(0055~0057 묶음 합류·삭제·
  타입 아이콘=파일 업로드 묶음 완성)·seedEntities(0072 시드 헬퍼 7종째)·전부 비파괴 additive(발송은 사용자 지시 후).

## 2026-06-12 · 버그·즉시수정 — account-admin 500(클라/서버 경계 위반·가짜 green) + 게이트 보강 (I-48)

- **무엇을**: 데모 web `/account-admin` 500(+공유 청크 오염으로 `/`·`/dashboard`·`/settings/menus` 동반 500). **원인(실측)**: `role-permission-modal.tsx`(`'use client'`) 12행이 `lib/api` 의 `getMenuTree`(→`serverFetch`→`next/headers`, RSC 전용)를 **값으로** import → api.ts 모듈 전체가 클라 번들에 끌려와 `next/headers` 에서 터짐. 전수 확인: 다른 'use client' 파일은 전부 `import type`(런타임 0)·런타임 오용은 이 한 곳뿐(grid-screen 의 `getGridPage` 값 import 은 'use client' 아님=서버 컴포넌트라 안전). **수정**: ① 클라 안전 `getMenuTreeClient()`(apiFetch 기반 GET /api/menus)를 `tenant-admin-client.ts` 신설·`MenuNode` 는 `import type` 재사용 ② 모달을 `import type { MenuNode }` + `getMenuTreeClient` 로 교체(api.ts 값 import 0). **게이트 보강(재발 방지)**: `demo:check` 의 web 검증을 `tsc --noEmit` → **`next build`**(타입체크+클라/서버 경계+컴파일 슈퍼셋)로 교체·`demo:build` 스크립트 신설.
- **검증**: 완료 게이트 전종 green — ① build · ② test **265** · ③ test:it **217** · ④ depcruise 0(251+75) · ⑤ dist 실재 · ⑥ **새 demo:check(next build) green**. **★게이트 효력 경험 증명**: 나쁜 import 로 되돌리면 `next build` 가 `"importing a component that needs next/headers..."` 로 실패, 수정본은 통과(account-admin 동적 ƒ 컴파일). 데모 화면 복구(/account-admin·/·/dashboard·/settings/menus 200)는 사용자/코디네이터 hot reload 확인 몫(§5.2).
- **다음 할 일**: 데모 시각 스모크(사용자). 로드맵 순서대로 폼/입력 엔진 또는 쿼리 화면 노출(join/집계 HTTP+화면).

## 2026-06-12 · 통합 계정 관리 구현 — 권한레벨·escalation·super 전역 스코프 + 통합 화면 + 권한 모달 + 데모 정합 (s1~s4 자율·ADR 0068·0069·0070)

- **무엇을**: 설계(0068·0069·0070)를 4슬라이스로 구현. **[s1 백엔드·보안]** `AccountLevel`(normal/admin/super)=플래그 순수 매핑(`levelOf`/`flagsForLevel`·새 컬럼 0)·저장소 +cross-domain 목록/플래그 변경/비번 해시/잠금 해제(전부 별도 메서드로 테넌트 스코프 격리)·`ManageSuperAccounts`(super 전역 목록·★레벨 변경 super 독점[자기강등 400·타도메인 404]·grants 무효화)·admin 목록 **super 숨김**·비번 리셋/잠금 해제. `GET /super/accounts`·`POST /super/accounts/:id/level`·`POST /admin/accounts/:id/password`·`:id/unlock`. **[s2 web·통합 화면]** domain-admin·super-console 라우트 폐기→`account-admin` 1화면(좌 계정 그리드[검색·레벨/도메인 필터]·우 운영 패널[레벨 변경(super)·활성/잠금/비번·역할 매핑]·super 도메인 구역[생성·운영자 지정·전환 흡수])·`account-level.ts`(web)·`tenant-admin-client` +5함수·`myAuthority` +isSuper. **[s3 web·권한 모달]** `menu-entity.ts`(`entityOfMenu`/`collectScreenMenus`/`menuCrudKey` — 메뉴↔권한키 단일 환원)·`RolePermissionModal`(좌 메뉴 트리·우 서브트리 화면×CRUD+버튼 격자)·0066 인라인 매트릭스를 menus 권위 모달로 발전. **[s4 데모 정합·I-46]** 일반 사용자(viewer/viewer1234)+빈 'viewer' 역할 시드(권한 효과 시각 검증 대상)·super 시드 isAdmin:true(super⊃admin·admin 영역 진입)·데모 메뉴 account-admin 통합(옛 path retire). **★자결정**: 샘플 데이터 화면은 데모 철학(빌더 생성 루프가 스모크 대상)상 시드 안 하고 빌더 스모크로 안내(데이터 화면은 viewer 가 빌더로 만든 뒤 권한 모달에서 CRUD 부여→권한 효과 확인).
- **검증**: 완료 게이트 전종 green — ① build · ② test **265**(기존 261 + account-level 4) · ③ test:it **217**(★기존 209 파리티 불변 + super-accounts 8: 전역 목록·필터·레벨 200/400/404·★admin super영역 403[escalation 0]·super 숨김·비번 리셋·잠금 해제) · ④ depcruise 0(251+75) · ⑤ dist 실재 · ⑥ web .mjs **57**(기존 52 + account-level 2·menu-entity 3) · ⑦ demo:check green. **死메타 0**: 권한레벨·전역 목록·super 숨김·비번/잠금·메뉴×CRUD 토글 전부 실 HTTP/실 동작(설정칸만 아님). **★escalation 0 실측**(admin 이 super 영역·레벨 변경 403). **화면(브라우저) 미확인** — 통합 화면 좌/우·운영 패널·도메인 전환·권한 모달은 데모 시각 검증(§5.2·사용자·fresh seed).
- **데모 스모크(사용자 — fresh seed[dropdb/createdb+GRANT]·super/super1234·dadmin/dadmin1234·viewer/viewer1234)**: ① super 로그인→계정 관리에 전 도메인 계정(도메인·레벨 동반)·검색/레벨/도메인 필터·도메인 구역(생성·전환·운영자 지정) ② 계정 선택→레벨 변경(viewer→admin)·활성/잠금/비번·역할 매핑 ③ super 가 자기 레벨 변경 시도→막힘 ④ dadmin 로그인→자기 도메인 계정만(super 안 보임)·도메인 구역 없음 ⑤ 역할 [권한 설정]→모달(메뉴 트리·화면×CRUD·버튼) ⑥ 빌더로 sample 엔티티 생성→권한 모달에 그 화면 행 등장→viewer 역할에 read 만 부여→viewer 로그인→그 화면 읽기만·생성/수정/삭제 막힘(권한 효과 시각 확인).
- **다음 할 일**: 데모 시각 스모크(사용자). 후속 후보: 로드맵 순서대로 **폼/입력 엔진** 또는 쿼리 화면 노출(join/집계 HTTP+화면). **L2 통보: 인증+멀티테넌트 묶음(0052~0070) 합류**(도메인 중립·전부 비파괴 additive·★admin 목록 super 숨김만 응답 축소[escalation 차단]·발송은 사용자 지시 후).

## 2026-06-12 · 통합 계정 관리 설계 — domain-admin 폐기·super-console 흡수 + I-46 진단 (/design·코드 0·ADR 0068·0069·0070)

- **무엇을**: 스펙 `2026-06-12-unified-account-management` + ADR 0068(계정 권한레벨·escalation·super 전역 스코프)·0069(통합 화면·domain-admin 폐기)·0070(역할 권한 모달 메뉴×CRUD). **[진단(실측·기존 게이트+코드 정독)]** I-46 의 #1·#2 를 시드 공백 vs 死메타로 분리: **#1**("계정/버튼 권한 안 먹음")=死메타 아님 — `CrudPermissionGuard`(0065)·`buttons.auth` 필터가 정의 엔티티/일반역할에 실제 403/숨김(crud-permission 209·auth-rbac 159 it 실측). 데모는 ①데이터 그리드 엔티티 미시드 ②로그인 계정 전원 플래그(전권한 단락) ③일반역할 사용자 0 → **권한이 먹는 장면을 볼 시나리오 자체가 데모에 없던 것**(검증 공백). **#2**("super 도메인 진입 안 됨")=전환 코드 동작(super-active-domain 183 it·미들웨어 `isSuper && activeDomainId` 분기)·새 도메인(acme/globex) 메뉴·계정 0 이라 빈 깡통 + super 도 데이터는 활성 도메인 1곳 스코프라 **cross-domain 계정 목록 미구현**(제품요구 갭). 코드 정독 확정: `createAccount`=plain만·`updateAccount`=name/status만 → **권한레벨 설정 API 부재**, `users` 스키마=loginID·이름·플래그·상태(**이메일·언어 없음=L1 중립 확인**). **[설계 자결정]** ① 권한레벨 `normal/admin/super`=플래그 순수 매핑(새 컬럼 0). ② ★레벨 변경 **super 독점**(escalation 0 단일규칙·자기강등 400·타도메인 404·기각: admin 자기복제·플래그 위임판정 복잡). ③ super `GET /super/accounts` cross-domain(명시 별도 저장소 메서드로 누수 차단)·admin 목록 super 숨김(동작 변경·it 갱신). ④ domain-admin·super-console → `account-admin` 1화면(좌 계정 그리드·우 도메인·역할 권한 모달). ⑤ 역할 권한 모달=menus 권위 메뉴 트리×CRUD(`entityOfMenu` 단일 환원·0066 발전). 추가 it 스파이크는 동어반복이라 생략(escalation·전역 격리는 신규 경로라 s1 보안 it 로 증명).
- **검증**: 문서 게이트 — 코드 0(스펙·ADR·OVERVIEW·STATUS·PROGRESS 문서만)·기존 build/test/test:it/depcruise/dist 불변. 화면 무관(설계).
- **다음 할 일**: `/next` s1(백엔드 — 권한레벨 헬퍼·super 전역 목록·레벨 변경[super 독점·escalation·자기강등·타도메인]·admin super 숨김·비번/잠금 + 보안 it) → s2(통합 화면) → s3(권한 모달) → s4(데모 시드 I-46). **계약**: 전부 비파괴 additive(super 숨김만 응답 축소). L2 통보=인증+멀티테넌트 묶음(0052~0070) 합류(사용자 지시 후).

## 2026-06-12 · 그리드 가로 스크롤 보존 + file 편집 셀 미리보기·자동오픈 분기 (/next 야간 자율·web UX 2건·ADR 0067·0057 §6)

- **무엇을**: web 그리드 UX 2건 한 사이클(둘 다 web·데모 검증 묶음). **[PART 1·가로 스크롤 보존(§7.0 B 결함)]** 실측(추측 금지): 정렬=nuqs URL sort→shallow:false RSC 재조회→새 `rows` 배열→`GridChrome` 이 rows 참조 WeakMap 으로 시드 키 발급→`DraftGrid key={seedKey-discardSeq}` 가 새 키라 **`GridShell` 스크롤 컨테이너 통째 리마운트**(리렌더 아님)→scrollLeft 0. 리마운트라 인스턴스 내 ref 로는 못 이음. 해결: `grid-shell.tsx` **모듈 스코프 Map 저장소**(in-memory·세션 한정)+`scrollKey?`/`scrollPageKey?` 옵셔널 props — onScroll 저장→마운트 useLayoutEffect 복원. **키 분리(데이터 주도·분기 0)**: 가로=`scrollKey`(그리드 식별·정렬/검색/페이지 무관 유지), 세로=`scrollKey::page`(같은 페이지 유지·페이지 변경=새 키라 맨 위). 식별 키=마스터 `resourceUrl`·상세 `detail:{searchUrl}`(드래프트 빌더는 리마운트 없어 미지정). 배선: GridShell←DraftGrid←GridChrome(scrollPageKey={page})←ServerGridControls/master-detail. **[PART 2·file 편집 셀 미리보기 + 자동오픈 분기]** ① 편집 셀 미리보기: `FileUploadCell` 이 envelope 보유 시 이미지=썸네일·그 외=파일명 + [변경] 버튼(텍스트만 보이던 것 보정). 표시 셀과 **단일 썸네일 컴포넌트 공유** — def-private `thumbnail` 헬퍼를 공통 `GridThumbnail`(onError 폴백 아이콘+안내·테두리·radius §7.3)로 추출(중복 0·§3.5·image/file 표시 셀도 동일 적용=순수 개선). ② **자동오픈 분기(핵심)**: `autoFocusOpen`(=picker)을 file 셀 안에서 **빈 값일 때만**으로 가름 — 빈 셀=파일창 자동 오픈(§7.5)·값 있으면 자동 오픈 금지→미리보기 먼저·[변경] 눌러야만 파일창(실수 덮어쓰기 방지·사용자 명시). 깨진 값도 "값 있음"으로 보아 자동 오픈 안 함. ③ 팝업 보장: [파일 선택]/[변경] onClick=openDialog 직접 제스처(자동 오픈 막혀도 클릭=반드시 열림). ④ `messages.grid.upload` +`change`·`imageError`(단일 출처). **★계약 불변**: envelope 형상·paste·validate·표시 render·POST /files 흐름·상태 3종 전부 불변(순수 편집 UX).
- **검증**: 완료 게이트 전종 green — ① build · ② test **261**(불변·backend 무변경) · ③ test:it **209**(불변) · ④ depcruise 0(246+72) · ⑤ dist 실재 · web .mjs **52**(불변·신규 동작은 DOM 컴포넌트라 .mjs 비대상·file-envelope 계약 52 green 으로 파리티) · demo:check(service+web tsc) green. **死메타 0**: 스크롤 보존·미리보기·자동오픈 분기 모두 실 런타임 동작(설정칸만 아님) — 단 화면 본질이라 데모 시각 검증 필요. **화면(브라우저) 미확인** — 코드 게이트 통과 + 화면 미확인(§5.2·이 repo 소비 앱 없음).
- **데모 스모크(사용자)**: **PART1**: 서버 그리드 가로 스크롤 후 컬럼 정렬→**스크롤 유지**·편집/범위선택/복붙/undo 정상·페이지 변경=가로 유지·세로 top·틀고정 정합. **PART2**(file 컬럼 표본): ① 빈 셀 편집→파일창 자동→업로드→썸네일 ② 같은 셀 재편집→**미리보기 표시·자동 팝업 안 뜸** ③ [변경]→파일창→교체→새 썸네일 ④ 비이미지=파일명+[변경]·깨진 이미지=폴백 아이콘.
- **다음 할 일**: 데모 시각 스모크(사용자·스크롤 보존·file 편집 미리보기). 후속 후보: 로드맵 순서대로 **폼/입력 엔진**(formEditor·formValidator·refUrl 소생·I-43 합류) 또는 쿼리 화면 노출(join/집계 HTTP+화면). **L2 통보: 0067(스크롤 보존)·0057 §6(file 편집 미리보기) 합류** — 둘 다 비파괴 additive(공개 컴포넌트 옵셔널 props·소비측 코드 0)·발송은 사용자 지시 후.

## 2026-06-12 · admin 위임 면제(0060 개정) + 화면·버튼 CRUD 권한 매트릭스 구현 (/next 야간 자율·받아쓰기·ADR 0060 개정·0065·0066)

- **무엇을**: 받아쓰기 3파트. **[A·admin 위임 면제(★의도적 동작 변경·0060 §④ 개정)]** `permissionsBeyondGrants(grants,keys,flags?)` 에 flags 추가 — super/admin 은 `hasPermission` 단락으로 초과분 0(전 권한 위임)·미전달=보유 권한만(파리티). 위임 service 가 `principal`(flags)을 넘겨 `grantPermissionToRole`·`assignRole` 에서 super·admin 둘 다 면제(`!principal.isSuper` 분기 제거). ★일반(비플래그) 위임자 경계는 그대로(0060 핵심·escalation 0·격리 불변 0064). 위임 it 의도 갱신: 플래그 위임자 초과 부여 200·일반 위임자 여전히 403(면제 비누출 증명·use case 레벨)·타 도메인 admin·일반 모두 404·S4b HTTP 도 admin 면제로 갱신(/admin 은 is_admin 게이트라 비플래그 진입 불가). **[B·CRUD 백엔드(ADR 0065 s1)]** 권한 키 `{entity}:{action}` 순수 헬퍼(`crudPermissionKey/Keys/Name`·`CRUD_ACTIONS`·라우트→동작 `crudRequirementsFor`). 자동 시드: `CrudPermissionProvisioner` 확장 포트(shared·PlatformModule 싱글턴·AuthModule 이 `AuthCrudPermissionProvisioner` 등록·미도입 no-op)를 **`ManageEntityDefs.saveEntities` created 훅**에 건다(★등록[registerDef] 아닌 *생성* 경로 — 기존 직접 repo+applyDdl 엔티티는 미시드라 파리티 보존·auth-rbac 행-scope it 깨짐 실측 후 이 위치로 확정). `CrudPermissionGuard`(APP_GUARD): /data 라우트→동작 매핑 `hasPermission` 403·★opt-in(정의된 키만 강제·`definedPermissionKeys()` 테넌트 캐시[permkeys 키·invalidateAll 동시 무효화]·super/admin 단락). `GET /admin/roles/:id/permissions`(@RequireAdmin). **[C·CRUD web(ADR 0066 s2)]** 순수 모델 `crud-matrix.ts`(권한 키→화면×CRUD 격자/버튼 격자·데이터 소스=listPermissions 파생·신설 API 0)·도메인 관리 화면에 좌(역할)/우(화면×CRUD + 버튼) 격자·낙관적 토글 grant/revoke(실패 롤백+토스트)·3상태·`canGrant=full||보유`(전권한 면제 반영·서버 최종)·`rolePermissions`/`myAuthority` 클라이언트 추가·데모 시드 `provisionForEntity('sample_report')`.
- **검증**: 완료 게이트 전종 green — ① build · ② test **260**(기존 250 + 헬퍼 단위: grants flags 1·crud-permission 9) · ③ test:it **209**(★기존 200 파리티 불변 + 위임 재구성 net +3[A·플래그 면제+일반 경계 보강]=203 + crud 6: 자동시드 멱등·opt-in 파리티[미정의 무가드 GET 200]·정의 엔티티 일반역할 403·동작별[read 부여 GET 200·create 미부여 POST 403]·super 단락·역할 권한 조회) · ④ depcruise 0(246+72) · ⑤ dist 실재 · web .mjs **52**(+6 crud-matrix) · demo:check(service+web tsc) green. **死메타 0**: CRUD 가드·자동 시드·매트릭스 데이터 소스(정의된 키 파생)를 실 HTTP/순수로 실측 — 설정칸만 0 아님. **화면(브라우저) 미확인** — 권한 매트릭스 격자·토글·위임 비활성·위임 면제 UI 는 데모 시각 검증(§5.2·사용자 아침). ★위임 it 기대값만 의도 변경(PART A)·그 외 파리티 불변.
- **데모 스모크(사용자 — fresh seed·dadmin/dadmin1234)**: ① /domain-admin 하단 권한 매트릭스: 역할 선택→화면(sample_report)×C·R·U·D 격자 + 버튼/기타 격자 체크 상태 로드 ② 체크 토글→즉시 반영(부여/회수)·실패 롤백 ③ admin 은 전 권한이라 전부 활성(체크 가능) ④ admin 이 자기 도메인 역할에 못 가진 권한도 부여 가능(위임 면제) ⑤ 일반 사용자는 /domain-admin 403.
- **다음 할 일**: 데모 시각 스모크(사용자·매트릭스·위임 면제). 후속 후보: 매트릭스 화면 행을 entity_defs/menus 권위로 확장(현재 정의된 키 파생)·버튼 행을 menu_buttons.auth 권위로·CRUD 가드 화면 가시성 연계. **L2 통보: 인증+멀티테넌트 묶음(0052~0066) 합류**(도메인 중립·전부 비파괴 additive·★0060 개정[admin 위임 면제]은 동작 변경이나 /admin=is_admin 게이트라 라이브 영향=admin 전 권한 위임 허용·발송은 사용자 지시 후).

## 2026-06-12 · 화면·버튼 CRUD 권한 매트릭스 설계 — 권한 키·CRUD 가드·매트릭스 UI (/design·코드 0·ADR 0065·0066)

- **무엇을**: 스펙 `2026-06-12-screen-crud-permissions` + ADR 0065(권한 키·CRUD 가드)·0066(매트릭스 UI). ① **권한 키 `자원:동작`** — 엔티티(화면)당 `{entity}:read/create/update/delete` 4종·명명 단일출처 순수 헬퍼(`crudPermissionKey/Keys`·`CRUD_ACTIONS`)·기존 permissions/grants/hasPermission 재사용(새 경로 0). ② **자동 시드(멱등)** — 엔티티 생성 시 4종 `ensurePermission`·dynamic-entity→auth 경계는 `CrudPermissionProvisioner` 확장 포트로 역전(StoragePortRegistry 동형·auth 미도입 no-op). ③ **CRUD 가드** — `/data/:entity` 라우트→동작 매핑(GET→read·PUT→update·DELETE→delete·POST bulk→담긴 op[created/updated/deleted]별)·`hasPermission(grants,key,principal)` 403·화면 authority(가시성)와 **별개 계층**(동작). ★**opt-in 게이팅(비파괴)** — `{entity}:{action}` 권한이 *정의된 엔티티만* 강제(미정의=무가드·레거시/미시드/미도입 전부 파리티)·`definedPermissionKeys()` 테넌트 캐시(요청당 DB 조회 0)·isSuper/admin 단락(0064) 그대로. ④ **매트릭스 UI** — admin 화면 좌(역할)/우(화면×CRUD 격자 + 버튼 격자) 그리드·토글=role_permission 부여/회수(위임 경계 0060 내·못 줄 권한 비활성·서버 최종)·역할 권한 조회 `GET /admin/roles/:id/permissions` 신설·계정 직접 권한 UI 없음(역할 경유 YAGNI).
- **★실측 스파이크(설계 단계 it·폐기됨)**: throwaway `CrudPermissionGuard`(presence-gated)+spike it 를 전역 등록하고 **전체 test:it 실행 → 204 green = 기존 200 파리티 불변 + 스파이크 4**. 실측 고정: opt-in 파리티(미정의 엔티티 무가드)·일반 역할 itcrud:read 없으면 GET 403·read 부여→200·create 미부여→POST bulk(created) 403(동작별 게이트)·super 플래그 CRUD 권한 없이 GET/POST 200(단락이 /data 에도 적용). **스파이크 전부 폐기(가드·spec·module 등록 원복) — 코드 0 복귀(build green·working tree clean)**. 결과만 ADR 0065 §5 에 고정(추측 0·design-verify-spike).
- **검증**: 문서 게이트 green — build·depcruise(스파이크 폐기 후 코드 0)·dist 실재. 스파이크 단계: build·test:it 204 실측 후 폐기.
- **다음 할 일**: `/next` s1(백엔드 — 권한 키 헬퍼·`CrudPermissionProvisioner`·`definedPermissionKeys` 캐시·`CrudPermissionGuard`·역할 권한 조회 + it 매트릭스[파리티·403·부분·단락·자동시드 멱등]) → s2(web 매트릭스 UI·데모 시각 검증). **계약**: 전부 비파괴 additive(opt-in 가드·자동 시드 행 추가·HTTP 1종 신설). **L2 통보**: 인증+멀티테넌트 묶음(0052~0066) 합류(사용자 지시 후).

## 2026-06-12 · B2B 마무리 — 계정 플래그 전 권한 단락 + @super/@admin 메뉴 토큰 (A~D 데모 결함·/next 야간 자율·ADR 0064)

- **무엇을**: 데모 결함 A~D 마무리 + C(플래그 전 권한 단락)·B(@토큰 메뉴 가시성) 받아쓰기 구현. **[C·B 백엔드]** `grants.ts` 단일 출처에 `PrincipalFlags{isSuper,isAdmin}` + `@super`/`@admin` 토큰(`SUPER_AUTHORITY`/`ADMIN_AUTHORITY` 상수·`authorityItemAllows` 룩업·분기 0): `hasRole`/`hasPermission`/`filterByPermission`/`filterTreeByRoles`→`filterTreeByAuthority` 에 옵셔널 `flags` 단락(super/admin=전 권한 통과·미전달=파리티). 적용 4지점(메뉴 인터셉터·화면/데이터 가드·버튼 인터셉터·액션 가드)이 principal 을 넘김. 포트 `Authorization.hasRole/hasPermission` +옵셔널 3인자(비파괴). **[B 시드]** 데모 super-console `authority=['@super']`·domain-admin `['@admin']`. **[A]** super-console·domain-admin 페이지 루트가 `overflow-auto` 인데 `<main>` 이 `overflow-hidden` 이라 하단(운영자 지정 폼)이 잘림 → 루트에 `min-h-0 flex-1` 추가(세로 클리핑 해소·잘림 0). **[D]** app-topbar 우측에 계정 이름+역할 배지(super/admin/일반·포인트 틴트) 상시 노출(클릭 전에도)·⌘K 검색은 아이콘으로 축약·계정 드롭다운(로그아웃) 유지. `+isAdmin` prop·messages.account.role 단일 출처·데모 레이아웃 `isAdmin` 주입. **[★위임 보류]** C 받아쓰기의 "permissionsBeyondGrants(isAdmin)=빈집합"(admin 위임 면제)은 **미적용** — S3/S4b 의 is_admin 위임자 403 단언(195 파리티)을 깨고·ADR 0060 §④ 를 폐기하고·escalation 을 여는 3중 멈춤조건이라, 위임은 0060 그대로(admin 도 가진 것만) 유지. 접근 계층만 단락. 열린 결정으로 ADR 0064 §3 에 기록.
- **검증**: 완료 게이트 전종 green — ① build · ② test **250**(기존 244 + grants 6: @토큰/단락/파리티) · ③ test:it **200**(**★기존 195 파리티 불변** + flag-authority 5: @super/@admin 토큰 메뉴·역할 밖 화면 가드[admin 200/일반 403]·버튼 전부 노출[super]·액션 requiredPermission[admin]·**★격리 불변[admin=A 2행만·B 격리·타도메인 메뉴 격리]**) · ④ depcruise 0(240+71) · ⑤ dist 실재 · web .mjs **46**(불변) · demo:check green. **死메타 0**: 플래그·@토큰이 응답을 실제로 바꿈을 it 로 실측. **화면(브라우저) 미확인** — 메뉴 가시성·탑바·폼 잘림은 데모 시각 검증(§5.2·사용자 아침). **★B 데모 주의**: seedScreen 메뉴 행은 create-only(컬럼/용어만 수렴) — 기존 데모 DB 면 super-console/domain-admin 에 authority 가 안 박혀 메뉴 가시성이 반영 안 됨. **데모 DB 리셋(드롭) 후 demo:seed** 필요(기능 자체는 it 로 증명·STATUS I-46).
- **데모 스모크(사용자 — fresh seed)**: ① super 로그인→사이드바에 super 콘솔·도메인 관리 둘 다 / admin(dadmin) 로그인→도메인 관리만(super 콘솔 숨음) / 일반→둘 다 숨음 ② 탑바 우측 계정 이름+역할 배지(super/admin/일반) ③ super 콘솔 운영자 지정 폼 하단까지 안 잘림(스크롤) ④ super/admin 이 역할 없이도 일반 메뉴·화면·버튼 통과(전 권한) ⑤ admin 은 자기 도메인 데이터만.
- **다음 할 일**: PART2(화면·버튼 CRUD 권한 매트릭스 /design·코드0). **열린 결정(사용자)**: admin 위임 면제(전 권한)로 갈지 — 가면 S3/S4b 위임자 비-플래그화 + 0060 개정. **L2 통보**: 인증+멀티테넌트 묶음(0052~0064) 합류(사용자 지시 후).

## 2026-06-12 · B2B 멀티테넌트 S6 — web 도메인 관리 화면(admin)·아크 완성 (/next 야간 자율·코드 게이트·시각 검증 대기)

- **무엇을**: 스펙 `2026-06-12-b2b-multitenant`·ADR 0063 의 S6(web·B2B 아크 마지막). ① **도메인 관리 화면** 데모 직접 라우트 `(dashboard)/domain-admin/page.tsx`(client·3구역: 계정[목록+계정마다 역할 동반 조회·생성·역할 부여/회수]·역할[목록·생성·권한 부여]·권한[목록·생성·내 보유 표시])·`tenant-admin-client` admin 함수 소비·`run()` 헬퍼로 busy/토스트/재로딩 일원화·403 시 admin 전용 안내. ② **위임 경계 UI** — 권한 부여 선택지를 `myPermissionKeys()`(/auth/me 권한)로 필터(못 줄 권한 미표시·편의일 뿐 서버가 0060 으로 최종 강제). 역할 부여는 서버 거절(초과 역할 403)에 맡김. ③ **데모 시드** is_admin 운영자 dadmin(dadmin/dadmin1234·admin 역할 전 권한)+domain-admin 메뉴(path=/domain-admin·직접 라우트 우선). `tenant-admin-client` +myPermissionKeys.
- **검증**: 코드 게이트 green — **demo:check(web+service tsc) green**·depcruise 0·web .mjs **46**(불변)·backend 게이트 불변(test 244·test:it 195·dist). **화면(브라우저) 미확인** — 계정/역할/권한 CRUD·역할 부여/회수·권한 부여(위임 선택지)·admin 아님 403 은 데모 시각 검증(§5.2·사용자 아침)이 완료 조건. **데모 스모크(dadmin/dadmin1234)**: /domain-admin 계정 목록(해시 비노출)/생성·역할 부여/회수·역할/권한 생성·권한 부여(선택지=내 권한)·admin 아니면 전용 안내.
- **다음 할 일**: **B2B 멀티테넌트 아크(S1~S6) 코드 완성** — 데모 시각 검증(사용자 아침·super/admin/도메인 전환·위임). 후속 후보: 멀티-realm 직접 로그인(서브도메인/헤더 어댑터 교체)·역할별 권한 조회 GET·super/admin 화면 L1 컴포넌트 추출. **L2 통보: 인증+멀티테넌트 묶음(ADR 0052~0063) 발송 준비**(도메인 중립·사용자 지시 후).

## 2026-06-12 · B2B 멀티테넌트 S5 — web super 콘솔 + 활성 도메인 선택기 (/next 야간 자율·코드 게이트·시각 검증 대기)

- **무엇을**: 스펙 `2026-06-12-b2b-multitenant`·ADR 0062 의 S5(web). ① **운영 클라이언트 L1 lib** `tenant-admin-client.ts`(apiFetch — super/admin 영역 함수 모음·실패 시 서버 문구 throw). ② **활성 도메인 선택기** `TenantSwitcher`(L1 client·상단바·super 만) — 드롭다운 첫 열림에 도메인 목록+현재 활성 로드(3상태)·고르면 `POST /super/active-domain`+전체 새로고침(RSC 재스코프). `AppTopbar` +isSuper prop·`AuthPrincipal` web 타입 +isSuper/isAdmin·데모 레이아웃이 `getMe().isSuper` 주입. ③ **super 콘솔** 데모 직접 라우트 `(dashboard)/super-console/page.tsx`(도메인 목록·생성·운영자 지정·403 시 super 전용 안내)·사이드바 링크는 메뉴 시드(path=/super-console·직접 라우트 우선). ④ **데모 시드** super 1명(super/super1234·isSuper)+샘플 도메인 2개(acme·globex·멱등)·`MANAGE_DOMAINS_USE_CASE` index.ts 공개. messages 단일 출처(tenant·b2b 섹션).
- **검증**: 코드 게이트 green — backend build·test **244**(불변)·test:it **195**(불변)·depcruise 0·dist 실재·**demo:check(web+service tsc) green**·web .mjs **46**(불변). **화면(브라우저) 미확인** — 도메인 생성·전환·운영자 지정·403 안내는 데모 시각 검증(§5.2·사용자 아침)이 완료 조건. **데모 스모크(super/super1234)**: 상단바 선택기·/super-console 목록/생성·전환 재로딩·운영자 지정·admin 으로는 선택기 숨음+console 전용 안내.
- **다음 할 일**: S6(domain admin 화면 web — 자기 도메인 계정 그리드·계정 생성·역할 부여·role/permission 관리·위임 경계 UI·is_admin 진입). **계약**: web 공개 표면 순수 추가(AuthPrincipal +2·AppTopbar +isSuper·tenant-admin-client·TenantSwitcher)·MANAGE_DOMAINS_USE_CASE 공개·인증/멀티테넌트 묶음 합류(사용자 지시 후 통보).

## 2026-06-12 · B2B 멀티테넌트 S4b — admin 영역 HTTP(계정/역할/권한 CRUD·위임 부여/회수) (/next 야간 자율·받아쓰기)

- **무엇을**: 스펙 `2026-06-12-b2b-multitenant`·ADR 0061 §4 의 admin 영역. ① **ManageDomainAccountsUseCase 확장**(0060 위임 use case 에 admin 전 표면) — 읽기(listAccounts[★AccountView·해시 비노출]·accountRoles·listRoles·listPermissions)·생성(createAccount·createRole·createPermission — ManageAuthAccounts 멱등 재사용)·위임 부여(grantPermissionToRole·assignRole — 0060 경계)·회수(revokePermissionFromRole·revokeRole — de-escalation·검사 없음·grants 캐시 무효화). ② **AdminController**(`/admin`·클래스 @RequireAdmin·단일 in-port 주입·컨트롤러는 입력검증/라우팅만) — GET/POST /admin/accounts·PATCH /admin/accounts/:id(이름·status)·GET/POST /admin/accounts/:id/roles·DELETE .../:roleId·GET/POST /admin/roles·POST/DELETE /admin/roles/:id/permissions·GET/POST /admin/permissions. ③ **저장소 +6메서드**(findAllUsers·findAllRoles·rolesOfUser·updateAccountProfile·removeRolePermission·removeUserRole·전부 테넌트 스코프). 권한 생성이 안전한 이유=만든 권한도 위임 규칙상 자기가 가져야 남에게 줄 수 있어 escalation 0.
- **검증**: 완료 게이트 전종 green — ① build · ② test **244**(불변 — HTTP it 로 커버) · ③ test:it **195**(**★기존 178 파리티 불변** + S1~S4a 13 + S4b 4: 계정 목록[해시 비노출]/생성·권한 부여 위임 200/403·역할 부여 위임 403/200·회수 라운드트립·일반 사용자 admin 영역 403) · ④ depcruise 0위반 · ⑤ dist 실재. **死메타 0**: 위임 경계가 HTTP 경로에서도 실제 막음을 실측. 화면 무관(S6 web 이 소비).
- **다음 할 일**: S5(super 콘솔 web — 도메인 목록 그리드·생성 폼·운영자 지정·셸 활성 도메인 선택기·is_super 만 보임·데모 시각검증 사용자 아침)·S6(domain admin 화면 web). **계약**: admin/super HTTP·use case 확장은 auth 내부+platform domains·인증 묶음 합류(사용자 지시 후 통보).

## 2026-06-12 · B2B 멀티테넌트 S4a — super 영역 HTTP(도메인 관리·운영자 지정) + 세션 키 정정 (/next 야간 자율·받아쓰기)

- **무엇을**: 스펙 `2026-06-12-b2b-multitenant`·ADR 0061 의 S4 super 영역. ① **도메인 관리(cross-domain)** — `ManageDomainsUseCase`(platform)+`DomainRegistry` out-port+`TypeOrmDomainRepository`(헥사고날 — domains 는 테넌트 레지스트리라 cross-domain·application-no-adapter 준수). ② **SuperController 확장**(@RequireSuper) — `GET/POST /super/domains`(목록/생성·중복 400)·`GET/POST /super/active-domain`(전환 존재 검증 추가)·`POST /super/domain-admin`(활성 도메인에 운영자 지정 — admin 역할[전 권한]+is_admin 계정 보장+부여·ManageAuthAccounts 멱등 재사용·super 위임 면제로 신생 도메인 부트스트랩). ③ **★세션 키 정정(실측 버그)** — `RedisSessionStore` 키가 `auth:{tenant.domainId()}:sess:{sid}` 라 세션 mw(바인딩 전·READ=폴백)와 응답 끝 SET(활성 ALS·WRITE=활성)이 갈려 super 전환이 영속 안 됨. **키를 테넌트 비의존 `auth:sess:{sid}` 로 정정**(sid 전역 유일·요청-해석 테넌트와 양립하는 유일한 길·TenantContext 의존 제거). 격리 누수 아님(고아 항목·fail-safe). 0052 §1 키 형식 정정.
- **검증**: 완료 게이트 전종 green — ① build · ② test **244**(불변) · ③ test:it **191**(**★기존 178 파리티 불변** + S1 2 + S2 3 + S3 5 + S4a 3: super 도메인 생성/목록/중복400·전환 존재검증·운영자 지정[is_admin·admin 역할 실측]·일반 super 영역 403) · ④ depcruise 0위반(domains 헥사고날 분리로 application-no-adapter 해소) · ⑤ dist 실재. **死메타 0**·**★세션 키 정정으로 전환 영속 실측**. 화면 무관(S5 web 이 이 API 소비).
- **다음 할 일**: S4b(admin 영역 HTTP — `AdminController` @RequireAdmin·계정 CRUD·역할 부여/회수·role/permission CRUD·위임은 ManageDomainAccounts 경유·저장소 목록/회수 메서드·영역별 가드 it). **계약**: 세션 키 형식 변경(내부 영속·계약 아님)·domains use case 신규(internal). 인증 묶음 합류(사용자 지시 후 통보).

## 2026-06-12 · B2B 멀티테넌트 S3 — 위임 경계(admin 은 가진 권한만 위임) (/next 야간 자율·받아쓰기)

- **무엇을**: 스펙 `2026-06-12-b2b-multitenant`·ADR 0060 의 S3 구현. ① **순수 위임 규칙** `permissionsBeyondGrants(grants, keys)`(grants.ts) — 부여하려는 권한 키 중 부여자가 못 가진 초과분 가려냄(빈 배열=전부 위임 가능·hasPermission 재사용). ② **ManageDomainAccountsUseCase/Service**(admin 영역 in-port) — `grantPermissionToRole`(권한 키 ∈ 부여자 권한)·`assignRole`(역할의 권한 전부 ⊆ 부여자 권한). 흐름: 현재 principal grants 로드(Authorization)→대상 역할 자기 도메인 확인(404)→위임 경계(403)→통과 시 ManageAuthAccounts 멱등 쓰기 위임(중복 0·캐시 무효화 재사용). ③ **타 도메인 404** — findRoleById/permissionKeysOfRole 테넌트 스코프라 admin(활성=홈)에겐 타 도메인 역할 비노출(권한 상승 우회 차단). ④ **super 면제** — 도메인 셋업 권한이라 위임 검사 건너뜀(활성 도메인 스코프는 그대로). ⑤ **저장소 +findRoleById·permissionKeysOfRole**(out-port 확장).
- **검증**: 완료 게이트 전종 green — ① build · ② test **244**(기존 241 + permissionsBeyondGrants 단위 3: 전부 가짐 빈배열·못 가진 것만 가려냄·빈 키 항상 위임) · ③ test:it **188**(**★기존 178 파리티 불변** + S1 2 + S2 3 + S3 5: admin 가진 권한 부여 허용·못 가진 권한 403·범위 역할 부여 허용·초과 역할 403·타 도메인 404) · ④ depcruise 0위반 · ⑤ dist 실재. **死메타 0**: 위임 경계가 실제로 부여를 막음을 it 로 실측. 화면 무관(백엔드).
- **다음 할 일**: S4(계정/역할/권한 HTTP — admin 영역[is_admin 가드·ManageDomainAccounts 위임]·super 영역[is_super 가드·도메인 CRUD·admin 지정]·가드 체인 확장). **계약**: ManageDomainAccountsUseCase·저장소 확장은 auth 내부(HTTP 노출 S4)·L2 통보 불필요.

## 2026-06-12 · B2B 멀티테넌트 S2 — is_super/is_admin + 활성 도메인 전환(scope 안전·우회 아님) (/next 야간 자율·받아쓰기)

- **무엇을**: 스펙 `2026-06-12-b2b-multitenant`·ADR 0059 의 S2 구현. ① **users +is_super/is_admin**(boolean 기본 false)·`UserAccount`/`AuthPrincipal` +두 플래그·principal 조립 두 지점(LocalPasswordStrategy·snapshotOf)이 user 행에서 채움·`NewUserAccount`/`EnsureUserInput` +optional(시드/관리 화면이 super/admin 생성). ② **활성 도메인** — `AuthSessionData` +activeDomainId·로그인 시 기본=홈 도메인·미들웨어 활성 분기(`activeDomainId = isSuper && session.activeDomainId ? session.activeDomainId : home`·일반 사용자 전환 불가). ★super 도 데이터는 활성 테넌트 한 곳으로만 스코프(우회 0·격리 단일 경로). ③ **계정 플래그 게이트** — `@RequireSuper`/`@RequireAdmin` 데코레이터(@Public 동형 메타 주도·분기 0)+AuthorizationGuard 가 Reflector 로 읽어 principal.isSuper/isAdmin 검사 403. ④ **SuperController**(`/super`·클래스 @RequireSuper) — `POST /super/active-domain`(입력 위생만·존재 검증은 S4)·`GET /super/active-domain`(현재 활성=tenant 해석값·web 선택기 현재값). index.ts +RequireSuper/RequireAdmin export.
- **검증**: 완료 게이트 전종 green — ① build · ② test **241**(불변 — S2 는 it 로 커버·grants.spec principal 리터럴에 isSuper/isAdmin 보강) · ③ test:it **183**(**★기존 178 파리티 불변** + S1 2 + S2 3: super 활성 A→A만/B 격리·B 전환→B만/A 격리·일반 전환 403+super 영역 403) · ④ depcruise 0위반 · ⑤ dist 실재. **死메타 0**: is_super 플래그가 실제 전환·게이트를 가름을 HTTP 로 실측. 화면 무관(백엔드).
- **다음 할 일**: S3(위임 경계 — admin 이 부여하는 role 의 permission ⊆ admin 자신 권한·위반 403·타 도메인 404·super 도메인 role/permission 시드·it 스파이크). **계약**: AuthPrincipal +isSuper/isAdmin(필수)은 미발송 인증 묶음(0052~0054)에 합류=라이브 파괴 0·users +2컬럼 synchronize(§3.19). L2 통보는 인증 묶음에 합류(사용자 지시 후).

## 2026-06-12 · B2B 멀티테넌트 S1 — 요청별 테넌트 실해석(RequestTenantContext) (/next 야간 자율·받아쓰기)

- **무엇을**: 스펙 `2026-06-12-b2b-multitenant`·ADR 0058 의 S1 구현. ① **RequestTenantContext**(`shared/tenant/`) — `TenantContext` 구현·`AsyncLocalStorage<number>` 요청 바인딩(CurrentPrincipalContext 동형)·`domainId()=ALS store ?? fallback.domainId()`·`run(domainId,fn)`. ② **배선(★실측)** — "AuthModule 이 TENANT_CONTEXT override"는 NestJS 모듈 스코프상 imported PlatformModule 의 내부 리포지토리에 역전파 0 이라 기각. **PlatformModule 이 `TENANT_CONTEXT=RequestTenantContext(StaticTenantContext 폴백)` 를 제공**(StaticTenantContext 는 폴백 해석기로 잔존). platform 리포지토리·캐시·동적 저장소가 전부 요청 인지 컨텍스트를 본다. 미바인딩(익명·공개·미도입)=폴백 정적 기본 도메인=파리티. ③ **principal-binding 미들웨어 2단 바인딩** — `findUserById`/`loadGrants`/grants 캐시가 전부 `tenant.domainId()` 스코프라(실측), ① 홈 테넌트(`session.domainId`)로 `run` 하며 snapshot 로드 → ② 요청 나머지를 활성 테넌트로 `run`+principal/scope 바인딩. 일반 사용자 홈=활성(super 활성 분기는 S2). 기존 `session.domainId !== tenant.domainId()` 불일치 거부 제거(테넌트가 세션에서 파생되므로 비교 대상 부재·격리는 그대로).
- **검증**: 완료 게이트 전종 green — ① build · ② test **241**(기존 236 불변 + RequestTenantContext 단위 5: 폴백·run 바인딩·반환값·중첩 override·await 유지) · ③ test:it **180**(**★기존 178 파리티 불변** + S1 스파이크 2: run(A)/run(B) 메뉴 격리[저장소 직행·캐시 미사용]·미바인딩=폴백 A) · ④ depcruise 0위반(backend 226+demo 65 — 스파이크는 shared 가 platform 못 import 하는 foundation 규칙 때문에 `platform/adapter` 로 이동) · ⑤ dist 실재. **死메타 0**: 동적 해석이 실제 리포지토리 스코프를 가름을 it 로 실측(설정만 한 깡통 아님). 화면 무관(백엔드 인프라).
- **다음 할 일**: S2(is_super/is_admin 컬럼·principal 플래그·activeDomainId·`POST /super/active-domain`·미들웨어 super 분기·전환 격리 it 스파이크). L2 통보 불필요(S1=순수 내부 진화·파리티·ADR 0058 §4).

## 2026-06-12 · 범용 파일 업로드 구현 — StoragePort·files·HTTP 3종·참조 커밋·고아 GC·web 업로드 위젯 (s1+s2 합본)

- **무엇을**: 스펙 `2026-06-11-file-upload`·ADR 0055~0057 의 s1(백엔드 전체)+s2(web)를 한 사이클로 구현. **[백엔드 s1]** ① **FileModule(헥사고날)** — `StoragePort` out-포트(put/get/delete·Symbol 토큰·credential 동형·node Readable/Buffer 만이라 도메인 순수)·`LocalDiskStorage`(node:fs/promises·UPLOAD_STORAGE_DIR·키 형식 가드 `^\d+/[0-9a-f-]+$`+루트 이탈 차단)·키 코드 생성 `{domainId}/{fileId}`(사용자 입력 경로 0)·L2 재정의=`StoragePortRegistry` 1-슬롯 교체 위임체(AuthStrategy 관용구·STORAGE_PORT useExisting·부팅 순서 무관). ② **files 엔티티**(StandardOrmEntity·컬럼 운영주석·original_name/mime/size_bytes bigint/storage_key/status temp|committed). ③ **HTTP 3종** — `POST /files`(FileInterceptor 메모리·limits.fileSize→413[NestJS 가 PayloadTooLarge 로 매핑·필터가 한도 안내 한국어로 통일]·fileFilter→415 허용목록 안내·파일 누락 400·busboy latin1→utf8 파일명 복원·201 {fileId,url,name,mime,sizeBytes})·`GET /files/:id`(StreamableFile·Content-Type·Disposition[이미지 inline/그 외 attachment·RFC5987 filename*]·타 도메인 404 비노출)·`DELETE /files/:id`(스토리지+행·404 비노출). ④ **참조 커밋** — `CommitReferences` in-포트(`commitReferences(fileIds,manager)`)+`collectReferencedFileIds`(순수 — bulk 행값 file 컬럼 envelope 파싱·실패 스킵·중복 제거)→동적 스토어 `applyBulk` 트랜잭션 안에서 raw `UPDATE files SET status='committed'`(전용 DataSource·files 미등록이라 raw·같은 커넥션 합류·멱등·롤백 시 temp 유지). DynamicEntityModule→FileModule 단방향(순환 0). ⑤ **고아 GC** — `cleanupOrphanFiles()`(temp AND created_at<now()-TTL·chunk 루프·부분 실패 격리·committed 불가침·멱등)·export(트리거 호스트 소유·스케줄러 의존 0). ⑥ **ColType +'file'**(PG text·PG_TYPE/MENU_COL_TYPE/GRID_EDITOR='file'/grid-options ilike 동기화)·시드 ENTITY_FIELD_TYPE +file(array 선례). ⑦ **FILE_CONFIG**+buildFileConfigFromEnv(maxUploadSize·allowedMimeTypes 와일드카드·storageDir·ttl)+.env.example +4키. ⑧ `@nestjs/platform-express` **peerDependency 선언**(런타임 의존 추가 0·multer=platform-express 번들 실측). **[web s2]** ⑨ **file 필드타입**(registerFieldType) — 셀 값=JSON envelope 문자열(CellValue=string 유지·array 선례 동형)·display(이미지→`/api/files/:id` 썸네일[image 와 마크업 헬퍼 공유·image def 불변]/그 외→파일명 다운로드 링크/깨진 값 원문 폴백)·displayText=name·paste=envelope 검증·validate=형상·edit=업로드 위젯 picker:true. ⑩ **즉시 업로드 위젯**(`FileUploadCell` 'use client') — 재클릭/Enter→파일 다이얼로그(첫 클릭 선택만 §7.5)→선택 즉시 `POST /api/files`(apiFetch CSRF 동봉)→업로드 중(스피너+비활성 "업로드 중…")→성공 onChange(envelope)+onCommit(null) dirty→실패 3요소(413/415/연결·messages.grid.upload 단일 출처·§7.6)+재시도·취소 시 값 유지. ⑪ `file-envelope.ts` 순수 모듈(parse/displayText/url/isImage·.mjs 테스트). 데모: 'file' 은 ENTITY_FIELD_TYPE 시드로 빌더 드롭다운에 노출(데모는 데이터 엔티티 미시드 — 빌더 생성 루프가 스모크 대상이라 의도적).
- **검증**: 완료 게이트 전종 green — ① build · ② test **236**(기존 222 불변 + storage-key 3·file-config 7·file-ref 4) · ③ test:it **178**(기존 159 불변 + file 19: 로컬 어댑터 put/get/delete 멱등·POST temp+put/413/415/400·GET 스트림 타입/Disposition/타도메인404·DELETE·커밋 같은 트랜잭션[커밋·멱등·롤백 시 temp 유지]·GC[TTL·멱등·committed 불가침·부분 실패 격리]·★死메타0 전 체인[file 콜타입→DDL text→/data 저장→커밋→GET 다운로드]) · ④ depcruise 0위반(backend+demo) · ⑤ dist 실재 · web 단위 .mjs **46**(기존 38 + file-envelope 8) · demo:check green. multipart 413/415 는 Node 내장 fetch+FormData 로 실 HTTP 실측(supertest 의존 추가 0). 死메타 점검: file 콜타입→DDL→저장→커밋→다운로드 전 체인 it 실측(설정칸만 있고 적용 0 아님). **화면(브라우저)은 미확인** — 업로드 위젯·썸네일·다운로드는 데모 시각 검증(§5.2)이 완료 조건(사용자 확인 대기).
- **데모 스모크(사용자 — http://localhost:4001)**: ① 빌더에서 file 콜타입 컬럼 엔티티 정의→생성/적용→화면 동기화 ② 그 화면 그리드 셀 재클릭→파일 선택→업로드 중→썸네일/링크 표시 ③ 행 저장→커밋 ④ 다운로드 링크 클릭→파일 받아짐 ⑤ 이미지/비이미지 표시 구분.
- **다음 할 일**: 데모 시각 스모크(사용자). **L2 통보: 파일 업로드 묶음(ADR 0055~0057) 발송 준비 완료**(도메인 중립·전부 순수 추가·기존 소비 변경 0·실제 발송은 사용자 지시 후). 후속 후보: 파일별 RBAC permission 키·committed 고아 회수(행 삭제 추적)·멀티파일 셀(전부 YAGNI 후속).

## 2026-06-12 · 인증 web 구현 — 로그인 화면·401 일원화·CSRF 배선·계정 메뉴·데모 활성 (s6·인증 아크 마지막·받아쓰기)

- **무엇을**: 스펙 `2026-06-11-auth-rbac` §5·ADR 0054 의 s6(web)을 한 사이클로 구현(s7 관리 화면 제외). ① **로그인 화면**(L1 공개 컴포넌트 `components/auth/login-form.tsx`) — 아이디/비번 폼(토큰·Input/Button 공통 컴포넌트만)·제출 중 버튼 스피너+비활성("로그인 중…")·실패 3요소(§7.6 — 401 단일 문구/423 서버 잠금 문구 우선/연결, messages.login 단일 출처)·성공 시 `next` 같은 오리진 경로 복귀(오픈 리다이렉트·루프 차단)·빈 입력은 순수 검증(`loginRequiredError`). ② **미인증 = fetch 401 일원화**(ADR 0054 ②·Next 미들웨어 기각 → STUB `packages/web/src/middleware.ts` 제거) — RSC 단일 헬퍼 `serverFetch`(api.ts) 신설: 들어온 요청 쿠키를 `headers().get('cookie')`로 백엔드에 전달하고, 401 이면 `redirect('/login?next=현재경로')`. 화면 데이터 읽기(getScreenMeta `nextPath`=path·getGridPage `nextPath`=menu.path)는 리다이렉트, 셸 회복형 읽기(getMenuTree·getCodeMap·getCodeGroups·getMe)는 `redirectOn401:false`로 빈 값. ③ **CSRF = 쓰기 클라이언트 단일 지점** `lib/auth-client.ts` `apiFetch` — 쓰기(POST/PATCH/PUT/DELETE)에만 `GET /api/auth/me`의 csrfToken 을 `X-CSRF-Token`(csrfHeaders 순수 함수)로 자동 동봉·401→로그인 이동·CSRF 403 토큰 재발급 1회 재시도. admin-api 28개 fetch 를 apiFetch 로 일원화(화면 코드 개별 처리 0). 인증 미도입 호스트는 /auth/me 404→토큰 빈값→헤더 0(파리티). ④ **계정 메뉴** — 셸 RSC(layout)가 `getMe`로 principal 받아 AppTopbar 에 주입(이름·loginId), 로그아웃=`POST /auth/logout`(멱등)→`/login`. 미도입이면 데모 표기 폴백. ⑤ **버튼 숨김 = web 작업 0**(서버 인터셉터가 이미 필터 — s5 소생). ⑥ **데모 AuthModule 활성** — app.module 에 AuthModule import(전 라우트 Guard)·seed-demo 에 `seedAuthAdmin(admin/admin1234)`·`/login` 공개 라우트·.env.example +SESSION_SECRET/AUTH_COOKIE_SECURE/AUTH_ADMIN_*.
- **검증**: 완료 게이트 전종 green — ① build · ② test **222**(불변) · ③ test:it **159**(불변 — 백엔드 src 무변경·데모 컴포지션은 test:it 비대상·미도입 파리티) · ④ depcruise 0위반(backend 196+demo 64) · ⑤ dist 실재 · demo:check green(데모 service+web tsc — web src 인증 코드 import 그래프로 타입체크됨) · web 단위 .mjs **38**(기존 33 + auth-logic 5: 빈입력 required·실패키 401/423/network·csrf 쓰기전용 헤더). **화면(브라우저)은 미확인** — 로그인/리다이렉트/계정 메뉴/로그아웃은 데모 시각 검증(§5.2)이 완료 조건(사용자 확인 대기).
- **데모 스모크(사용자 — http://localhost:4001, .env 에 SESSION_SECRET 필요·로그인 admin/admin1234)**: ① 미인증 접근→/login(next 실림) ② admin 로그인→next 경로 복귀 ③ 메뉴·화면·그리드 정상 ④ 계정 메뉴에 이름(데모 관리자)+아이디(admin)+로그아웃 ⑤ 로그아웃→/login ⑥ 잘못된 비번→3요소 실패 안내(빈 에러 아님).
- **다음 할 일**: 데모 시각 스모크(사용자). 인증 아크 마지막 슬라이스 완료 — 남은 것은 s7(계정/역할/권한 관리 화면·후순위). **L2 통보: 인증 묶음(ADR 0052~0054) 발송 준비 완료**(도메인 중립·실제 발송은 사용자 지시 후 — 켜는 순간 전 라우트 401 전환·이전 방법 0052 §5).

## 2026-06-11 · 버튼 auth 서버측 필터 소생 — 화면 메타 응답 버튼 가시성 (s5 누락분·ADR 0053 §5 정정·받아쓰기)

- **무엇을**: 독립검증이 확정한 死메타0 위반(menu_buttons.auth·menu_detail_buttons.auth 서버 소비 0 — requiredPermission 액션 403 은 별개 계층인데 매트릭스가 소생을 가장) 소생. ① **ScreenMetaAuthorityInterceptor 신설**(auth 모듈·menu-authority.interceptor 동형) — GET /menus/screen 응답의 buttons·details[].buttons 를 요청자 grants 권한 키로 필터(auth=null 항상 노출·화면 메타 캐시는 무필터 전체본 유지·익명/타 라우트 무간섭). ② 도메인 순수 함수 `filterByPermission`(grants.ts — hasPermission 단일 출처·구조 타입 결합 0). ③ AuthModule 전역 인터셉터 등록(opt-in — 미도입 호스트 전체 버튼=파리티). ④ web 계약(api.ts) MenuButton·MenuDetailButton 에 `auth?` 옵셔널 순수 추가(서버가 걸러 보내므로 web 숨김 로직 0). 백엔드 조립(assembleScreenMeta)은 `...button` 스프레드로 auth 가 이미 실리고 있어 변경 0. 문서 정정: ADR 0053 §5 매트릭스·§3-⑤ + 스펙 auth-rbac §4.5 — "buttons.auth 소생=화면 메타 버튼 필터 / requiredPermission=액션 실행 강제(별개 계층)".
- **검증**: 완료 게이트 전종 green — ① build · ② test 222(불변) · ③ test:it **159**(+3: 권한 없는 사용자에 마스터·상세 보호 버튼 응답 제외+null 버튼 노출 / 권한 부여 즉시 노출=grants 캐시 무효화 / AuthModule 미도입 화면 메타에 auth 버튼 전량+auth 값 실림 파리티) · ④ depcruise 0위반 · ⑤ dist 실재 · demo:check green(web 타입만 순수 추가). 死메타 점검: buttons.auth 가 인터셉터에서 실제 읽혀 응답 buttons 를 바꿈을 it 로 실측(설정칸만 있고 적용 0 아님).
- **다음 할 일**: s6 web(로그인 화면·401 리다이렉트·CSRF 헤더·계정 메뉴·데모 AuthModule 활성 — 버튼 숨김은 이번 서버 필터로 해소) → s7 관리 화면. L2 통보는 web 완료 후 인증 묶음 발송(보류 유지).

## 2026-06-11 · 인증/권한 백엔드 전체 구현 — 세션 인증 + RBAC 4계층 (s1~s5 합본·받아쓰기)

- **무엇을**: 스펙 `2026-06-11-auth-rbac` §10 의 s1~s5 를 한 사이클로 구현(web s6·관리화면 s7 제외). ① **TenantContext 포트 shared 승격**(0033 트리거) — 인터페이스+토큰만 `shared/tenant/` 이동·StaticTenantContext/domains 는 platform 잔류·소비처 import 14파일 정정·루트 exports 불변. ② **스키마·계정** — ORM 5종(users·roles·permissions·role_permissions·user_roles, 전부 StandardOrmEntity·FK 없는 ID 참조)·비번 정책 순수 함수(길이 min/max 128·잠금 판정)·argon2 해시 포트+argon2id 어댑터(기본 파라미터 — **install+hash/verify 실측**)·`seedAuthAdmin`(공개 시드 6종째 — admin 역할+전 권한+초기 관리자·존재 시 비번 불변)·`ManageAuthAccounts` 유스케이스(멱등 쓰기+grants 캐시 무효화 일원화). ③ **세션·로그인·CSRF** — express-session+자체 `RedisSessionStore`(ioredis·get/set/destroy/touch·키 `auth:{domainId}:sess:{sid}`·rolling idle)·쿠키 mf.sid HttpOnly+SameSite=Lax+Secure(env)·로그인 성공 regenerate(고정 방지)·`AuthStrategyRegistry`+LocalPasswordStrategy(잠금 카운터·423·disabled 401 단일 문구)·CSRF synchronizer(randomBytes 32·/auth/me 동봉·X-CSRF-Token timingSafeEqual)·`/auth/login·logout(멱등)·me`·테넌트 바인딩(세션 domainId 검증). ④ **Guard·권한** — `Authorization` 단일 포트(grantsOf Redis read-through `auth:{domainId}:grants:{userId}`·쓰기 무효화·TTL 24h)+전역 가드 3종(AuthGuard 401→CsrfGuard 403→AuthorizationGuard 403)+@Public 데코레이터+메뉴 트리 역할 필터 인터셉터(캐시는 무필터 전체본). **AuthModule=opt-in**(미도입 호스트 영향 0). ⑤ **행 scope·기록** — shared `CurrentPrincipal`(AsyncLocalStorage·기본 익명 null)+`RowScopeContributorRegistry`('own' 내장·FindOperator 값 허용)·미들웨어가 요청당 1회 grants→rowScope 합성 바인딩·동적 스토어 accessScope=rowScope∧tenant(실행기 변경 0)·platform 메타 4리포지토리+동적 스토어가 insert=creator+updater·update=updater 기록. ⑥ **액션 권한** — `ActionHandler.requiredPermission?` 추가형(register 비파괴)+POST /actions/:key 디스패치 전 검사 403·★`menu_detail_buttons.auth` varchar **신규 추가**(예약 아니었음 — 도메인·매퍼·ORM 정합·스펙/0053 본문 정정). depcruise 는 int-spec(통합 컴포지션 루트)만 경계 예외로 명시.
- **검증**: 완료 게이트 전종 green — ① build · ② test **222**(기존 203 불변 + 비번정책 8·grants 판정 11) · ③ test:it **156**(**기존 140 전량 불변=미도입 파리티** + 인증 세션 7: 시드 멱등/비번 불변·세션 라운드트립(login→Set-Cookie→me→logout 401)·regenerate sid 교체·실패 단일 문구·잠금 423/자동 해제·disabled 401·CSRF 403/통과 + RBAC 9: 메뉴 트리 제외·화면 메타/데이터 403·액션 403+권한 부여 즉시 반영(grants 캐시 무효화)·creator/updater HTTP 기록·row_scope 'own' 내 행만·Contributor In() scope·rowScope 없으면 파리티) · ④ depcruise 0위반 · ⑤ dist 실재 · demo:check green(웹·데모 미변경 — 데모는 AuthModule 미도입 유지). argon2 네이티브 모듈 Node25 환경 install+동작 실측. 死메타 4계층 전부 it 로 실차단 증명(authority·buttons.auth·row_scope·creator/updater·status/locked_until).
- **다음 할 일**: s6 web(로그인 화면·401 리다이렉트·쿠키/CSRF 헤더 배선·버튼 숨김·계정 메뉴·데모 AuthModule 활성+시드 — **데모 시각 검증 §5.2**) → s7 관리 화면. L2 통보는 web 까지 끝난 뒤 0052 §5 메모로 발송.

## 2026-06-11 · 인증/계정/권한(baseline H) 설계 — 세션 인증 + RBAC 4계층 (/design·코드 0)

- **무엇을**: 스펙 `2026-06-11-auth-rbac` + ADR 3건(0052 인증·세션·계정 / 0053 RBAC 4계층 / 0054 web 로그인·가드) 작성. ① **인증 baseline** — express-session 1.19(NestJS 공식 패턴)+**자체 RedisSessionStore**(기존 ioredis 재사용·connect-redis 기각=v9 README 실측 node-redis 전용)·쿠키 HttpOnly+Secure+SameSite=Lax·rolling 3600s·regenerate 고정 방지·argon2id 0.44(기본 파라미터 권장값 내장 실측)·CSRF=synchronizer token 라이브러리 0(csrf-csrf 기각=stateless 용)·잠금 5회/15분. ② **확장점 2종** — AuthStrategy 레지스트리(L2 가 OIDC/SAML 을 L1 수정 0 으로)·RowScopeContributor(행 scope 확장). ③ **RBAC 4계층 메타 주도** — roles·permissions(row_scope)·role_permissions·user_roles + AuthorizationPort 단일 체크(Guard·쿼리·액션·web 공유): ①메뉴(authority 역할 필터) ②화면(Guard 403) ③행(scope 합성 — **it 스파이크 4/4 실측: FindOperator 값 scope 동작·인젝션 0·기존 실행기 변경 0·파리티 불변**, 스파이크 폐기) ④버튼/액션(auth 메타+requiredPermission·숨김). ④ **opt-in AuthModule**(미도입=영향 0·켜면 전 라우트 Guard — 이전 방법 명시)·TenantContext 포트 shared 승격(0033 트리거 발동)·seedAuthAdmin(시드 6종째)·creator/updater 소생(CurrentPrincipal 포트). 구현 슬라이스 s1~s7 확정.
- **검증**: 문서 게이트 green(build·depcruise·dist 실재 — 코드 0 이라 기존 그대로). 실측 = npm 버전 4종·connect-redis/argon2 README·csrf-csrf context7·행 scope it 스파이크(통과 후 삭제·결과는 ADR 0053 §3 고정).
- **다음 할 일**: 사용자 합의 후 /next s1(스키마·시드)부터. L2 통보는 구현 시 발송(ADR 0052 §5 메모 보류).

## 2026-06-10 · 버튼 액션 와이어 구현 — POST /actions/:key + web custom 액션 (ADR 0048 보류분·받아쓰기)

- **무엇을**: ADR 0048 의 보류분(HTTP 디스패치+web 버튼 와이어) 구현. ① **백엔드 `POST /actions/:key`** — `ActionsController` 신설(platform 모듈·body{logic,input}→`ActionRegistry.dispatch` 위임만·미등록 키=무엇을 등록하면 되는지 404 안내 §7.6)·`ActionRegistry` 를 platform 모듈 providers+exports 에 올려 소비 서비스가 주입받아 부팅 시 핸들러를 register 하는 주입점 확정. ② **web custom 액션** — buttons.ts 레지스트리에 `custom` 핸들러 등록형 추가(분기 0): 버튼 `logic` 키 있으면 `POST /actions/{logic}`(input 에 활성 행 동봉)·성공/실패 토스트(서버 message 단일 출처)·logic 미설정은 설정 위치 안내. `GridButton.logic` 추가(toGridButtons 가 자식 버튼 logic 전파)·`ButtonHandler` 에 옵셔널 button 인자(기존 핸들러·호출처 비파괴 additive). ③ **로딩 공통화** — 액션바 버튼이 비동기 핸들러 라운드트립 중 그 버튼만 스피너+비활성(§7.5 — custom·export·cache-clear 등 단일 메커니즘). ④ **데모 에코 핸들러**(sample_echo·OnModuleInit 등록) — 확장점 소비 배선 표본. ★I-42 해소(잔여=menu_details 예약 4종은 I-43 묶음으로 명시).
- **검증**: 완료 게이트 전종 green — ① build · ② test 203(**기존 200 불변** + ActionsController 단위 3: 등록 키 디스패치·본문 기본값·미등록 404 안내) · ③ test:it 140(**불변**) · ④ depcruise 0위반 · ⑤ dist 실재 · demo:check green · web .mjs 33(불변). **화면(브라우저)은 미확인** — 데모 스모크(logic 버튼→서버 액션→토스트)는 사용자 몫(§5.2).
- **다음 할 일**: 데모 스모크(사용자). 쿼리 계층 L2 통보 완료(2026-06-10 — 0041~0051 본 통보 + web 소비·시드 +array 추가 통보). STATUS §3 다음 후보(폼/입력 엔진·앱 셸 메타화·인증).

## 2026-06-10 · 검색 동적 옵션 소비 구현 — OptionSource 원격 로드 (ADR 0047 web 보류분·받아쓰기)

- **무엇을**: 스펙(2026-06-09-search-option-source §4.4)·ADR 0047 의 web 보류분 구현. ① **OptionSource 어댑터 2종** — `field-types/option-sources.ts` 신설: `commonCodeOptionSource(group)`(기존 `/common-codes/codes?groups=` 재사용·CodeMap→Option[] 순수 매핑 `codeMapToOptions`)·`entityColumnOptionSource(entity,column)`(`GET /data/:entity/options/:column`→`toOptions` 정규화·깨진 행/배열 아님 흡수). 등록형(`registerOptionSource(키, 어댑터)`·분기 0)·index.ts 공개(L2 가 자기 소스 등록). option-sets 에 `optionSource(key)` getter·`allOptionSources()` 열거 추가. ② **검색 select 원격 렌더** — SearchFilter 에 `refName` 전달(직렬화 키 1개 추가), 검색폼이 정적(bake-in) 옵션 없고 refName 이 등록 소스를 가리키면 `RemoteOptionsField` 로 로딩(불러오는 중)·빈(소스 값 0 안내)·에러(원인+재시도, §7.6) 3상태 후 같은 위젯 렌더(renderWidget 공유·분기 0). bake-in·정적 세트·"준비 중" 폴백 기존 경로 불변(파리티). ③ **빌더 선택지 세트 드롭다운**에 등록 동적 소스 열거(OptionSet 분기 — 정적 세트와 나란히). ④ **데모 하니스 등록 1건** — `sample_status_remote`(공통코드 sample_status 원격 소스·셸 레이아웃 마운트) = 스모크 ⑤ 검증 경로. 새 refType('EntityColumn' 등) 미도입 — 기존 refName→등록 소스 룩업으로 충분(메타 계약 0 변경·스펙의 "별도 합의" 항목 보류 유지).
- **검증**: 완료 게이트 전종 green — ① build · ② test 200(**불변**) · ③ test:it 140(**불변**) · ④ depcruise 0위반 · ⑤ dist 실재 · demo:check green. web 단위 .mjs 33 pass(+option-sources 4: 코드값 매핑·없는 그룹 빈값·value/label 정규화·깨진 응답 흡수). **화면(브라우저)은 미확인** — 데모 스모크(원격 옵션 로딩·빈·에러)는 사용자 몫(§5.2).
- **다음 할 일**: 슬라이스3(버튼 액션 와이어 — POST /actions/:key + web logic 버튼·I-42 해소).

## 2026-06-10 · web 표시 슬라이스 구현 — 참조/조인 표시 + 배열 col_type (받아쓰기)

- **무엇을**: 스펙(2026-06-10-web-display-reference-and-array)·ADR 0049 그대로 web 구현. ① **참조 표시 우선·원본 폴백** — 순수 모듈 `lib/grid/display-ref.ts` 신설(`refDisplay`: 행에 `${col}__display` 키 있으면 표시명+원본 title·미매칭 null/빈값은 원본 폴백·비참조 통과 = 런타임 감지·메타 0), draft-grid 읽기 셀 렌더와 넘침 툴팁(cellTitle)에 적용(표시명으로 그리고 원본 식별자는 셀 span title). ② **배열 표시 필드타입 'array' 등록**(defs.tsx) — `arrayItems`(JSON 문자열 배열 파싱·참조 표시명 콤마 분해·깨진 값 원본 1개 폴백·빈값 0개)를 기존 Badge(secondary) 칩으로 렌더(새 토큰 0)·displayText=콤마 결합·편집은 기존 text input 유지(배열 전용 편집기 후속). ③ **빌더 col_type 드롭다운 'array' 노출** — ENTITY_FIELD_TYPE 공통코드 시드 +1(`array`/'배열(다값 참조)'/rank 60·멱등 upsert 그대로) = 시드 형상 변화(§8.3) — L2 통보는 0041~0051 묶음에 포함(ADR 0049 메모).
- **검증**: 완료 게이트 전종 green — ① build · ② test 200(**불변**) · ③ test:it 140(**불변**) · ④ depcruise 0위반(backend 144+demo 58) · ⑤ dist 실재 · demo:check green. web 단위 `node --experimental-strip-types --test` 29 pass(**기존 20 불변** + display-ref 9: 표시명 우선/미매칭 원본 폴백/비참조 통과/숫자 title 정규화·JSON 칩/콤마 칩/깨진 JSON 폴백/빈값 0개/실배열). **화면(브라우저)은 미확인** — 데모 스모크(참조 표시명·원본 툴팁·배열 칩·빌더 array 선택)는 사용자 몫(§5.2).
- **다음 할 일**: 슬라이스2(검색 동적 옵션 소비 — ADR 0047 web 보류분)·슬라이스3(버튼 액션 와이어 — ADR 0048 보류분).

## 2026-06-10 · 객체 한 건 upsert(PK 값 분기) 구현 (/next)

- **무엇을**: 스펙(2026-06-10-object-upsert)·ADR 0051 그대로 `query-builder.ts` 에 `upsert(obj: Partial<T>): Promise<T>` 객체 단건 오버로드 순수 추가(기존 배열형 `upsert(rows, conflict)` 병행·`Array.isArray` 분기). **PK 값 분기(★ON CONFLICT 아님)**: `obj[pk]`(0050 `primaryKeyField` 재사용·단일 PK 전제·복합/부재 throw) 있으면 → `updateRows(repo, [{pk eq}], 담긴칼럼만[undefined·PK 제외], scope)` 부분 update(WHERE pk AND scope·테넌트 격리·반환=obj 반영본), 없으면 → `insertRows(repo, [obj], scope)` 새 행(PK 자동·scope 각인·반환=저장 1행). 0050 캐스팅 패턴(`as TypedQuery<T>['upsert']`) 동형·실행기 위임(중복 0)·기존 객체형 insert/update/delete(0050)·배열형 upsert 전부 무변경.
- **검증**: 완료 게이트 전종 green — ① build · ② test 200(**기존 197 불변** + 빌더 단위 3: PK없음→insertRows 위임/1행 반환·PK있음→updateRows[pk 조건+담긴칼럼만·undefined 제외]·복합 PK throw) · ③ test:it 140(**기존 134 불변** + 객체 upsert it 6: PK없음→insert[PK 생성·scope 각인]·PK있음→부분update[안 담은 칼럼·다른 행 불변·행 수 불변]·scope 격리[다른 테넌트 PK 매칭 0·insert 폴백 없음·현재 테넌트 새 행 0]·PK 자동 인식 widgetId·복합 PK throw·배열형 upsert 충돌컬럼 멱등 파리티) · ④ depcruise 0위반 · ⑤ dist 실재 · demo:check green. **死 메타 0**: 타입레벨 @ts-expect-error(값타입 강제)+반환 `Promise<T>` 타입 고정. **화면 무관**(코드 API 전용·데모 N/A). **계약**: 순수 추가(기존 호출 불변·인자 형태 비중첩)·0041~0051 묶어 L2 1회 통보 대기.
- **다음 할 일**: 쿼리 계층 L2 1회 통보(0041~0051 순수 추가 묶음). 또는 STATUS §3 다른 후보(폼/입력 엔진·앱 셸 메타화·인증).

## 2026-06-10 · 객체 한 건 upsert(PK 값 분기) 설계 — ON CONFLICT 기각 (/design — 코드 0)

- **무엇을**: `queryFor` 타입드 빌더(`query-builder.ts`)에 객체 한 건 upsert 오버로드를 더하는 설계 — 스펙(2026-06-10-object-upsert) + ADR 0051. **확정(A안 받아쓰기·브레인스토밍 없음)**: `upsert(obj: Partial<T>): Promise<T>` 1인자 객체 오버로드(기존 배열형 `upsert(rows, conflict)` 병행·`Array.isArray` 분기). **★ON CONFLICT 아님 — PK 값 분기형**: `obj[pk]` 있으면(undefined/null 아님) → `updateRows([{pk eq}], 담긴칼럼만[undefined·PK 제외], scope)`(부분 SET·WHERE pk AND scope·테넌트 격리), 없으면 → `insertRows([obj], scope)`(새 행·PK 자동·scope 각인). PK 메타 자동=0050 `primaryKeyField(repo)` 재사용(단일 PK 전제·복합/부재 throw)·실행기 위임(중복 0)·반환 update=obj 반영본/insert=저장 1행. **★ON CONFLICT 기각 실측 근거**: PG `INSERT … ON CONFLICT (pk) DO UPDATE` 는 INSERT 가 PK 값을 실어야 발화(NOT NULL)인데 이 시스템 PK 는 전부 DB 생성이라 새 행은 PK 가 비어 절대 충돌 안 함(항상 insert)·기존 행 노리면 PK 수동 강제(PK-자동 모순)·객체만 받으면 arbiter 가 PK 뿐인데 그 PK 가 위 이유로 불가(2차 unique arbiter 는 충돌 콜백=배열형). → 단일문으로 PK-자동+부분 동시 불가, 앱 코드 PK 값 분기가 유일 단순 경로(직전 멈춤을 받아들여 A안 확정). **기각**: B(전체행+conflict=객체만 요구 위배)·C(미추가=단건 보일러플레이트 남음)·repo.save(PK 자동 가르나 scope WHERE 미경유=테넌트 격리 깨짐)·id 하드코딩(→메타). **분기형 한계 명시**: "PK 값 있는데 행 부재"=update 0 rows(insert 폴백 없음)·이 시스템 PK DB 생성이라 실질 무발생·동시성 원자 upsert 진짜 필요 시 명시 conflict·전체행 별도. **계약**: `queryFor`/`TypedQuery` 순수 추가(기존 배열형 upsert·객체형 insert/update/delete[0050] 시그니처·동작 불변·인자 형태 비중첩)·호환 불가 0·0041~0050 묶어 L2 1회 통보 합류(도메인 중립 메모).
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 query-builder.ts `upsert` 오버로드(`primaryKeyField` 재사용·PK 값 유무 직접 판정 분기) + 객체 upsert it 매트릭스(PK없음→insert·PK있음→부분update·scope 격리·PK 자동 widgetId·복합/부재 throw·타입레벨) 구현 → 완료 게이트 전종(파리티 197/134 불변) → 커밋·push.

## 2026-06-10 · 객체 기반 CRUD 오버로드 구현 (/next)

- **무엇을**: 스펙(2026-06-10-object-based-crud)·ADR 0050 그대로 `query-builder.ts` 에 객체 한 건 CRUD 오버로드 순수 추가. `TypedQuery` 인터페이스 오버로드 +3: `insert(row: Partial<T>): Promise<T>`(기존 배열형 병행)·`update(obj, (c)=>[c.col]): Promise<void>`(기존 값형 병행)·`delete(obj): Promise<void>`(기존 0인자형 병행). 구현은 `as TypedQuery<T>['insert']` 식으로 메서드만 캐스팅(빌더 인터페이스 주석 보존)·런타임 `Array.isArray`/인자 유무 분기·기존 실행기(`insertRows`/`updateRows`/`deleteRows`) 위임(중복 0). 모듈 스코프 헬퍼 2: `primaryKeyField`(repo.metadata.primaryColumns[0].propertyName·복합/부재 안내 throw)·`pkCondition`(객체에서 PK 등식 Condition 조립·PK 누락 안내 throw). update 객체형은 select 가 고른 칼럼만 SET 에 추리고, scope 는 객체형에도 AND 병합. **실측 재확인**: typeorm `EntityMetadata.primaryColumns: ColumnMetadata[]`·`ColumnMetadata.propertyName`(타입 정의)·it 에서 PK 프로퍼티명을 `widgetId`(≠id)로 둬 메타 자동 인식 실증.
- **검증**: 완료 게이트 전종 green — ① build · ② test 197(불변 192 + 빌더 단위 5: insert 단건 위임/1행 반환·update 객체형 PK조건+select 칼럼만 위임·delete 객체형 PK조건 위임·PK 누락 throw·복합 PK throw) · ③ test:it 134(**0041~0048 파리티 126 불변** + 객체 CRUD 8: insert 단건/배열파리티·update 선택칼럼만·delete 단건·PK 자동(widgetId)·PK 누락 throw·복합 PK throw·scope 격리) · ④ depcruise 0위반 · ⑤ dist 실재 · demo:check green. **死 메타 0**: 타입레벨 @ts-expect-error +6(insert/update/delete 값타입·select 칼럼변수 강제) + it 8 로 실 SQL 동작 증명. **화면 무관**(코드 API 전용·데모 N/A). **계약**: 순수 추가(기존 호출 불변·인자 형태 비중첩)·0041~0049·0050 묶어 L2 1회 통보 대기.
- **다음 할 일**: 쿼리 계층 L2 1회 통보(0041~0050 순수 추가 묶음). 또는 STATUS §3 다른 후보(폼/입력 엔진·앱 셸 메타화·인증).

## 2026-06-10 · 객체 기반 CRUD 오버로드 설계 (/design — 코드 0)

- **무엇을**: `queryFor` 타입드 빌더(`query-builder.ts`)에 객체 한 건 CRUD 오버로드를 더하는 설계 — 스펙(2026-06-10-object-based-crud) + ADR 0050. **실측**: typeorm `EntityMetadata.primaryColumns: ColumnMetadata[]`·`ColumnMetadata.propertyName: string`(클래스 프로퍼티명=`Condition.field` 규약과 동일) 타입 정의로 확인 — PK 자동 인식은 `repo.metadata.primaryColumns[0].propertyName`(id 하드코딩 금지). **설계 확정**: ① `insert(row: Partial<T>): Promise<T>` 단건 오버로드(`Array.isArray` 분기·기존 `insertRows([row])` 후 1행 반환) ② `update(obj, (c)=>[c.col]): Promise<void>` 객체 PK형(2인자 분기·obj 에서 PK 읽어 WHERE·select 지정 칼럼만 SET·`updateRows` 위임) ③ `delete(obj): Promise<void>` 객체 PK형(1인자 분기·`deleteRows` 위임) ④ PK 단일 전제(`primaryColumns.length!==1`=복합/부재 안내 throw)·PK 값 누락 throw(§7.6) ⑤ scope AND 병합(객체형도 다른 테넌트 못 건드림). **기각**: 문자열 칼럼명 select(→칼럼변수·타입안전)·이름 분리 메서드(→오버로드·인자형태 비중첩)·id 하드코딩(→메타)·복합 PK 자동(→이번 범위 밖·안내 throw). **계약**: `queryFor`/`TypedQuery` 순수 추가(기존 insert 배열·update 값·delete 0인자 시그니처·동작 불변·인자 형태 비중첩)·호환 불가 0·0041~0049 와 묶어 L2 1회 통보 합류.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 query-builder.ts 오버로드 + PK 헬퍼(`primaryKeyField`) + 객체 CRUD it 매트릭스 구현 → 완료 게이트 전종 → 커밋·push.

## 2026-06-10 · web 표시 슬라이스 설계 — 참조/조인 표시 + 배열 col_type (/design — 코드 0·구현 보류)

- **무엇을**: 백엔드가 0043 에서 만든 표시 자산(`col__display` 인라인·`col_type='array'`)이 web 그리드에서 死메타(소비 0)인 것을 살리는 렌더 설계 — 스펙(2026-06-10-web-display-reference-and-array) + ADR 0049. **실측**: `col__display` web grep 0(백엔드가 인라인하나 그리드는 원본만 렌더)·`array` col_type web 필드타입 0·빌더 드롭다운 0. **설계 확정**: ① 참조 표시=표시명 우선·원본 폴백(셀이 `row[col__display]` 있으면 표시명·없으면 `row[col]`·미매칭도 원본 코드로 정보 손실 0·원본은 툴팁) ② 참조 컬럼 감지=런타임 `${col}__display` 키 존재(추가 메타·계약 0·백엔드가 인라인한 컬럼만 자연 정합) ③ 배열 표시 필드타입 `array`(표시 전용·참조배열=col__display 콤마 분해 칩·비참조=JSON 파싱 칩·파싱 실패 원본 폴백·기존 badge/tag 토큰 재사용·편집기는 후속) ④ 빌더 col_type 'array' 노출(ENTITY_FIELD_TYPE 공통코드 시드 +1=시드 형상 변화=§8.3 계약·L2 통보 대상) ⑤ 시각=기존 토큰만(§7.3 흐릿 금지·하드코딩 hex 0). **구현 보류**: 렌더·상호작용이 본질이라 데모 시각 검증 없이 "동작 확인" 불가(§5.2)·자동 완주 금지 — 사용자가 데모 띄워 구현. **계약**: web 필드타입 +array(additive)·참조 표시는 런타임 감지(메타 0)·시드 +array(구현 시 L2 통보)·백엔드/HTTP/기존 필드타입 0 변경.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: 사용자가 데모(`demo:seed`·`demo:service`·`demo:web`→:4001)에서 구현·확인 — 참조 표시 우선 렌더(columns)·array 표시 필드타입 등록·ENTITY_FIELD_TYPE +array 시드·스모크(참조 표시·배열 칩·빌더 드롭다운). 배열/참조 편집기는 후속 슬라이스.

## 2026-06-10 · 死 메타 정리 2차 골격 구현 — 액션 프레임워크(I-42) (/next)

- **무엇을**: 스펙(2026-06-10-action-framework-and-reserved-meta)·ADR 0048 그대로 백엔드 골격 구현. `shared/action/action-registry.ts` 신설 — `ActionHandler{key,run}` 포트·`ActionContext{logic,input}`·`ActionResult{ok,message?,data?}`·`ActionRegistry`(register[중복 거부]·has·dispatch[미등록 안내 거부·async 라 reject]·keys·키→핸들러 맵·분기 0). 도메인/프레임워크 무지 순수 클래스(NestJS 의존 0). index.ts 에 `export *`(L2 확장점 공개). 버튼 `logic` 메타가 `ActionContext.logic` 으로 흘러 핸들러가 소비하는 소생 경로. **I-43 은 코드 0**(ADR 판정만·STATUS 원장 갱신). **이번 범위=골격+단위 it 까지** — web 버튼→dispatch 와이어·HTTP 엔드포인트는 보류(소비 화면 0=死메타라·데모 확인 필요).
- **검증**: 완료 게이트 전종 green — ① build · ② test 192(불변 187 + action-registry 단위 5: 등록·디스패치·logic/input 소비·logic null 전달·has/keys·미등록 안내 거부·중복 거부) · ③ test:it 126(**★0041~0047 파리티 불변** — 순수 추가) · ④ depcruise 0위반(backend 143+demo 58·shared→platform 역의존 0) · ⑤ dist 실재 · demo:check(web TS) green. **死 메타 0**: ActionRegistry 가 실제 핸들러 등록·디스패치·logic 소비를 단위 it 로 증명(골격 liveness·깡통 아님). **I-42 완전 해소 아님**(web 와이어 보류 — `logic` 화면 경로 0). **화면(web) 미변경**.
- **다음 할 일**: ActionRegistry web 와이어 슬라이스(별도·데모 확인 필요) — 버튼 action/logic→`POST /actions/:key` dispatch 엔드포인트·web 버튼 클릭 핸들러. I-43 메타 소생은 각 큰 기능(폼 엔진·계산 컬럼·동적 master-detail) 사이클. 또는 STATUS §3 다른 후보.

## 2026-06-10 · 死 메타 정리 2차 설계 — 액션 프레임워크(I-42) + 예약 메타 판정(I-43) (/design — 코드 0)

- **무엇을**: 미해결 死메타 I-42·I-43 소생 경로 설계 — 스펙(2026-06-10-action-framework-and-reserved-meta) + ADR 0048. **실측**: web `buttons.ts` 에 action 핸들러 레지스트리 존재(등록된 action 만 렌더 — `action` 은 死메타 아님)·死메타는 `menu_detail_buttons.logic`(자유텍스트 "커스텀 동작/핸들러 키"·소비 0). `action`=클라측이라 web 충분, `logic`=서버측 커스텀 동작 확장점 필요(본질 L2 영역→L1 은 프레임워크만·§8.2). **I-42 설계**: 서버측 `ActionRegistry`(register 중복거부·has·dispatch 미등록안내·keys·키→핸들러 맵·분기 0)+`ActionHandler{key,run}`+`ActionContext{logic,input}`(버튼 logic 이 핸들러 입력으로 흐름=소생 경로)+`ActionResult{ok,message?,data?}`. shared 도메인/프레임워크 무지 순수 인프라·index.ts 공개(L2 확장점). 흐름(web 보류): 버튼→`POST /actions/:key`(보류)→dispatch→handler. **이번 범위=백엔드 골격+단위 it 까지**(web 버튼→dispatch 와이어·HTTP 엔드포인트는 소비 화면 0=死메타라 보류·데모 확인 필요). **I-43 판정**(구현 0): form_editor·form_validator(폼 엔진)·ref_url(폼/참조 링크)·virtual_field(계산 컬럼)·ext_entity·entity_children(동적 master-detail — EntityChildDef 정의 인프라 존재·소비만 미도입) **전부 소생 보류(로드맵 합류)·제거 0**(우발 cruft 아님). **死메타0**: ActionRegistry 가 실제 핸들러 등록·디스패치·logic 소비를 단위 it 로 증명(골격 liveness). I-42 완전 해소 아님(web 와이어 보류)·I-43 판정만. **계약**: 순수 추가(ActionHandler·ActionRegistry·ActionContext·ActionResult 신규 export·L2 확장점)·기존 표면/메타/HTTP/시드/web 0 변경·shared→platform 역의존 0·호환 불가 0.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 백엔드 골격 구현(action-registry + index.ts export + 단위 it) → 완료 게이트 → 커밋·push. web 와이어·HTTP dispatch·폼/계산/동적 master-detail 소생은 각 별도 사이클(데모 확인 필요).

## 2026-06-09 · 검색 동적 옵션 소스(optionSource) 백엔드 구현 (/next)

- **무엇을**: 스펙(2026-06-09-search-option-source)·ADR 0047 그대로 백엔드 구현(재설계 없음). 공통코드 옵션은 기존 `/common-codes/codes` 재사용(추가 0). **엔티티 컬럼 distinct 옵션** 신설: `DynamicEntityStore.distinctValues(entity,column)`=`queryAggregate(repo,{groupBy:[column],aggregates:[],orderBy:[{ref:column,dir:'asc'}]},tenantScope)` 행에서 값 추출(groupBy 가 곧 distinct·새 엔진 0·테넌트 스코프 자체 주입). `GenericDataUseCase.distinctOptions(entity,column)`+`OptionItem{value,label}` — 엔티티 resolve(미등록=null=404)·컬럼이 비즈니스 컬럼인지 검증(아니면 §7.6 안내 400)·`guarded` 로 store 호출·null/빈값 제외·`{value:String(v),label:String(v)}` 매핑. `GET /data/:entity/options/:column` 엔드포인트(3세그먼트라 `:entity/:id` 와 충돌 0). **web 소비(보류)**: OptionSource 등록·검색 select fetch·렌더는 화면 검증 필요 — 미구현(데모 확인 필요).
- **검증**: 완료 게이트 전종 green — ① build · ② test 187(불변 — distinct 는 it 로 커버) · ③ test:it 126(**★0041~0046 파리티 + 단일/다중/동적 join 불변** + distinct 옵션 1: 중복 제거·오름차순·null/미지정 제외·없는 컬럼 §7.6 거절·미등록 엔티티 null) · ④ depcruise 0위반(backend 141+demo 58·shared→platform 역의존 0) · ⑤ dist 실재 · demo:check(web TS) green. **死 메타 0**: distinct 옵션 API 가 실제 옵션 반환을 it 로 증명(설정만 한 깡통 아님). **화면(web) 미변경** — OptionSource 등록·렌더는 보류(데모 확인 필요).
- **다음 할 일**: web 소비 슬라이스(별도·데모 확인 필요) — OptionSource 어댑터 등록(공통코드 CodeMap→Option[]·distinct endpoint→Option[])·검색 select fetch·엔티티 distinct 용 새 refType. 또는 STATUS §3 다른 후보.

## 2026-06-09 · 검색 동적 옵션 소스(optionSource) 백엔드 설계 (/design — 코드 0)

- **무엇을**: web 死메타(`OptionSource` 계약·`optionSource:true` 선언만·등록 0) 해소를 위한 백엔드 원격 옵션 API 설계 — 스펙(2026-06-09-search-option-source) + ADR 0047. **실측**: 공통코드 그룹 옵션은 **이미 `/common-codes/codes?groups=` 가 서빙**(CodeMap) → 새 백엔드 0(§3.5 중복 금지). 백엔드 새 가치 = **엔티티 컬럼 distinct** 옵션 `GET /data/:entity/options/:column`→`OptionItem[]`. store `distinctValues(entity,column)`=`queryAggregate(groupBy=[column],aggregates=[])` 재사용(groupBy 가 곧 distinct·새 엔진 0)·use case `distinctOptions`(컬럼 검증·null/빈값 제외·매핑)·컨트롤러 3세그먼트 경로(`:entity/:id` 와 충돌 0). **web 보류**: OptionSource 등록·검색 select fetch·렌더·엔티티 distinct 용 새 refType 은 화면 시각 검증 본질 → 설계만(데모 확인 필요·§5.2). **계약**: 순수 추가(신규 HTTP·포트 메서드 internal·OptionItem internal)·index.ts 공개 표면/기존 HTTP/와이어/시드/web 0 변경·shared→platform 역의존 0·호환 불가 0(L2 통보 불필요). **死메타0**: distinct API 가 실제 옵션 반환을 it 로 증명(테넌트 격리·미등록 404·없는 컬럼 안내·인젝션 거부)·★0041~0046 파리티 it 불변.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 백엔드 구현(store distinctValues → use case distinctOptions → DataController 엔드포인트 → it) → 완료 게이트 → 커밋·push. web 소비는 별도 슬라이스(데모 확인 필요).

## 2026-06-09 · 다중 join 체인 + 동적 엔티티 join 구현 (/next)

- **무엇을**: 스펙(2026-06-09-multi-join-and-dynamic-join)·ADR 0046 그대로 구현(재설계 없음·스파이크 GO 확정). **s1(IR+실행기)**: `query-spec.ts` `JoinOn` leaf 에 `leftAlias?`/`rightAlias?` 순수 추가(미지정=기존). `query-runner.ts` `renderJoinOn` 좌변 `${on.leftAlias ?? ALIAS}`·우변 `${on.rightAlias ?? joinAlias}`(alias 미지정 글자단위 동형=파리티), `queryJoinPage(repoA, JoinSpec|JoinSpec[], spec, scope)` 배열 확장 — 각 join 마다 inner/leftJoin+그 join 별칭 스코프(파라미터 prefix `jbs${index}` 격리), 모든 join 의 select 평탄 병합(flatMap), 단일=길이1 배열로 정규화(기존 SQL 동형). **s2(빌더 가변 튜플)**: `query-builder.ts` `TypedJoinQuery<A,B,Inlined>`→가변 튜플 `<E extends readonly ObjectLiteral[], Inlined>` 일반화(0045 단일=2엔티티 진입은 spread 로 그대로 성립)·`.join<N>`→`<readonly [...E,N]>` 누적·콜백 `(...cols: AliasColsTuple<E>)`·`AnyAliasRefOf<E>`(select 값타입 보존 형식)·`HeadOf<E>`. `on()` 이 `refParts` 로 alias 까지 적재(단일 join SQL 동형·체인 alias-aware ON). `makeJoinQuery` 가 joins[]·colsList[] 누적, 빌더 select 는 joins[0]에 실어 실행기가 평탄 병합. **s3(동적 join)**: 포트 `DynamicJoinSpec`+`findPageJoined(entityName, DynamicJoinSpec|[], spec)`(index.ts 미노출=internal), TypeOrmDynamicEntityStore 가 `j.entity`→`require(entity).def.tableName` 해석 후 `queryJoinPage` 위임·테넌트 스코프 자체 주입. **死메타 아님**: 빌더 위임 단위 단언을 새 형태(배열+on alias)로 갱신(단일 join SQL 동형이라 파리티 it 불변).
- **검증**: 완료 게이트 전종 green — ① build · ② test 187(불변 186 + 다중 join 위임 1 + **타입레벨 @ts-expect-error**: 기존 3 + 신규 3[2튜플 콜백에 세 번째 alias 거부·후속 ON 의 prior alias 없는 컬럼 거부·3엔티티 positive 값타입 진화 amt:number/grade:string]) · ③ test:it 125(**★0041~0045 파리티 110 + 단일 join 11 기대값 불변** + 다중 join 3[IR 체인 inner b+left c·체인 ON b.tier=c.tier·두 단계 표시 인라인·스코프 격리·count 무증식 / 빌더 3엔티티 누적 alias where·orderBy·select / 빌더 one A·B·C 별칭] + 동적 join 1[두 동적 엔티티 findPageJoined 표시 인라인·무매칭 null·alias 한정 where·테넌트 격리]) · ④ depcruise 0위반(backend 141+demo 58·shared→platform 역의존 0) · ⑤ dist 실재 · demo:check(web TS) green. **死 메타 0**: 다중 join 가변 타입=타입레벨, N-way join SQL 구동=it, 동적 join entity→table 해석·실 join=it. **잠재 개선**: `on(b.key, a.fk)` 역순도 alias 적재로 올바른 SQL(0045 는 좌=A 가정·역순이면 잘못된 SQL 이었음 — 기존 it 미핀 경로라 회귀 아님). **화면(web) 미변경**(join HTTP 미노출).
- **다음 할 일**: 쿼리 계층 join 확장 완료(0046). 후속 /design: join HTTP+화면(소비 화면과 동시 출시)·집계+join 조합. L2 통보는 쿼리 계층 0041~0046 묶어 1회(발송 보류·사용자 일괄).

## 2026-06-09 · 다중 join 체인 + 동적 엔티티 join 설계 (/design — 코드 0)

- **무엇을**: 단일 join(0045) 위에 두 능력을 순수 추가하는 설계 — 스펙(2026-06-09-multi-join-and-dynamic-join) + ADR 0046. **(A)다중 join 체인**: `queryFor(repoA).join(repoB,..).join(repoC,..)` 누적 체인·where/orderBy/select/on 콜백이 누적 alias 전부 받음. **★가변 제네릭 TS 타입 실측 스파이크(TS 5.9.3·strict)로 성립 확인 = GO**(보류 아님) — 누적 튜플 `AliasColsTuple<E>={[I in keyof E]:AliasColumns<E[I]>}`+`(...cols)=>R` spread contextual typing 성립·`.join` 누적 `<readonly [...E,N]>`·select 결과 진화 `AnyAliasRefOf<E>={[I in keyof E]:AliasColumns<E[I]>[keyof E[I]&string]}[number]`(값타입 보존 형식 — `AliasColumnRef<E[I],keyof E[I]>` collapse 함정 회피)·negative 4종(인자초과·없는 컬럼·값타입·비-ref) 타입에러·2엔티티 진입도 가변 경로로 깨끗이 성립(0045 단일 호출 불변). 설계: `JoinOn` leaf +`leftAlias?`/`rightAlias?`(미지정=실행기 기본 left=ALIAS·right=join.as=기존 동작=파리티)·`queryJoinPage(repoA, JoinSpec|JoinSpec[], spec, scope)` 배열 확장(단일=길이1·내부 파라미터 prefix 만 join 인덱스 격리·결과 불변)·`on()` 이 alias 적재·빌더 `TypedJoinQuery` 가변 튜플 `<E extends readonly ObjectLiteral[], Inlined>`(0045 `<A,B,Inlined>` 일반화). **(B)동적 엔티티 join**: `DynamicJoinSpec{entity,as,type,on,select}` + `DynamicEntityStore.findPageJoined(entityName, DynamicJoinSpec|[], spec)`·구현이 entity 명을 등록 레지스트리로 실 테이블명 해석 후 `queryJoinPage` 위임(0043 RefSpec/leftJoin·0045 실행기 재사용)·테넌트 스코프 자체 주입(join 대상 domain_id 공유 전제)·문자열 IR 직접(동적은 컴파일 타입 0). **범위 밖**: join HTTP·web 화면(소비 화면 0=깡통 표면 死메타 — 후속)·부등식 ON·right/full outer·동적 타입드 빌더·집계+join. **계약**: 순수 추가 위주(JoinOn alias 옵션·queryJoinPage 배열 오버로드·DynamicJoinSpec·findPageJoined[포트 internal]). `TypedJoinQuery` arity 변경(`<A,B,Inlined>`→`<E,Inlined>`)은 추론 경유라 동작 불변·명시 표기만 영향·쿼리 계층 0041~0046 L2 통보 미발송=라이브 계약 아님이라 이전 부담 0. shared→platform 역의존 0·와이어/시드/web/메타 HTTP 0 변경. **死메타0**: 다중 join 가변 타입=타입레벨, N-way join SQL 구동=it / 동적 join entity→table 해석·실 join=it / ★0041~0045 파리티 it 110 + 단일 join 11 불변 하드 게이트. L2 통보 메모(도메인 중립) ADR 0046 수록·발송 보류(쿼리 계층 0041~0046 묶어 1회).
- **검증**: 문서만이라 코드 영향 0 — 가변 제네릭 스파이크는 `src/shared/query` 에서 일회성으로 돌려 EXIT 0 확인 후 폐기(working tree clean). `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(s1 IR alias 옵션+실행기 배열 확장+다중 join it → s2 빌더 가변 튜플+타입레벨+위임 it → s3 동적 findPageJoined+it, 각 단계 파리티 110 게이트). 이후 join HTTP+화면은 별도 /design 사이클.

## 2026-06-09 · 타입드 join 슬라이스 s2 — queryFor.join 빌더 + on()·and ON 오버로드 (/next)

- **무엇을**: 스펙 §3·§7 + ADR 0045 s2 그대로 join 타입드 빌더 순수 추가(s1 `queryJoinPage` 위임·중복 0). **query-builder.ts**: `TypedQuery.join(repoB, (a,b)=>on(a.fk,b.key), {as,type})` → 별도 `TypedJoinQuery<A,B,Inlined>` 반환. `on(left,right)` 자유함수(두 AliasColumnRef 의 FIELD 추출 → JoinOn 등식). `and`/`or` 를 **오버로드**로 확장 — leaf 가 더 좁은 것 먼저 시도(JoinWhereNode[alias 필수]·JoinOn[등식 전용]·제네릭 WhereNode 순): join where 는 `and(a.x.eq(),b.y.ilike())`(alias 한정), 복합 ON 은 `and(on,on)`, 단일테이블 where 는 기존 그대로. 명시 `<T>` 호출은 제네릭 오버로드로만 해석돼 기존 호출 불변. `AliasColumnRef<T,K>`(16연산자=AliasCondition·asc/desc=JoinSort·값타입 T[K] 강제·환영 `__col` 로 select 별칭 결과타입 운반)·`makeAliasColumns(alias)` Proxy·`refParts`(FIELD/ALIAS_SYM 추출). `TypedJoinQuery`: `.where((a,b)=>JoinWhereNode)`·`.orderBy((a,b)=>JoinSort)`·`.select((a,b)=>{별칭:ColumnRef})`→`InlineOf<S>` 로 결과타입 진화(`page`/`one` 이 `GridPage<A & Inlined>`)·`.page`/`.one` 위임. A 측 alias 단일출처는 query-runner `ALIAS` export 재사용(빌더가 'e' 하드코딩 안 함). 기존 `TypedQuery` 체인·집계 체인 불변.
- **검증**: 완료 게이트 전종 green — ① build · ② test 186(불변 182 + join 빌더 위임 3: join→where→orderBy→select→page JoinSpec+JoinQuerySpec 위임·복합 ON and+기본 left+select 빈배열·one=page(1,1) 첫행/null + **타입레벨 @ts-expect-error 3종**: select 별칭 결과타입 출현(positive)·B 없는 컬럼 거부·ON 좌변 keyof A 거부·where 값타입 강제) · ③ test:it 121(**★0041~0044 파리티 it 110 기대값 불변** + join s1 8 + 빌더 e2e 3: left+select 인라인·inner+복합 ON+where 양쪽+orderBy B·one 별칭 인라인) · ④ depcruise 0위반(backend 141+demo 58) · ⑤ dist 실재 · demo:check(web TS) green. **死 메타 0**: 빌더 staged 타입을 타입레벨로, 빌더가 실제 inner/left·복합 ON·양쪽 where·별칭 인라인 SQL 을 구동함을 e2e it 로 증명. **and/or 오버로드 안전성**: AliasCondition 은 alias 필수라 단일테이블 Condition 과 disjoint·JoinOn 은 등식 전용이라 충돌 0 — 기존 단위 182 통과로 증명. **화면(web) 미변경**(join HTTP 미노출).
- **다음 할 일**: 쿼리 계층 5종(0041~0045) 완료 — L2 채널에 ADR 0041·0042·0043·0044·0045 **1회 통보**(전부 순수 추가·기존 동작/타입 불변·코드 API·빌더 전용·HTTP 미노출). 이후 후속 /design: 다중 join(체인)·동적 엔티티 join·집계/join HTTP+화면(소비 화면과 동시 출시).

## 2026-06-09 · 타입드 join 슬라이스 s1 — JoinSpec IR + 실행기 join 경로 (/next)

- **무엇을**: 스펙 §3·§7 + ADR 0045 s1 그대로 join IR + 실행기 순수 추가(queryPage/queryAggregate 무변경). **query-spec.ts**: `JoinType`(inner/left)·`JoinOn`(`{leftField,rightField}` | `{and}` — 컬럼=컬럼 등식 트리)·`JoinSelectItem`(alias·field·as)·`JoinSpec`(table·as·type·on·select)·`AliasCondition`(alias 한정 leaf)·`JoinWhereNode`(alias 조건 AND/OR 트리)·`JoinSort`(alias·field·dir)·`JoinQuerySpec`(where·orderBy·page·size) 추가. **query-runner.ts**: `queryJoinPage(repoA, join, spec, scope)` 신설 — `repoA.createQueryBuilder(ALIAS)` + `JOIN_METHOD` 레지스트리(inner→innerJoin·left→leftJoin·분기 아님) + ON=`renderJoinOn`(등식 트리, 복합 AND 괄호) + **B측 스코프를 ON 에 병합**(같은 테넌트만 매칭·행 비증식) + select 별칭 `addSelect` + `applyJoinWhere`(alias 한정 트리를 operators 레지스트리 `toHavingSql/toHavingParams` 로 렌더 — 비교의미 단일출처·A측 스코프 최상위 병합) + `applyJoinOrder`(A컬럼=`e.col` 직접·B컬럼=addSelect 별칭 정렬, distinct 래퍼 충돌 회피) + `getRawAndEntities` 로 select 별칭 인라인 병합(미매칭 null). 테이블·컬럼·별칭·정렬키=`assertSafeIdentifier`, where 값=operators 바인딩(인젝션 0). 스코프 키=컬럼명 규약(0043 동형). **빌더 `.join`·`on()` 은 s2**(이번은 IR 직접 구성 it 로 실행기 증명).
- **검증**: 완료 게이트 전종 green — ① build · ② test 182(불변) · ③ test:it 118(**★0041~0044 파리티 it 110 기대값 불변** + 신규 join 8: left[무매칭 유지·별칭 null·매칭 인라인]·inner[무매칭 제외]·복합 ON[and 양등식·단일ON 이면 포함될 e5 제외로 AND 증명]·where 양쪽[amount+region ILIKE 교집합]·orderBy 양쪽[B desc+A asc 복합]·select 미지정[A행만]·스코프 격리[A·B 양쪽·count 비증식]·식별자 인젝션 거부) · ④ depcruise 0위반(backend 141+demo 58) · ⑤ dist 실재 · demo:check(web TS) green. **死 메타 0**: JoinSpec/JoinOn/JoinWhereNode/JoinSort/JoinSelectItem 이 실제 inner/left join·복합 ON·양쪽 where·양쪽 정렬·별칭 인라인 SQL 을 구동함을 it 매트릭스로 증명(범용 도메인 중립 두 엔티티 q_ref_entry↔q_ref_owner). **화면(web) 미변경**(join HTTP 미노출).
- **다음 할 일**: 슬라이스 s2(queryFor.join 타입드 빌더 + on() 자유함수 + and ON 오버로드 + alias 컬럼 접근자 + 타입레벨 @ts-expect-error[결과 타입·없는 컬럼] + 위임 it). 파리티 110 게이트. 쿼리 5종(0041~0045) 완료 후 L2 1회 통보.

## 2026-06-09 · queryFor 타입드 join 설계 — 단일 join·칼럼변수 ON (/design — 코드 0)

- **무엇을**: 0041~0044 위에 단일 join 을 순수 추가하는 설계 — 스펙(2026-06-09-queryfor-typed-join) + ADR 0045. 확정 설계 11점 받아쓰기(브레인스토밍 없음): **API**=`queryFor(repoA,scope).join(repoB,(a,b)=>on(a.fk,b.key),{as,type}).where((a,b)=>..).orderBy((a,b)=>..).select((a,b)=>({alias:b.col})).page/.one`(콜백이 양쪽 Columns 둘 받음·where 동형) · **ON**=`on(leftCol,rightCol)` 칼럼변수 등식(복합=`and(on,on)`·식별자만 SQL·dev 문자열 0·등식 고정) · **종류**=inner/left 둘만(TypeORM 네이티브·기본 left·right/full 범위 밖) · **select**=별칭 인라인(0043 `col__display` getRawAndEntities 동형·미지정이면 A 행만) · **결과 타입**=A 엔티티+select 별칭(타입드) · **실행기**=repoA QueryBuilder + inner/leftJoin(repoB 메타데이터 테이블명·ON 식별자 등식) + addSelect 별칭 + applyWhere/applyOrder 양쪽 alias 인지 + getRawAndEntities 병합, **queryPage/queryAggregate 한 줄도 무변경**(파리티) · **빌더**=query-builder 순수 추가(`queryFor.join`→`TypedJoinQuery<A,B>`·`on` export·기존 `TypedQuery` 체인 불변) · **범위**=단일 join 만(다중·동적·HTTP 후속). 실현성은 0043(leftJoin+getRawAndEntities) 선례로 입증 — innerJoin 추가+제네릭 빌더라 재검증 불필요. **死메타0**: inner/left·ON 등식·복합 ON·where 양쪽·orderBy 양쪽·select 인라인·결과 타입(타입레벨)을 단위+it(범용 도메인 중립 두 엔티티)로 증명·★0041~0044 파리티 it 110 불변. **계약**: 순수 추가(비파괴)·신규 export(queryFor.join·on·TypedJoinQuery·JoinSpec)·shared→platform 역의존 0·와이어/시드/web/메타 HTTP 0 변경. L2 통보 메모(도메인 중립) ADR 0045 수록·발송 보류(쿼리 5종 0041~0045 완료 후 1회).
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 join 구현(슬라이스 s1 on+JoinSpec IR+실행기 join 경로+it → s2 queryFor.join 빌더+타입레벨+위임 it, 각 단계 파리티 110 게이트). 쿼리 계층 5종 완료 후 L2 채널에 ADR 0041~0045 1회 통보. 이후 다중 join·집계/join HTTP+화면 별도 /design 사이클.

## 2026-06-09 · 집계 슬라이스5 — queryFor 타입드 빌더 staged 집계 체인 (/next)

- **무엇을**: 스펙 §5.3 + ADR 0044 그대로 타입드 빌더 staged 집계 체인을 `query-builder.ts` 에 순수 추가(런타임은 슬라이스4 `queryAggregate` 위임·중복 0). **TypedQuery<T>** 에 `.groupBy(c => ColumnRef[])` 추가 — 그룹 키를 컬럼 변수로 받아 누적 where·스코프를 이어받은 **별도 `AggregateBuilder<T>`** 로 타입 전이(엔티티 행 터미널 `.page/.one` 이 없어 타입 레벨에서 혼용 차단). **AggregateBuilder<T>**: `.agg(a => AggregateItem[])`(`AggBuilders` 접근자 — count(별칭)=count(*)·count(필드,별칭)=비-null·sum/avg/min/max(필드,별칭), 필드는 keyof T 강제)·`.having(h => HavingNode)`(`HavingColumns` Proxy 가 집계 별칭→`HavingRef` 16연산자·신규 `havingAnd`/`havingOr` 자유함수로 트리)·`.orderBy(o => AggregateSort)`(`AggSortRefs` Proxy 가 그룹키/집계별칭→asc/desc)·`.rows()`=`Promise<AggregateRow[]>`(AggregateSpec 으로 모아 queryAggregate 위임). 그룹 키 추출은 upsert 충돌 컬럼과 동일한 `FIELD` 심볼 경로 재사용. **기존 체인 터미널 타입 불변**(`.groupBy` 안 하면 `GridPage<T>`/`T` 그대로·85 파리티). index.ts 는 `export *` 라 신규 표면 자동 노출(수정 0).
- **검증**: 완료 게이트 전종 green — ① build · ② test 182(불변 179 + 빌더 집계 위임 3: groupBy→agg→having→orderBy 위임·count(field)+having and/or 트리·빈 집계 그룹키만 + **타입레벨 @ts-expect-error 4종**: `.groupBy` 후 집계행 반환·`.groupBy` 후 `.page` 금지·그룹키 문자열 거부·sum 대상 keyof T 강제) · ③ test:it 110(**★0041·0042 파리티 it 85 기대값 불변** + 참조 슬라이스 + 집계 코어 12 + 빌더 e2e 3: where→groupBy→agg→having→orderBy 실 SQL·count(field)+복합그룹+having and/or 트리·스코프 격리) · ④ depcruise 0위반(backend 140+demo 58) · ⑤ dist 실재 · demo:check(web TS) green. **死 메타 0**: 빌더 staged 타입을 타입레벨로, 빌더가 실제 그룹별 집계 SQL 을 구동함을 e2e it 로 증명(선언만 한 깡통 아님). **화면(web) 미변경**(집계 HTTP 미노출).
- **다음 할 일**: 쿼리 계층 마무리 — queryFor 타입드 join(ADR 0045 설계) → join 구현. 쿼리 5종(0041~0045) 완료 후 L2 채널에 ADR 0041·0042·0043·0044·0045 1회 통보. 이후 집계 HTTP+화면 별도 /design 사이클.

## 2026-06-09 · 집계 코어 슬라이스4 — AggregateSpec·queryAggregate·having 레지스트리 단일출처 (/next)

- **무엇을**: 스펙 §5 + ADR 0044 그대로 집계 코어 순수 추가(queryPage 경로 무변경). **query-spec.ts**: `AggregateFn`(count/sum/avg/min/max)·`AggregateItem`(fn·field?·as)·`HavingCondition`/`HavingNode`(집계 별칭 대상 WhereNode 동형)·`AggregateSort`(ref·dir)·`AggregateSpec`(where[0042 재사용]·groupBy·aggregates·having·orderBy)·`AggregateRow`=Record 추가. **operators.ts 단일출처 확장**: 레지스트리 엔트리를 `{findOperator, havingSql(lhs,paramName), havingParams(paramName,value)}` 로 확장 — 한 토큰이 WHERE(FindOperator)·HAVING(SQL 조각) 두 렌더를 갖되 비교 의미는 토큰 한 곳에만. `toFindOperator` 는 `REGISTRY[op].findOperator` 위임으로 **렌더 한 글자도 안 바뀜**(기존 operators 단위·파리티 it 하드 게이트 통과로 증명). `scalarHaving`/`nullaryHaving` 공통 형태 + in/notIn(`:...p` 배열 확장)·between/notBetween(`_lo`·`_hi` 두 파라미터)는 엔트리별. 신규 export `toHavingSql`·`toHavingParams`. **query-runner.ts**: `AGGREGATE_FN` 함수명 레지스트리(분기 아님)·`aggregateExpr`(FN(e.field)·count 무field=COUNT(*))·`aggregateLhsIndex`(집계 별칭/그룹키→집계식, PG 가 HAVING 에서 출력 별칭을 못 받으므로 집계식 치환)·`renderHaving`(트리→단일 HAVING SQL 문자열+바인딩 재귀, and/or 괄호 결합)·`applyAggregateOrder`(ORDER BY 별칭). `queryAggregate(repo, spec, scope)` 신설 — 그룹키 select+addGroupBy(엔티티 전체 select 덮음)·집계식 addSelect·applyWhere 재사용(스코프 최상위 andWhere)·having·orderBy·getRawMany. 함수명·컬럼·별칭·정렬키=레지스트리/assertSafeIdentifier, 값 전부 바인딩. **타입드 빌더 staged 집계 체인은 슬라이스5(이번 제외)** — AggregateSpec IR 직접 + queryAggregate 까지.
- **★집계값 타입 실측 고정**(추측 금지·it 로 증명): node-pg 직렬화 — `count`→문자열(bigint)·`sum(int)`→문자열(bigint)·`sum(numeric)`→문자열(numeric)·`avg`→문자열(numeric)·`min/max(int)`→**숫자**(int4)·`min/max(numeric)`→문자열. 혼합 타입이라 **임의 숫자 변환 안 함**(numeric 정밀도 보존) — `AggregateRow`=Record<string,unknown> 로 원본 유지, 호출자가 의미에 맞게 해석(방침을 query-spec 주석 한 곳에 고정·it 가 측정값 lock). count(*)≠count(field)(비-null 수)도 실측.
- **검증**: 완료 게이트 전종 green — ① build · ② test 179(불변 173 + operators having 렌더 단위 6: 스칼라 기호·like 계열·in/notIn `:...p`·between `_lo/_hi`·isNull/isNotNull 무파라미터·16종 having 렌더 死메타0) · ③ test:it 107(**★0041·0042 파리티 it 85 기대값 불변** + 참조 슬라이스 95 유지 + 신규 12: 집계값 타입 실측·count(*)/count(field)·sum/avg/min/max 그룹값·groupBy 복합·having gt/between/and-or/in/isNotNull·집계 정렬·where+집계·스코프 격리·식별자 인젝션 거부) · ④ depcruise 0위반(backend 140+demo 58) · ⑤ dist 실재 · demo:check(web TS) green. **死 메타 0**: 5집계함수·groupBy 단일/복합·having 16연산자/and-or·집계 정렬을 it 매트릭스로 실 SQL 증명. **having 레지스트리 확장이 기존 16연산자 불변 논거**: toFindOperator 가 동일 findOperator 함수를 위임 호출 → 형상 불변(operators.spec 16종 테스트 통과)·실 SQL 불변(파리티 it 85 통과). **화면(web) 미변경**(집계 HTTP 미노출).
- **다음 할 일**: 슬라이스5(타입드 빌더 staged 집계 체인 — `.groupBy()` 후 `AggregateBuilder<T>` 타입 전이·`.agg().having().rows()` 집계행 반환·`@ts-expect-error` 미혼용 타입레벨 단위 + 위임 it, 기존 체인 터미널 타입 불변). 쿼리 4종 완료 후 L2 채널에 ADR 0041·0042·0043·0044 1회 통보. 이후 집계 HTTP+화면 별도 /design 사이클.

## 2026-06-09 · 참조/조인 슬라이스3 — 배열 참조 해석(다값 표시·EXISTS 검색·string_agg 정렬·::jsonb 가드) (/next)

- **무엇을**: 스펙 §10 슬라이스3 + ADR 0043 배열 갈래 구현. **문서 선정합**: ADR 0043·스펙 §4.1/§4.3 의 "JSON 배열 타입"을 `col_type='array'`(PG text·JSON 문자열 배열 `["v1","v2"]`·§3-3 가드)로 구체화(가정→명시), 이름 근거(가드·string_agg·jsonb_array_elements_text·ANY 가 전부 배열 전용이라 `array` 가 의미 정합·`json` 은 객체까지 과대약속)·빌더/web 노출 보류(死메타 방지) 수록. **메타**: `ColType` 유니온 +`'array'`(순수 추가·기존 6종·ENTITY_FIELD_TYPE 시드 불변). **판별 단일 출처**: `dynamic-schema.isArrayColType(colType)` 한 곳(분기 흩지 않음) + `PG_TYPE_BY_COL_TYPE['array']='text'`. **ColType 소비처 동기화**(컴파일 강제): screen-sync `MENU_COL_TYPE['array']='string'`·`GRID_EDITOR['array']='text'`, grid-options `fieldSpecOf` 의 ilike 분기에 array 합류(그리드 검색이 표시명 EXISTS 로 내려가게), row-codec 은 default(문자열 passthrough)라 무변경. **store**: `buildRefSpecs` 가 `isArrayColType` 로 kind 결정(array↔single). **query-runner(데이터 주도 확장)**: 갈래별 SQL 전략 레지스트리 `REF_KIND`(single/array)로 분기 1개를 데이터화 — `applyDisplay`(단일=leftJoin+addSelect·배열=상관 string_agg 서브쿼리 addSelect)·`searchSql`(단일=조인.표시 ILIKE·배열=EXISTS ... ILIKE). 가드 `arrayGuard(col)`=`CASE WHEN col ~ '^\s*\[' THEN col::jsonb ELSE '[]'::jsonb END`·매칭 `valueField = ANY(SELECT jsonb_array_elements_text(GUARD(e.col)))`. 테이블·컬럼·별칭·스코프키는 `assertSafeIdentifier`, 값(`:dom`·`:q`)만 바인딩. 실행기 여전히 하나·refs 비면 getMany 파리티 그대로. 정렬은 단일·배열 모두 표시 별칭(string_agg alias) 기준.
- **검증**: 완료 게이트 전종 green — ① build · ② test 173(불변) · ③ test:it 95(**★0041·0042 파리티 it 85 기대값 불변** + 슬라이스1 sync + 슬라이스2 단일 5 + 신규 4: query-runner-ref 배열 3[다값 콤마·가드 invalid/null/빈 흡수·일부 미매칭·미매칭 null 폴백·count 무증식 / EXISTS 검색 부분일치·invalid 행 무오류 / string_agg 정렬 null 뒤로] + dynamic-entity 배열 표시 해석 1[store→runner 전 경로: col_type array→kind array 조립·다값 표시·원본 보존·표시명 EXISTS 검색 — isArrayColType 死메타 아님 증명]) · ④ depcruise 0위반(backend 139+demo 58) · ⑤ dist 실재 · demo:check(web TS) green. **死 메타 0**: `array` col_type 이 실제 string_agg 표시·EXISTS 검색·정렬·::jsonb 가드를 구동함을 it 매트릭스로 증명(백엔드 liveness). **빌더 드롭다운·web json-array 표시/편집 필드타입은 의도적 보류**(별도 web 슬라이스 §4.6 — 지금 노출 시 핸들러 0=死메타). **화면(web) 미변경**.
- **다음 할 일**: 슬라이스4(집계 코어 — AggregateSpec·queryAggregate·operators havingSql 확장, 5함수·groupBy·having it, 파리티 85 게이트) → 5(타입드 빌더 staged 집계 체인). 쿼리 4종 완료 후 L2 채널에 ADR 0041·0042·0043·0044 1회 통보.

## 2026-06-09 · 참조/조인 슬라이스2 — 단일 참조 해석(표시·검색·정렬) (/next)

- **무엇을**: 스펙(2026-06-09-reference-join-and-aggregate) §10 슬라이스2 구현. 슬라이스1에서 깐 참조 메타 3컬럼을 동적 `/data` 경로에서 실제 SQL 로 해석한다(순수 추가). **shared/query**: `query-spec.ts` 에 범용 `RefSpec`(column·kind·refTable·valueField·displayField·displayAlias) 타입 추가. `query-runner.ts`: `queryPage` 에 `refs: RefSpec[] = []` 인자 확장 — **refs 비면 기존 getMany 경로 그대로**(파리티 보존), 비면 ref 컬럼마다 `leftJoin(refTable, refN, 'refN.valueField = e.column AND refN.<scope키>=:param')` + `addSelect('refN.displayField', 'col__display')` 후 `getRawAndEntities()` 로 실행해 raw 가상 컬럼을 같은 순서 엔티티에 인라인 병합(미매칭=null 폴백). 참조 컬럼 검색은 `refN.displayField ILIKE :q`(표시명 부분일치), 정렬은 addSelect 표시 별칭 기준(조인 컬럼 직접 정렬은 페이징 distinct 래퍼와 충돌→별칭 정렬로 회피). raw SQL 식별자 경계 가드(`assertSafeIdentifier`)를 runner 에 신설(shared→platform 역의존 금지라 dynamic-schema 의 SAFE_IDENTIFIER 재사용 불가 — SQL 인터폴레이션 지점의 자체 가드, 값은 전부 바인딩). **store(out-어댑터)**: `buildRefSpecs(entry)` 신설 — entity_columns 참조 3컬럼이 다 채워진 단일 컬럼을 RefSpec 으로 조립, ref_entity 를 등록 레지스트리로 실 테이블명으로 푼다(미등록 대상=표시 생략·원본값 폴백). `findPage` 가 주입. **generic-data·포트 시그니처 무변경**(store 가 흡수). deriveGridSpec 무수정 — ref 컬럼은 string colType 이라 이미 검색(ilike)·정렬 화이트리스트에 포함되고 실행기가 표시 표현식으로 치환. **배열 참조는 슬라이스3**(kind 'array' 는 타입에만·store 미생성).
- **검증**: 완료 게이트 전종 green — ① build · ② test 173(불변) · ③ test:it 91(**★0041·0042 파리티 it 85 기대값 불변** + 슬라이스1 sync 86 + 신규 5: query-runner-ref it 4[표시 인라인·미매칭 null·테넌트 격리 조인·표시명 검색 ILIKE·표시명 정렬·unique 조인 count 정확] + dynamic-entity 참조 표시 해석 it 1[store→runner 전 경로: 값≠표시 조인·미매칭 null·원본 컬럼 보존·표시명 검색 — buildRefSpecs 死메타 아님 증명]) · ④ depcruise 0위반(backend 139+demo 58, shared→platform 역의존 0) · ⑤ dist 실재 · demo:check(web TS) green. **死 메타 0**: 메타(ref 3컬럼)가 실제 조인·표시·검색·정렬을 구동함을 it 매트릭스로 증명. **화면(web) 미변경** — `/data` items 에 `col__display` 인라인 추가(비파괴)까지가 이번 범위, 표시 우선 렌더는 별도 web 슬라이스(스펙 §4.6).
- **다음 할 일**: 슬라이스3(배열 참조 — col_type JSON 배열 판별·::jsonb 캐스팅 가드·string_agg 표시·EXISTS 검색·표시문자열 정렬, 파리티 85 게이트) → 4(집계 코어 AggregateSpec·queryAggregate·operators havingSql) → 5(타입드 빌더 staged 집계 체인). 쿼리 4종 완료 후 L2 채널에 ADR 0041·0042·0043·0044 1회 통보.

## 2026-06-09 · 참조/조인 슬라이스1 — 참조 메타 + sync 전파 (/next)

- **무엇을**: 스펙(2026-06-09-reference-join-and-aggregate) §10 슬라이스1 구현. entity_columns·menu_columns·menu_detail_columns 에 참조 메타 3컬럼(ref_entity·ref_value_field·ref_display_field) 순수 추가(nullable) — ORM 엔티티 3종 + 도메인(EntityColumnDef·MenuColumn) + 매퍼(EntityDefMapper toColumn/fromNewColumn·menu.mapper columnFields/assignNewColumnFields) + 입력 타입(NewEntityColumnDef·NewMenuColumn) 전 경로. composeSyncScreen 이 비즈니스 컬럼의 참조 3필드를 SyncColumnSpec 으로 옮기고(표준 컬럼은 null), sync-entity-screen 의 createColumn 위임이 menu_columns 로 전파(term·0042 동형). menu_detail_columns 는 columnFields 동형 매퍼를 공유하므로 같은 3컬럼 추가(§3.10 — 빌드가 강제). **死 메타 아님**: web 빌더에 ref 입력 칸은 미생성(이번 범위 아님), 해석(표시·검색·정렬)은 슬라이스2·3에서 소비 — 진행 중. sync 전파 자체는 it 로 동작 증명.
- **검증**: 완료 게이트 전종 green — ① build · ② test 173(screen-sync 참조 전파 단위 +1: 참조 3컬럼 옮김·미선언 null·표준 null) · ③ test:it 86(**★0041·0042 파리티 it 85 기대값 불변** + sync 참조 전파 it +1: menu_columns ref 3컬럼 전파·미선언 null·재동기화 멱등) · ④ depcruise 0위반(backend 138+demo 58) · ⑤ dist 실재. 7개 spec 헬퍼(EntityColumnDef·MenuColumn 리터럴)에 ref 3필드 null 채움(컴파일 정합). **화면(브라우저) 미확인** — web 빌더 칸 미생성이라 이번 슬라이스는 화면 무변경.
- **다음 할 일**: 슬라이스2(단일 참조 — RefSpec·queryPage refs 인자·getRawAndEntities 분기·deriveGridSpec/gridRawToSpec ref 인지·표시·검색·정렬 it, 파리티 it 85 게이트) → 슬라이스3(배열) → 4(집계 코어) → 5(타입드 빌더). 쿼리 4종 완료 후 L2 통보.

## 2026-06-09 · 쿼리 계층 마무리 설계 — 참조/조인 + group-by/집계 (/design — 코드 0)

- **무엇을**: 0041·0042 코어 위에 두 능력을 순수 추가하는 설계 — 스펙(2026-06-09-reference-join-and-aggregate) + ADR 0043(참조/조인)·0044(집계, 분리). **PART A 참조/조인**: entity_columns 참조 3컬럼(ref_entity·ref_value_field·ref_display_field) 신설·sync 로 menu_columns 전파(term·0042 동형). FK 금지 준수 — TypeORM 관계 0, 메타 주도 SQL leftJoin(테이블·컬럼·ON=메타+SAFE_IDENTIFIER·값만 바인딩). shared→platform 역의존 0(호출자가 메타→범용 RefSpec[] 조립해 queryPage 에 주입). 실행기는 여전히 단일 경로 — refs 비면 기존 getMany(85 파리티), 있으면 ref.kind 데이터주도 분기 1개: 단일=leftJoin+addSelect+getRawAndEntities 인라인 병합(`col__display`)·배열=상관 스칼라 서브쿼리(string_agg·EXISTS·::jsonb 가드). 표시·검색(ILIKE)·정렬 전부 SQL. 미매칭=null 폴백(클라 원본값). `/data` items 에 `col__display` 인라인 추가(기존 필드 불변=비파괴). **PART B 집계 코어**: 별도 AggregateSpec(groupBy·count/sum/avg/min/max·having)·queryAggregate 실행기·타입드 빌더 staged 집계 체인(.groupBy 후 AggregateBuilder 로 타입 전이·집계행 반환, 기존 체인 터미널 타입 불변=85 파리티). having=operators 레지스트리 엔트리에 havingSql 렌더 추가(비교 의미 단일 출처·raw 비교기호 레지스트리 내부에만). HTTP 미노출(집계 엔드포인트+화면은 별도 사이클 — 화면 UX 0이라 깡통 표면=死메타 방지). 사용자 합의 갈림길 8: 해석=SQL JOIN 단일경로·단일+배열 둘 다·표시·검색·정렬 전부·메타=별도 3필드·와이어=인라인·집계=별도 AggregateSpec·빌더 staged·집계 HTTP 미노출. **★실측 고정 3종**(추측 금지·`_test` DB 일회성 스파이크 5케이스 통과 후 폐기·영구 코드 0): ① getRawAndEntities 가 addSelect 가상컬럼(`col__display`)을 raw 로 실어 entity 병합 가능(getMany 는 버림→참조 쿼리만 분기) ② 단일 leftJoin(value_field unique 전제) getCount 정확·행증식 0 ③ ::jsonb 가드(`CASE WHEN col ~ '^\s*\[' THEN col::jsonb ELSE '[]'::jsonb END`)로 invalid/null 흡수·string_agg/EXISTS 무오류. TypeORM 0.3.x leftJoin/addSelect raw 조각 수용은 context7 확인. **死메타0**: 단일/배열×표시·검색·정렬+집계 5함수·groupBy·having·빌더 staged(타입레벨)를 단위+it 매트릭스로 증명(스펙 §8)·★0041·0042 파리티 it 85 기대값 불변(참조/집계 없는 경로) 하드 게이트. **계약**: 순수 추가·entity_columns/menu_columns +3컬럼(nullable)·`col__display` 인라인·queryPage refs 인자·신규 export — 와이어/시드/web/필드타입/메타 HTTP 형상 0 변경·호환 불가 0. L2 통보 메모(도메인 중립) ADR 0043·0044 각각 수록·발송 보류(쿼리 4종 완료 후 1회).
- **검증**: 문서만이라 코드 영향 0 — 검증 스파이크는 돌린 뒤 삭제(working tree clean). `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(스펙 §10 슬라이스 — 1메타+sync→2단일참조→3배열참조→4집계코어→5타입드 빌더, 각 단계 파리티 it 85 게이트) → 완료 게이트 + 데모 스모크(참조 표시·검색·정렬). 이후 집계 HTTP+화면 별도 /design 사이클. 쿼리 4종 완료 후 L2 채널에 ADR 0041·0042·0043·0044 1회 통보.

## 2026-06-09 · 쿼리 계층 완성 구현 — 연산자 16종·AND/OR 트리·타입드 빌더 (/next)

- **무엇을**: 스펙(2026-06-09-query-builder-and-full-operators)·ADR 0042 그대로 구현(재설계 없음). **슬라이스1**: `operators.ts` 에 7종 추가(gt→MoreThan·lt→LessThan·notLike→Not(Like)·notIlike→Not(ILike)·notIn→Not(In)·notBetween→Not(Between)·isNotNull→Not(IsNull)) — 16종·raw 비교기호 0·not* 와일드카드 미부착. `query-spec.ts`: QueryOp +7토큰·`WhereNode<T>=Condition|{and:[]}|{or:[]}` 신설·`QuerySpec.where` 를 `Condition[] | WhereNode` 유니온 확장(Condition[]=암묵 AND 비파괴). `query-runner.ts`: `buildWhere` 를 재귀 트리 변환기(`normalizeWhere`[Condition[]→{and}·빈/단일자식 평탄화] + `nodeToCriteria`[leaf→FindOperator 객체리터럴·and/or→Brackets])로 교체, reads·update·delete 를 **QueryBuilder 한 경로**로 통일(스코프=최상위 andWhere·조건 전무 시 .where 미호출). 소비자 3종은 시그니처 불변이라 무수정. **슬라이스2·3**: `query-builder.ts` 신설 — `queryFor(repo,scope)` + Proxy 컬럼 접근자 c(get 트랩 런타임 키 캡처) + `and()/or()` 자유함수 + ColumnRef 16 연산자 메서드(값 타입=T[K] 강제·like 계열 문자열 컬럼 한정·isNull/isNotNull 무인자) + 복합 orderBy + page/one/insert/update/delete/upsert 터미널(기존 runner 위임·로직 중복 0·upsert 충돌컬럼은 심볼 키로 추출). queryOne 시그니처를 트리 허용으로 확장. index.ts 에 query-builder export 추가(순수 추가). **계약**: 와이어/시드/web/필드타입/메타 0 변경·shared→platform 역의존 0.
- **검증**: 완료 게이트 전종 실측 green — ① build · ② test 172(operators 16종 형상·normalizeWhere 순수 정규화·가짜 QueryBuilder 메커니즘·빌더 위임·**값타입 강제 @ts-expect-error 타입레벨**) · ③ test:it 85(**★0041 파리티 72 기대값 불변** + 신규 13: 7종 연산자·AND/OR·중첩·평탄화·트리 update/delete·같은컬럼 양쪽범위) · ④ depcruise 0위반(backend 138+demo 58) · ⑤ dist 실재 · demo:check(web TS) green. **파리티 회귀 0**: 실행기를 repo.find→QueryBuilder 로 전면 재작성한 뒤에도 기존 통합 it 72개가 결과 그대로(update/delete QueryBuilder+FindOperator 객체리터럴 경로 실 SQL 동작 확인). **死 메타 0**: 스펙 §8 매트릭스 전 칸 실측 통과. **잠재버그 수정 1**: 같은 컬럼 양쪽범위(_gte+_lte)가 과거 last-wins(상한만)였으나 트리 andWhere 체인으로 둘 다 적용 — 기존 it 미핀 경로라 회귀 아님. **화면(브라우저) 미확인** — 데모 그리드 스모크는 사용자 몫. 관련 커밋 a22ea24·d24e7b0.
- **다음 할 일**: 사용자 데모 그리드 재확인(demo:seed→demo:service+demo:web→:4001 검색·정렬·페이징 그대로 — 실행기 재작성이 그리드 경로에 닿음) + L2 채널에 ADR 0042 통보 메모 전달(순수 추가·결과 동일·선택 채택). 이후 후속 슬라이스(조인/reference 해석·group-by 집계·표시명 검색/정렬·그리드 URL키에 gt/lt 범위·복합 정렬 노출 — 별도 ADR, 0041·0042 코어 위) 또는 STATUS §3 다른 후보.

## 2026-06-09 · 쿼리 계층 완성 설계 — 연산자 16종·AND/OR 트리·타입드 빌더 (/design — 코드 0)

- **무엇을**: 0041 코어 위에 세 층을 순수 추가하는 설계 — 스펙(2026-06-09-query-builder-and-full-operators) + ADR 0042. (A) **연산자 16종**: operators.ts 에 7종 추가(gt→MoreThan·lt→LessThan·notLike→Not(Like)·notIlike→Not(ILike)·notIn→Not(In)·notBetween→Not(Between)·isNotNull→Not(IsNull)) — 전부 FindOperator·raw 비교기호 0·not* 와일드카드 미부착. (B) **AND/OR 조건 트리 IR**: `WhereNode<T>=Condition|{and:[]}|{or:[]}`, `QuerySpec.where` 를 `Condition[] | WhereNode` 로 유니온 확장 — 기존 Condition[]=암묵 AND 비파괴(0041 소비자·grid-to-spec·와이어 무변경). (C) **타입드 플루언트 빌더(정적 전용)**: `queryFor(repo,scope)` + Proxy 컬럼 접근자 c(런타임 키 캡처) + and/or 자유함수 + 16 연산자 메서드(값 타입을 컬럼 타입으로 강제) + 복합 정렬 + 동일 진입점 CRUD(기존 runner 함수 위임·로직 중복 0). 사용자 합의 갈림길: **실행기=QueryBuilder 한 경로 통일**(context7로 TypeORM 0.3.x QueryBuilder.where 가 FindOperator 객체리터럴 수용 확인 → 통일해도 연산자 레지스트리 재사용·SQL 프래그먼트 이원화 0)·**Proxy 접근자**·**CRUD 빌더 진입점+위임**·**7종 코드 API 전용(그리드 와이어 보존)**·빈/단일자식 평탄화·중첩 무제한. **계약**: 순수 추가(비파괴) — QuerySpec.where 유니온 확장·신규 export(7토큰·WhereNode·query-builder.ts)·와이어/시드/web/필드타입/메타 0 변경·shared→platform 역의존 0. L2 통보 메모(도메인 중립) ADR 0042 수록. **死 메타 0**: 16 연산자·and/or 그룹(중첩)·평탄화·복합 정렬·CRUD·값타입 강제(타입레벨)가 단위+it 매트릭스로 동작 증명 — 성공 기준 명시. **★0041 파리티 it 72개는 하드 게이트** — 실행기 전면 재작성 후에도 기대값 그대로 통과해야 하며, 결과가 달라지면 기대값 수정이 아니라 회귀로 보고하고 멈춘다(이번은 의도된 동작 변경 아님).
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(스펙 §10 슬라이스 — 연산자 7종+WhereNode+실행기 통일[파리티 it 게이트] → 타입드 빌더+타입레벨 테스트 → CRUD 위임+it 매트릭스 → 데모 스모크) → 완료 게이트 + 회귀 0 → L2 채널에 ADR 0042 통보. 이후 후속(조인/표시명 해석·집계·그리드 gt/lt 노출 — 별도 ADR).

## 2026-06-09 · 선언적 쿼리 계층 코어 구현 — 명명 연산자·SQL 푸시다운 (/next)

- **무엇을**: 스펙(2026-06-08-declarative-query-core)·ADR 0041 그대로 구현(I-44 소생). **슬라이스1**(shared/query): `operators.ts`=9종 토큰(eq·ne·gte·lte·like·ilike·in·between·isNull)→FindOperator 단일 레지스트리(raw 비교기호 0)·`query-spec.ts`=QueryOp/Condition/Sort/QuerySpec/Scope 코드 API 타입·`query-runner.ts`=SQL 실행기(queryPage[count→clamp→find]·queryOne·insert/update/delete/upsert, 정적/동적 repo 동일 경로, 스코프 마지막 병합으로 테넌트 격리). **슬라이스2**: `grid-to-spec.ts` 매퍼(URL키 화이트리스트→QuerySpec, contains=%v%·exact·number·date 값 변환으로 대소문자/날짜 보존)·`deriveGridSpec`(entity_columns 파생)·정적 GRID_SPEC 2종. generic-data·list-common-codes·manage-entity-defs 를 인메모리 load-all→저장소 SQL 페이지(findPage/findGroupsPage/findDefsPage)로 전환, 컨트롤러는 raw 위임. 인메모리 비교 기계(deriveGridOptions·normalizeFilterValues·comparableValue·store.findAll) 제거(死 코드 0). **슬라이스3**(死 메타 0 매트릭스): query-runner.int-spec 가 9연산자·복합정렬·clamp·테넌트격리·인젝션 방어·CRUD 멱등을 실 SQL 로 전수 증명. **계약**: 와이어(GridQuery/GridFilter/GridPage·URL키·응답) 0 변경·순수 추가·applyGridQuery 잔존·shared→platform 역의존 0(depcruise green). **스펙 1점 보정**: 레지스트리는 like/ilike 에 와일드카드 자동 부착 안 함(매퍼가 %v% 조립) — §4.1(자동 부착)과 §4.4(eq-on-text=ilike 무wildcard)를 동시 만족하는 유일 설계(회귀 0).
- **검증**: 완료 게이트 전종 실측 green — ① build · ② test 155(operators·query-runner·grid-to-spec 신규 + 3소비자 spec 위임 갱신) · ③ test:it 72(common-code/dynamic/entity-def 그리드 파리티 + query-runner 매트릭스 17) · ④ depcruise 0위반(backend 136모듈+demo 58) · ⑤ dist 실재 · demo:check(web TS) green. **파리티 회귀 0**: 기존 그리드 it(공통코드 name like 's'→SEARCH_OPER/STATUS·동적 title+price_gte 필터·정렬·defs.listPage)가 SQL 푸시다운으로 결과 그대로. **화면(브라우저) 미확인** — 데모 스모크는 사용자 몫.
- **다음 할 일**: 사용자 데모 스모크(demo:seed→service→web→:4001 그리드 필터·정렬·페이징 동작 그대로 재확인) + L2 채널에 ADR 0041 통보 메모 전달. 이후 후속 슬라이스(조인/reference 해석·group-by 집계·표시명 검색/정렬 — 별도 ADR, 0041 코어 위) 또는 STATUS §3 다른 후보.

## 2026-06-09 · 선언적 쿼리 계층 코어 설계 — 명명 연산자·SQL 푸시다운 (/design — 코드 0)

- **무엇을**: 인메모리 load-all 한계(I-44 신규 등록)를 SQL 푸시다운으로 전환하는 범용 쿼리 계층 설계 — 스펙(2026-06-08-declarative-query-core) + ADR 0041. 코드로 현 상태 전수 실측(3소비자 load-all·matchesFilter 명명 op·deriveGridOptions 화이트리스트·동적 스토어 getRepository/applyBulk/tenantScope·SAFE_IDENTIFIER). **2층 설계**: ①코드 API(QuerySpec — 연산자 9종 단일 레지스트리[토큰→FindOperator]·복합 정렬·select/page·insert/update/delete/upsert·컬럼=프로퍼티/메타 참조로 문자열 0) ②HTTP 그리드 매퍼(현 와이어 보존). 사용자 합의 갈림길: 대소문자=동작 보존(like→ILIKE·eq/in 무시 일치)·페이지 clamp 보존(count→clamp)·연산자=코드 API 풀세트/그리드 부분 노출·복합 정렬=코드 API에만. **계약**: GridQuery/GridFilter/GridPage 와이어 0 변경·applyGridQuery 잔존(계산 읽기모델)·shared→platform 역의존 0(스코프는 호출자 주입)·순수 추가(비파괴, L2 통보 메모 ADR 수록). **死 메타 0**: 연산자×테스트 매트릭스(단위+it)로 모든 연산자·정렬·CRUD 동작 경로 증명을 성공 기준에 명시. 조인/집계/표시명 해석은 후속 슬라이스로 제외.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(스펙 §10 슬라이스 순서 — 연산자 레지스트리+QuerySpec+실행기 → 그리드 매퍼+3소비자 마이그레이션 → CRUD it 매트릭스 → 데모 스모크) → 완료 게이트 + 회귀 0 파리티 it → STATUS I-44 해결 표기 → L2 채널에 ADR 0041 통보.

## 2026-06-08 · 死 메타 소생 1차 구현 — I-40 ignore_on_save · I-41 search_init_val (/next)

- **무엇을**: 스펙(2026-06-07-dead-meta)·ADR 0040 그대로 구현. **I-40**: types.ts 에 `omitIgnoredOnSave(columns, values, idField?)` 순수 함수 + 통합 GridColumn `ignoreOnSave?` 추가, columns.tsx 읽기 GridColumn `ignoreOnSave`·toGridColumns 매핑·`toWireValues` 3번째 인자 `idField?`(직렬화 후 제외 호출), server-grid-controls·master-detail 호출이 idField 전달(마스터=menu.idField·자식=DETAIL_ID_FIELD). defs.tsx readonly 주석 사실형 정돈. **I-41**: 새 순수 모듈 search-init.ts(initialFilterValues·mergeInitValues·resetPatch·clearedPatchValue) — URL 권위>initValue, 적용 4지점(grid-screen collectFilters→mergeInitValues / server-grid-controls nuqs 키별 withDefault=keys[0] initValue·나머지 '' / search-filters 빈 드래프트→clearedPatchValue·리셋→resetPatch / master-detail initialQuery→initialFilterValues, 재시드 effect 는 직렬화 키로 identity 보존). 메타 타입·HTTP·스키마·시드·props·backend 변경 0(계약 비파괴 — no-op→유효 행동 활성화).
- **검증**: 완료 게이트 전종 green — ① build · ② test 136 · ③ test:it 55 · ④ depcruise 0위반(backend+demo) · ⑤ dist 실재 · demo:check(web TS) green. web 단위 신규 2종 실측: `node --experimental-strip-types --test lib/grid/{types,search-init}.test.mjs` → types 9 pass(omitIgnoredOnSave 4 케이스 포함)·search-init 6 pass, client-query 회귀 0. **nuqs 2.8.9 실측**: `clearOnDefault` 기본 true(value==default→키 제거)·빈 문자열 value 는 default 와 다르면 `?key=`로 보존 — 설계 가정대로라 파서 커스텀 불필요. **화면(브라우저)은 미확인** — 데모 스모크(스펙 §7 시나리오4 I-40·I-41)는 사용자 몫.
- **다음 할 일**: 사용자 데모 스모크로 I-40·I-41 "死→정상" 재확인 + L2 채널에 ADR 0040 통보 메모 전달. 이후 死 메타 2차(I-42 액션 프레임워크·I-43 예약 메타) 또는 STATUS §3 다른 후보.

## 2026-06-07 · 死 메타 정리 1차 설계 — I-40·I-41 구현해서 살림 (/design — 코드 0)

- **무엇을**: I-40(ignore_on_save)·I-41(search_init_val) 소생 설계 — 스펙(2026-06-07-dead-meta-ignore-on-save-search-init) + ADR 0040. 저장 경로 전수 실측: 마스터·자식 영속이 toWireValues(columns.tsx:191) 한 지점으로 수렴 → **I-40=클라 제외 채택**(서버 기각 — bulk 엔드포인트 분산 + 서버는 화면(menu) 컨텍스트를 몰라 화면별 메타 해석 불가), idField 면제. **I-41=URL 권위>initValue**(키 존재면 빈 값 포함 URL 승, 부재만 initValue), 명시 빈 `?key=`로 비우기 보장, 리셋=화면 기본 복귀(정렬 리셋과 동형 — 사용자 합의), 합성 규칙은 search-init 순수 모듈 한 곳·적용 4지점(RSC 조회·nuqs 기본값·검색폼 patch·자식 초기 쿼리). 계약 비파괴(타입/형상 변화 0 — no-op→유효 행동 활성화만, L2 통보 메모는 ADR 수록). STATUS I-40·I-41 "설계 완료(0040)"·OVERVIEW 인덱스 등록.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(스펙 §4.3·§5.2 변경 + §7 테스트) → 완료 게이트 + 데모 스모크 I-40·I-41 "정상 동작" 재확인 → STATUS 해결 표기 → L2 채널에 ADR 0040 통보(사용자).

## 2026-06-07 · 화면 검증 하니스 마무리 — 스모크 통과 + CLAUDE.md §5.2 개정 (/next — 문서만)

- **무엇을**: 사용자가 데모 호스트(apps/demo)에서 브라우저 스모크 전 항목 통과 확인(셸·내비, self-hosting 1바퀴, 빌더, 死 메타 실증, 에러 UX). ADR 0038이 예고한 후속으로 CLAUDE.md §5.2 개정 — "코드 게이트 통과 + 화면 미확인" 일괄 꼬리표 폐지, "화면에 닿는 변경은 데모 호스트(demo:seed·demo:service·demo:web → :4001)에서 수동 확인 + 보고에 '데모에서 확인함/안 함' 명시" 체제로 전환(절차 출처 = 스펙 §7·ADR 0038, E2E 자동화는 별도 결정 유지). STATUS 하니스 줄 ✅·후보 줄 제거, OVERVIEW 데모 2줄 스모크 통과로 갱신.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인. 死 메타 I-40(ignore_on_save 저장 payload 포함)·I-41(search_init_val 미적용)·I-42(logic 무동작)는 스모크에서 **죽음이 화면으로 실증·확정**됐다 — 이슈 원장 그대로 유효.
- **다음 할 일**: 死 메타 정리 1차(I-40·I-41 구현/제거 — 공개 계약 §8.3 절차 포함, /design 먼저) 또는 STATUS §3 다른 후보.

## 2026-06-07 · 화면 검증 하니스 구현 — apps/demo 호스트 앱 (/next)

- **무엇을**: 스펙(2026-06-07 데모 호스트 앱 하니스) §12 ①~④ 구현. apps/demo/service(NestJS 컴포지션 루트만 — 모듈 3종 전부 import·비즈니스 코드 0·기본 :4000/metaframe_demo) + apps/demo/web(Next 호스트 :4001 — 캐치올 화면 엔진·pageMap codegen·셸 브랜딩 "metaframe demo"·404/에러/로딩 경계·빌더 라우트). 시드(seed-demo.ts)는 헬퍼 5종을 중립 메타(sample_status 공통코드·홈 커스텀 화면·설정 화면·동적 엔티티·빈 cleanup)로 조립 — 샘플 데이터 화면은 설계대로 시드하지 않음(스모크가 self-hosting UI 로 생성). 데모 DB 는 시드가 없으면 생성(멱등 CREATE DATABASE). depcruise 데모 규칙 2종(backend 루트 진입점만·web src 표면만) 신설 — 루트 depcruise 가 backend+demo 동시 스캔, 루트 스크립트 demo:service·demo:web·demo:seed·demo:check 추가. 새 실의존(next·react 등)은 ADR 0038 채택 범위라 추가 ADR 없음. .env.example 2개 신설.
- **검증**: 게이트 6종 green — build·test(136)·test:it(55)·depcruise(0위반 — 데모 규칙 2종은 위반 주입으로 실발화 확인 후 제거)·demo:check(양쪽 tsc --noEmit)·dist 실재. 데모 전체 L2 어휘 grep 0. **화면(브라우저)은 미확인 — 스모크는 사용자 실행 대기.**
- **다음 할 일**: 사용자 브라우저 스모크(스펙 §7 — self-hosting 1바퀴·死 메타 I-40~I-42 실증) → 통과 시 /next 로 CLAUDE.md §5.2 개정 + STATUS 하니스 줄 완료 처리.

## 2026-06-07 · ORM 표준 엔티티 베이스 구현 (/next)

- **무엇을**: StandardOrmEntity 신설(shared/persistence·index.ts 공개 표면 추가) + 정적 12종 상속 전환(불변 7=중복 제거만·+2 5=creator/updater nullable 추가) + api_credential surrogate id(uuid PK·DB default gen_random_uuid)+(provider,name) unique 강등 — 스펙 §12 순서 그대로. 표준 정합 단위 테스트(StandardOrmEntity+BaseOrmEntity 컬럼 집합 = STANDARD_COLUMN_NAMES) 신설, credential it 에 id-생략 INSERT 고정 추가. terminologies 가 표준 6컬럼 보유 테이블이 되면서 편입(adopt) it 2건의 "감사 컬럼 부재" 전제를 새 최종 상태(감사 컬럼=숨김 행)로 갱신 — 엔진 코드 변경 0. 부수효과: "감사 컬럼 없는 테이블 편입" 조건부 경로의 직접 it 커버리지가 사라짐(코드는 잔존 — 소비측 임의 테이블 편입용).
- **검증**: 완료 게이트 전종 green — build·test(136, 정합 테스트 포함)·test:it(55)·depcruise(0위반)·dist 실재. 12종 표준 컬럼 개별 선언 잔존 0(grep — 예외는 설계대로 api_credential·domains 둘). CredentialStore 포트 시그니처·시드 멱등 불변(it 실측).
- **관련 커밋**: a28e796(StandardOrmEntity+12종 전환), e8d5534(api_credential 전환).
- **다음 할 일**: L2 채널에 ADR 0039 통보 메모 전달(사용자) → 화면 검증 하니스 구현(/next — apps/demo) 또는 死 메타 정리 1차.

## 2026-06-07 · ORM 표준 엔티티 베이스 설계 (/design — 코드 0)

- **무엇을**: StandardOrmEntity 신설 설계 — 스펙(2026-06-07-standard-orm-entity-base) + ADR 0039. 정적 12개 전수 실측으로 델타 표 확정(불변 7·creator/updater nullable 추가 5), api_credential = surrogate id(DB default gen_random_uuid — 수동 INSERT 유지) + (provider,name) unique 강등·포트 불변. BaseOrmEntity·domains 불변 = 호환 불가 변경 0(exports 추가만). L2 통보 메모는 ADR 0039 수록.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(스펙 §12 순서 — 표준 정합 단위 테스트 포함) → L2 채널에 ADR 0039 통보.

## 2026-06-07 · 화면 검증 하니스 설계 (/design — 코드 0)

- **무엇을**: 자체 데모 호스트 앱(apps/demo — service:4000·web:4001) 채택 설계. 스펙(2026-06-07-demo-host-app-harness) + ADR 0038(ⓑStorybook·ⓒL2 빌려쓰기 기각 근거·게이트 규칙) 작성, OVERVIEW 인덱스 등록·STATUS 하니스 줄 갱신. 핵심 결정: 시드 5종은 중립 메타로 전부 호출하되 샘플 데이터 화면은 시드하지 않고 self-hosting UI로 생성(엔진 검증을 건너뛰지 않기 위해). §5.2 개정은 구현 후로 유보.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 apps/demo 구현(스펙 §12 순서) → 스모크 → §5.2 개정.

## 2026-06-07 · metaframe 운영 문서 부트스트랩

- **무엇을**: CLAUDE.md 고정 진입점 신설(767df84)에 이어 운영 보드 3종(STATUS·OVERVIEW·PROGRESS) 신설 + 운영 슬래시 커맨드 3종(`.claude/commands/brief·design·next.md`) 이식·고도화. 보드는 backend·web 전수 재분석(실측)으로 채움 — 死 메타 4건 발견·이슈 원장 등록(I-40~I-43, 신규 번호는 I-40부터).
- **검증**: 문서·설정만이라 코드 영향 0 — 안전 확인으로 `npm run build`·`npm run depcruise` green 유지 확인. 화면 변경 없음.
- **다음 할 일**: STATUS §3 후보 중 택1 — 死 메타 정리 1차(I-40·I-41) 또는 폼/입력 엔진 설계(`/design`).

## ~2026-06-07 · metaframe 독립 repo 추출 완주 (main 시작점)

- 모노레포(ecommerce_copilot)에서 L1 프레임워크를 독립 repo로 추출 — 경계 3중 강제(exports 맵·depcruise 양방향), L1 docs 이동(ARCHITECTURE + ADR 23편 + 스펙 20편), README·CLAUDE.md 신설, lockfile 고정. (f777b14 → 767df84)
