# 서버사이드 쿼리 그리드 + 폴리시 보강 (가')

- 날짜: 2026-06-03
- 단계: 1단계 — 어드민 그리드 엔진
- 관련: [ADR 0019 서버사이드 그리드 쿼리](../decisions/0019-server-side-grid-query.md), [어드민 역량 백로그](2026-06-03-admin-capabilities-backlog.md), [CLAUDE.md §7](../../CLAUDE.md)
- 상태: 🟡 설계 완료 / 구현 전 — **다음 `/next` 가 이 스펙대로 구현**

## 목적
재사용 DataGrid 를 "전부 받아 클라에서 나누기"에서 **서버사이드 쿼리**로 전환(ADR 0019) + 사용자 폴리시 보강(고정 그리드 높이·검색 구역 색). 90행이라 체감은 작지만 엔진이 올바른 기본을 갖춰 대용량·검색칼럼 DB설정(메타 I)·CRUD 가 얹힌다.

## 구현 (이번 `/next`)

### 백엔드 (공유 쿼리 프리미티브 + recommendation 위임 — ADR 0019)
1. **공유 쿼리 프리미티브 신설**(`src/shared/`, 모든 모듈 재사용 — 화면마다 안 짬):
   - 계약: `GridQuery = { q?, sort?, dir?, page?, size? }`, `GridPage<T> = { items: T[]; total: number }`.
   - **순수 인메모리 함수** `applyGridQuery<T>(rows, query, opts)` — `opts`: 검색 대상 필드(전 칼럼 부분일치·대소문자 무시)·정렬 가능 필드(키→비교값 함수)·기본 정렬/크기. 동작: q 필터 → sort(dir) → `total`=필터 후 건수 → page 슬라이스. 부수효과 0.
   - 단위 테스트(프리미티브 자체): q 부분일치·각 정렬 칼럼/방향·페이지 슬라이스·total·빈/잘못된 page·size 기본값.
   - (QueryBuilder 모드는 소비자 없어 이번엔 보류 — 계약만 공유. 첫 raw-엔티티 목록 화면 때 추가.)
2. **recommendation read 가 프리미티브에 위임**: in-port/컨트롤러를 `GridQuery` 받아 `GridPage<RankedBrand>` 반환하도록 변경. `GET /recommendations/brands?q=&sort=&dir=&page=&size=`. 로직: **denied 제외 → 검색량 desc 전체 랭킹 rank 1..N 부여(자기 책임) → `applyGridQuery`(q·sort·page·total 위임)**. rank 는 프리미티브 적용 전 전체 기준 고정. 정렬 가능 칼럼=rank|brandName|searchVolume|sourceCount.
3. 단위 테스트(recommendation): rank 고정(정렬·페이지 무관)·denied 우선·랭킹 정확. 통합: 컨트롤러 쿼리 파라미터 → `{items,total}` 형태.
4. catalog/sourcing/denylist 도메인 변경 0. depcruise(shared 는 foundation 레이어 규칙 준수)·기존 테스트 회귀 0.

### 프론트 (RSC + searchParams)
5. `app/(dashboard)/brands/page.tsx`(RSC): `searchParams`(q/sort/dir/page/size) 읽어 `getBrandRanking(params)` 서버 fetch → `{items,total,page,size}` 를 그리드에 전달. `lib/api.ts` 가 파라미터·응답 타입 반영.
6. DataGrid: **클라 정렬/필터/슬라이스 제거** → 서버 결과(items)만 렌더, 페이저는 total/size 로. 컨트롤(검색·정렬·페이저)은 nuqs 로 URL 갱신(**shallow:false** → RSC 재조회). 검색 입력은 디바운스(예 300ms). 정렬·페이지 변경 시에도 URL→RSC.
7. **고정 그리드 높이**: 표 영역을 행 수와 무관하게 고정 높이(예 `h-[calc(100vh-NNrem)]`, 내부 스크롤)로 — 페이지마다 행 수 달라도 그리드·페이저 위치 안 흔들림. 빈/적은 결과에도 높이 유지.
8. **검색 구역 시각 구분**: 검색+툴바 영역에 배경색(예 `bg-muted/40`)+패딩+radius 로 "검색 영역"임을 구분.

## 비범위 (백로그·다음)
- 검색 칼럼 한정(어느 칼럼으로 검색) = 메타(I). 지금은 전 칼럼.
- 칼럼 너비/정렬/표시·date/range/faceted 필터 = 그리드 메타(I).
- CRUD(행 추가/수정/삭제) = 쓰기 화면 생길 때.
- 다크모드·SSE 등.

## 게이트
- 백엔드: 단위/통합/depcruise/build green, 회귀 0.
- web `build` green(산출물 실재).
- 🔴 **실데이터 UI 게이트**: Nest+web 띄워 실 브라우저로 ① 검색 시 **네트워크에 q 파라미터로 쿼리 나가고**(전부 안 받음) 결과·total 갱신 ② 정렬/페이지도 서버 쿼리 ③ 새로고침→URL로 상태 복원 ④ **그리드 높이 고정**(5페이지 가도 안 흔들림) ⑤ 검색 구역 색 구분 스크린샷.
