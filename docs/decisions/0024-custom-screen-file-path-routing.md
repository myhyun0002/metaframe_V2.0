# ADR 0024 — 커스텀 화면 파일경로 라우팅 (레지스트리 키 → screens 폴더 상대경로 + codegen pageMap)

- 상태: 채택됨
- 날짜: 2026-06-03
- 관련: [0021 메타 주도 어드민 플랫폼(⑦ supersede)](0021-metadata-driven-admin-platform.md), [0022 메타 주도 플랫폼 고도화(① supersede)](0022-metadata-driven-platform-enhancement.md), [0017 프론트엔드 도입(web 경계)](0017-frontend-introduction-tokens-wiring.md), [ARCHITECTURE §2·§4](../../ARCHITECTURE.md), [CLAUDE.md §3·§7.2·§7.6](../../CLAUDE.md), [스펙](../specs/2026-06-03-custom-screen-file-path-routing.md)

## 맥락

ADR 0021/0022 로 메타 주도 플랫폼이 동작한다: catch-all 엔진(`web/app/(dashboard)/[[...slug]]/page.tsx`)이 URL path 로 화면 메타(`GET /menus/screen`)를 찾아 `menus.template` 문자열을 **프론트 템플릿 레지스트리**(`web/components/grid/template-registry.tsx`, 현재 `{ grid: GridScreen }`)에서 컴포넌트로 매핑해 렌더한다.

그런데 **제네릭 grid 가 아닌 커스텀 화면**(대시보드·차트·전용 에디터 등)을 붙이는 규약이 두 ADR에서 이렇게 정해져 있다:

- ADR 0021 ⑦: 레지스트리에 없는 *새 종류* 화면은 그 `template` 컴포넌트를 코드로 만들어 **레지스트리에 등록**해야 한다.
- ADR 0022 ①: `template=<커스텀키>` 인 화면은 전용 컴포넌트를 한 번 코딩해 **레지스트리에 한 줄 등록**한다. 그리고 커스텀 화면도 **반드시 같은 `menu_columns` 메타 + 같은 `DataGrid` 를 소비**한다.

이 규약은 화면을 추가할 때마다 **레지스트리 파일(코드)을 손으로 편집**해야 한다 — 플랫폼의 "코드 0 배선" 철학(새 화면 = 메타 행)과 어긋난다. 또 "커스텀도 반드시 DataGrid·menu_columns 소비"는 grid-중심 가정이라 **완전 커스텀**(컬럼 없는 대시보드·차트) 화면을 표현하지 못한다.

사용자 결정: 커스텀 화면을 메뉴 메타에 **screens 폴더 하위 상대경로**만 적으면 엔진이 그 파일을 렌더하도록 전환한다(vben `pageMap`/`import.meta.glob` 동형). 레지스트리 수동 편집 0.

`/design` 에서 사용자가 확정한 6 forks: ① template 의미 구분 ② screens 폴더 위치 ③ 동적 import 구현·RSC 경계 ④ 파일 없음 친절 실패 ⑤ menu_columns 없는 완전 커스텀 ⑥ 빌더 등록 UX.

## 결정

### ① `template` 의미 확장 — 내장 예약어 + 그 외 = 상대경로 (필드 0 추가)

- `menus.template`(string) **필드를 그대로 두고 해석 규칙만 확장**한다. `routing_type` 부활 기각(ADR 0021 이 묻은 필드·데이터 모델 변경 회피).
- 엔진 분기:
  1. `template` 가 **내장 레지스트리 키**면 (`templates` = `{ grid }` 현재, 향후 `form`·`master-detail` 등 진짜 제네릭 종류) → 그 내장 컴포넌트 렌더 (지금 동작 그대로, 회귀 0).
  2. 내장 키가 아니면 → **`web/screens/` 하위 상대경로**로 보고 그 파일을 렌더.
  3. `null`(그룹 MENU)·SCREEN인데 빈 값 → 친절 실패(오설정).
- **내장 레지스트리는 진짜 제네릭 화면 종류만** 담는다. 커스텀 화면은 레지스트리를 **절대 안 건드린다**. `grid` 가 예약어.

### ② screens 폴더 = `web/screens/` (최상위)

- 커스텀 화면 파일은 **`web/screens/`** 하위에 둔다(상대경로, 하위 폴더 허용 예: `dashboard/sales-overview`).
- 최상위 폴더로 둬 "엔진이 마운트하는 화면"임을 일반 컴포넌트(`web/components/*`)와 시각적으로 분리한다(vben `src/views` 유사).
- **`web/app/` 밑에 두지 않는다** — app 디렉터리는 Next 라우트를 생성하므로(커스텀 화면은 catch-all 엔진이 렌더하지 별도 라우트가 아니다).

### ③ 해석 방식 = codegen pageMap 1순위 (런타임 context import 는 게이트 통과 시에만)

- **1순위(채택): 빌드타임 glob → codegen pageMap**(vben `import.meta.glob` 동형). 작은 codegen 스크립트가 `web/screens/**/*.tsx` 를 스캔해 `상대경로 → 정적 importer` 맵을 생성한다 (`{ 'dashboard/sales-overview': () => import('@/screens/dashboard/sales-overview') }`).
  - 생성 파일을 `predev`/`prebuild` 에 물려 **파일을 떨구면 자동 재생성** → 화면 저자는 레지스트리/맵을 손으로 안 고친다(수동 편집 0 유지).
  - 생성 코드의 `import('@/screens/...')` 는 **정적 문자열 리터럴**이라 Turbopack(Next15 dev 기본)·webpack(prod) **양쪽이 안전하게 번들·코드스플릿**한다. 런타임 동적 표현식의 번들러 의존성을 원천 제거.
  - 맵 키 집합이 glob 결과로 **닫혀 있어 경로 탈출 원천 불가**(키에 없는 경로 = 친절 실패).
- **0순위 게이트(런타임 import 를 시도할 경우)**: `import(\`@/screens/${path}.tsx\`)` 런타임 context import 는 **dev(Turbopack)·prod(webpack) 양쪽에서 실제로 번들·해석됨을 실증**해야 채택한다. **한쪽이라도 깨지면 즉시 codegen 으로 전환**한다(이 ADR 의 1순위). 런타임 방식 채택 시에도 경로 가드(아래 ④) 필수.
- **RSC/client 경계**: 화면 모듈의 **default export** 가 화면 컴포넌트. 기본 RSC(`async` 허용, GridScreen 과 동형), 필요하면 `'use client'` 가능(그땐 non-async). 엔진은 `<Screen meta={meta} searchParams={sp} />` 로 균일 렌더 — 두 경우 모두 RSC 트리에서 동작한다.

### ④ 파일 없음·경로 위반 → §7.6 친절 실패 (런타임 렌더 에러는 error 경계)

- **로드 단계 실패**(맵에 키 없음 = 파일 없음 / default export 없음 / 경로 패턴 위반)는 엔진이 잡아 친절 실패 3종으로 안내: ① 화면 파일을 못 찾음 ② template 경로 `<path>` 에 해당하는 `web/screens/<path>.tsx` 가 없거나 잘못됨 ③ 파일 추가 또는 빌더에서 경로 수정. 문구는 `web/lib/messages.ts` 단일 출처, **내장 unknown-template 메시지와 구분**. 빈 화면·크래시 금지.
- 경로 가드: 상대경로를 안전 패턴(`^[A-Za-z0-9/_-]+$`, `..` 금지)으로 검증. codegen 맵 방식이면 키가 닫혀 있어 방어적 가드지만, 런타임 import 채택 시엔 필수.
- **런타임 렌더 단계 에러**(화면 컴포넌트가 렌더/페치 중 throw)는 로드 실패와 구분된다 — 기존 `web/app/(dashboard)/error.tsx` 전역 에러 경계가 잡아 재시도를 안내한다(§7.6). 엔진의 로드-단계 친절 실패와 이중 처리하지 않는다.

### ⑤ 완전 커스텀 화면 = menu_columns 불필요 + 균일 props

- 커스텀 화면도 `TemplateProps{ meta, searchParams }` 를 받는다(엔진 균일).
- **완전 커스텀 화면은 `menu_columns`·`menu_buttons` 가 필요 없다** — `meta.columns`/`meta.buttons` 가 빈 배열이어도 정상이고, 화면이 알아서 렌더·페치한다.
- ADR 0021/0022 의 *"커스텀도 반드시 `menu_columns`·`DataGrid` 소비"* 규약을 **폐기**한다. 그리드 기반이 필요한 커스텀 화면은 `DataGrid`+`toGridColumns` 를 **재사용할 수 있으나(선택) 강제가 아니다**.
- 헥사고날 경계 유지(§7.2): 화면은 백엔드 **공개 HTTP API 만** 소비한다. `src/`(NestJS) 직접 import 금지 — 기존 web 경계 규칙 그대로.

### ⑥ 빌더(Phase 3) 연동 = 계약만, UX 는 Phase 3

- 빌더의 화면 종류 선택 = **내장(레지스트리 키 드롭다운: grid…) 또는 커스텀(파일경로 텍스트 입력)**. 입력값을 기존 메뉴 CRUD 로 `menus.template` 에 그대로 저장(신규 API 0).
- 커스텀이면 컬럼 탭은 선택. **빌더 UX 자체는 Phase 3.**

## 헥사고날 경계

전부 프론트(`web/`)만 바뀐다. 백엔드 `src/` 미변경(회귀 0), dependency-cruiser 무관. `web/screens/` 화면들은 web 경계 규칙(공개 HTTP API 만 소비, `src/` import 금지)을 그대로 따른다. 데이터 모델·HTTP 계약·platform 모듈 불변.

## 데이터 모델·마이그레이션

- **스키마 변경 0, 마이그레이션 0.** `menus.template` 의미만 확장한다. 기존 `grid` 행은 내장 키 분기로 무영향.

## 기각한 대안

- **`routing_type` 필드 부활**(builtin|custom 명시 구분): 데이터 모델 변경 + ADR 0021 이 의도적으로 묻은 필드를 되살림. 내장 레지스트리 hit/miss 로 같은 구분을 필드 없이 달성 가능 → 기각.
- **런타임 context import 를 1순위로**: `import(\`@/screens/${x}.tsx\`)` 가 Turbopack 에서 컨텍스트 번들이 안 될 위험이 커 1순위 부적합. codegen(정적 리터럴)이 양쪽 안전 → codegen 1순위, 런타임은 게이트 통과 시에만.
- **화면당 레지스트리 1줄 유지**(ADR 0021/0022 현행): 화면 추가마다 코드 편집 = 코드 0 철학 위반. 이 ADR 이 폐기·대체.
- **커스텀도 DataGrid·menu_columns 강제**(ADR 0021/0022 현행): 완전 커스텀(대시보드·차트) 표현 불가 → 폐기.

## 결과 / 성공 기준 (구현 게이트, /next)

- 정적: web `tsc` 0·`eslint` 0·`build`(codegen pageMap 이 `web/screens/**` 를 맵에 산출). 백엔드 회귀 0.
- 🔴 실 브라우저(Playwright): ① 커스텀 화면 메뉴 행(template=상대경로, 컬럼 0) 시드 + `web/screens/` 파일 존재 → 전용 컴포넌트 렌더 ② 기존 `/brands` grid 무영향 ③ 없는 경로 메뉴 → §7.6 친절 실패(빈/크래시 아님) ④ `..` 경로 → 친절 실패 ⑤ 같은 파일을 가리키는 두 번째 메뉴 행 = **레지스트리/맵 수동 편집 0** 으로 또 한 화면(codegen 자동 갱신).
- 🟢 0순위(③ 게이트): codegen pageMap 이 dev·prod 양쪽 build 에서 화면을 실제 import·렌더(런타임 import 를 시도했다면 양쪽 실증, 한쪽 깨지면 codegen 으로 확정).
