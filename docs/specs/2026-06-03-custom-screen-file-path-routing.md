# 스펙 — 커스텀 화면 파일경로 라우팅 (screens 폴더 상대경로 + codegen pageMap)

- 날짜: 2026-06-03
- 단계: 1단계 (어드민 플랫폼 — ADR 0022 Phase 3 빌더 직전 토대)
- 관련 ADR: [0024](../decisions/0024-custom-screen-file-path-routing.md) · 계승: [0021](../decisions/0021-metadata-driven-admin-platform.md)·[0022](../decisions/0022-metadata-driven-platform-enhancement.md)
- 메모리: [[custom-screen-file-path-routing]]

## 1. 목적

커스텀(비-grid) 화면을 엔진에 붙이는 방식을 **"레지스트리 키"**(화면당 `template-registry.tsx` 1줄 등록)에서 **"메뉴 메타에 `web/screens/` 상대경로 → 엔진이 그 파일 렌더"**(vben pageMap 동형)로 전환한다. 레지스트리 수동 편집 0. 플랫폼 "코드 0 배선" 철학을 커스텀 화면까지 확장한다.

## 2. 범위

### 포함
- catch-all 엔진의 `template` 해석 확장: 내장 키 hit → 내장 컴포넌트 / miss → `web/screens/` 상대경로 렌더.
- `web/screens/` 폴더 신설 + **codegen pageMap**(`web/screens/**/*.tsx` glob → `상대경로 → importer` 맵, `predev`/`prebuild` 자동 재생성).
- 완전 커스텀 화면 규약: `menu_columns` 불필요, 균일 `TemplateProps{ meta, searchParams }`.
- 로드 실패(파일 없음·default 없음·경로 위반) → §7.6 친절 실패. 런타임 렌더 에러 → 기존 `error.tsx` 경계.
- 데모 커스텀 화면 1개 + 메뉴 행 시드(게이트용).
- 메시지 단일 출처(`web/lib/messages.ts`)에 친절 실패 문구 추가.

### 제외 (이번 아님)
- 빌더 UX(커스텀 화면 경로 입력 폼) = ADR 0022 Phase 3.
- 새 내장 템플릿 종류(`form`·`master-detail`) = 별도 단계.
- 백엔드 `src/` 변경·데이터 모델 변경·마이그레이션 (전부 없음).
- 커스텀 화면의 쓰기(`save_url`) 계약 = ADR 0022 트리거 항목.

## 3. 모듈 / 컴포넌트 (전부 web/)

| 무엇 | 위치 | 역할 |
|------|------|------|
| catch-all 엔진 | `web/app/(dashboard)/[[...slug]]/page.tsx` | `template` 해석 분기 확장(내장 hit / screens 경로 / 친절 실패) |
| 내장 템플릿 레지스트리 | `web/components/grid/template-registry.tsx` | **진짜 제네릭 종류만**(현재 `{ grid }`). 커스텀은 안 들어옴 |
| screens 폴더 | `web/screens/**/*.tsx` | 커스텀 화면 파일(default export = 화면 컴포넌트, `TemplateProps` 수신) |
| codegen pageMap | 생성 파일(예 `web/lib/screen-map.generated.ts`) + 스크립트(예 `web/scripts/gen-screen-map.mjs`) | glob → `상대경로 → () => import('@/screens/...')`. `predev`/`prebuild` 자동 갱신 |
| 메시지 | `web/lib/messages.ts` | 화면-파일-못찾음 친절 실패 문구(unknown-template 와 구분) |
| 데모 커스텀 화면 | `web/screens/<demo경로>.tsx` + 시드 메뉴 행 | 게이트 증명용 |

## 4. 동작 흐름

```
URL path → GET /menus/screen → meta.menu.template
  template = null/빈값 (SCREEN) → §7.6 친절 실패(오설정)
  template ∈ 내장 레지스트리 키 (grid…)  → 내장 컴포넌트 <Grid meta searchParams/>
  그 외(상대경로) →
     경로 가드(^[A-Za-z0-9/_-]+$, .. 금지) 통과?
        아니오 → §7.6 친절 실패
        예 → screenMap[path] 존재?
              아니오(파일 없음) → §7.6 친절 실패
              예 → await importer() → default export → <Screen meta searchParams/>
                     (default 없음 → §7.6 친절 실패 / 렌더 중 throw → error.tsx 경계)
```

## 5. 데이터 / 계약

- **데이터 모델 변경 0.** `menus.template`(기존 string 필드)의 **의미만 확장**(내장 키 | screens 상대경로). 마이그레이션 없음. 기존 `grid` 행 무영향.
- HTTP 계약(`GET /menus/screen` 의 `ScreenMeta`) 불변. 프론트 `Menu.template` 타입 그대로.
- 커스텀 화면 `template` 값 규약: 확장자 없는 상대경로(`dashboard/sales-overview`), 엔진/맵이 `.tsx` 부착.

## 6. 외부 연동 / 헥사고날 경계

- 전부 `web/`. 백엔드 `src/` 미변경, dependency-cruiser 무관.
- `web/screens/` 화면은 web 경계 규칙(§7.2)을 따른다: 백엔드 **공개 HTTP API 만** 소비, `src/` import 금지.
- RSC/client: 화면 default export 는 기본 RSC(`async` 허용), 필요 시 `'use client'`. 엔진은 균일 렌더.

## 7. ADR 0021/0022 규약 변경 (supersede)

- ADR 0021 ⑦ / ADR 0022 ① 의 **"커스텀 화면 = 전용 컴포넌트 + 레지스트리 1줄 등록"** → 폐기. 커스텀 = `web/screens/` 파일 + 메뉴 메타 경로(맵 자동 갱신, 수동 등록 0).
- ADR 0021/0022 의 **"커스텀도 반드시 `menu_columns`·`DataGrid` 소비"** → 폐기. 완전 커스텀은 컬럼 불필요(DataGrid 재사용은 선택).
- 내장 `grid` 템플릿·엔진·데이터 모델·platform 경계는 **그대로 계승**.

## 8. 성공 기준 (테스트 / 게이트)

- 정적: web `tsc` 0·`eslint` 0·`build`(codegen 맵이 `web/screens/**` 산출). 백엔드 회귀 0(lint·depcruise·단위·build).
- 🟢 0순위(ADR ③): codegen pageMap 이 dev(Turbopack)·prod(webpack) 양쪽 build 에서 커스텀 화면을 실제 import·렌더. (런타임 import 를 시도했다면 양쪽 실증, 한쪽이라도 깨지면 codegen 으로 확정.)
- 🔴 실 브라우저(Playwright):
  1. 데모 커스텀 화면 메뉴 행(template=상대경로, 컬럼 0) + 파일 존재 → 전용 컴포넌트 렌더(grid 아님).
  2. 기존 `/brands` grid 무영향(회귀 0).
  3. 없는 경로 메뉴 → §7.6 친절 실패(빈 화면·크래시 아님, 원인+다음 행동 보임).
  4. `..` 포함 경로 → 친절 실패(경로 탈출 차단).
  5. **레지스트리/맵 수동 편집 0**: 같은 파일을 가리키는 두 번째 메뉴 행 추가 = 코드 편집 없이 또 한 화면(codegen 자동 갱신).

## 9. 리스크

- **Turbopack 동적 import**: 런타임 context import 가 Turbopack 에서 안 될 위험 → codegen(정적 리터럴) 1순위로 회피. codegen 자체가 양쪽 안전.
- **생성 파일 누락**: codegen 을 `predev`/`prebuild` 에 물려 자동 재생성. 생성 파일은 커밋(CI/prestep 없이도 build 성립) + prestep 으로 항상 최신.
- **경로 탈출**: 맵 키 닫힘 + 경로 가드 이중 방어.

## 10. 다음 단계

- 이 스펙 합의 → `/next` 로 구현(엔진 분기·`web/screens/`·codegen pageMap·데모 화면·시드·게이트).
- 이후 ADR 0022 **Phase 3 빌더**가 커스텀 화면 경로 입력 UX 를 얹는다(⑥). 그 위 Phase 4 룩업+master-detail.
