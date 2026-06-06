# ADR 0019 — 서버사이드 그리드 쿼리 (검색·정렬·페이징을 백엔드로)

- 상태: 채택됨
- 날짜: 2026-06-03
- 관련: [어드민 역량 백로그](../specs/2026-06-03-admin-capabilities-backlog.md), [0015 recommendation 브랜드 랭킹](0015-recommendation-brand-ranking.md), [0018 어드민 파운데이션](0018-admin-foundation-adoption.md), [CLAUDE.md §7](../../CLAUDE.md)

## 맥락

현재 그리드는 `GET /recommendations/brands` 가 **전체(90행)를 반환**하고 프론트가 클라이언트에서 검색·정렬·페이징한다(ADR 0015 "전체 반환" + ADR 0018 클라 처리). 사용자 지적: **"전부 받아서 프론트에서 나누는 건 의미 없다 — 애초에 쿼리가 그렇게 나가야 한다."** 옳다. 재사용 DataGrid 가 모든 화면의 엔진이 되려면 **기본이 서버사이드 쿼리**여야 (a) 대용량에서 확장되고 (b) "어느 칼럼으로 검색"을 DB(메타)로 설정해 쿼리에 반영(설정 레지스트리 I)할 수 있다. 단일 화면 과설계가 아니라 **엔진 설계 결정**이다.

## 결정

### ① read API 가 쿼리 파라미터 + 총건수를 받는다
- `GET /recommendations/brands?q=&sort=&dir=&page=&size=` → `{ items: RankedBrand[], total: number }`.
  - `q`: 텍스트 검색. **지금은 전 칼럼 대상**(brandName·normalizedKey·검색량/출처수 문자열 포함, 대소문자 무시). 나중에 "검색 칼럼"을 메타(I)로 한정.
  - `sort` ∈ `rank|brandName|searchVolume|sourceCount`, `dir` ∈ `asc|desc`. 기본 `rank asc`(=검색량 desc).
  - `page`(1-base)·`size`(기본 20).
  - `total`: q 필터 후·페이지 전 총건수(페이저용).
- ADR 0015 의 "전체 반환"을 **대체**. `limit` 단독 파라미터는 `size`/`page` 로 일반화.

### ② 쿼리 메커니즘은 공유 프리미티브 — 모든 모듈 재사용(화면마다 안 짠다)
**핵심 결정(사용자)**: q/검색/정렬/페이징/total 의 "메커니즘"을 모듈·화면마다 새로 짜지 않는다. `src/shared/` 에 **공유 쿼리 프리미티브**를 두고 모든 모듈 read 가 재사용한다.
- **계약(단일 출처)**: `GridQuery = { q?, sort?, dir?, page?, size? }`, `GridPage<T> = { items: T[]; total: number }`.
- **인메모리 모드(지금 빌드)**: 순수 함수 `applyGridQuery<T>(rows, query, opts)` — `opts` 로 검색 대상 필드·정렬 가능 필드(키→비교값)·기본 정렬/크기 주입. q 부분일치(대소문자 무시)→sort→total→page 슬라이스. 부수효과 0, 단위 테스트로 검증. 계산된 읽기모델(랭킹 등)에 적용.
- **QueryBuilder 모드(첫 raw-엔티티 목록 화면 때 빌드)**: 같은 계약으로 TypeORM QueryBuilder 에 WHERE ILIKE·ORDER BY·skip/take 적용 → `getManyAndCount()`. TypeORM 의존이라 shared 의 영속 레이어에. **지금은 소비자 없어 빌드 보류**(YAGNI) — 계약만 공유.
- **모듈 경계 유지**: 각 모듈은 자기 엔티티·검색/정렬 칼럼·도메인을 소유하고 *메커니즘만* 공유 프리미티브에 위임. 완전 제네릭 "아무 테이블 엔드포인트"(AdminJS류)는 모듈 경계 가로지름 → 기각(화면 다수 누적 후 캡스톤에서 재검토).

### ③ rank 는 전체 랭킹 기준 고정값
파이프라인(recommendation): **denied 제외 → 검색량 desc 전체 랭킹(rank 1..N 부여) → `applyGridQuery`(q 필터→sort→page) → `{items,total}`**. rank 를 공유 프리미티브 적용 *전에* 전체 기준으로 매겨, 검색·정렬·페이지를 바꿔도 각 브랜드 순위 값은 고정(폴리시 "검색량 기준 순위" 의미 유지). recommendation 은 rank 계산만 자기 책임, 필터/정렬/페이징/total 은 공유 프리미티브가 담당.

### ④ 프론트는 RSC + searchParams (클라 데이터 패칭 라이브러리 없음, §7.1 유지)
- `app/(dashboard)/brands/page.tsx`(RSC)가 **`searchParams` 를 읽어** 그 값으로 백엔드를 서버 fetch → `{items,total}` 을 그리드에 전달. 그리드는 **서버 결과만 렌더**(클라 슬라이스 폐기).
- DataGrid 컨트롤(검색·정렬·페이저)은 nuqs 로 **URL 을 갱신(shallow:false)** → RSC 재실행 → 새 쿼리로 재조회. 검색은 디바운스(과도한 라운드트립 방지).
- React Query/SWR 등 클라 데이터 패칭 도입 안 함(YAGNI; RSC+searchParams 로 충분). 클라 fetch 가 진짜 필요해지면 그때.

## 결과
- recommendation read 표면: in-port/컨트롤러가 `{q,sort,dir,page,size}` 받아 `{items,total}` 반환. 순수 랭킹/필터/페이징 로직은 도메인(순수 함수)에 — 단위 테스트로 검증(검색·정렬·페이지·총건수·rank 고정·denied 우선).
- DataGrid 는 "서버 결과 표시 + URL 갱신" 역할로 단순화(클라 정렬/필터/슬라이스 제거). 재사용성 유지.
- 90행이라 체감 차이는 작지만 **엔진이 올바른 기본**(서버 쿼리)을 갖춘다 → 메타(I)의 "검색 칼럼 DB 설정"·대용량·CRUD 가 자연스럽게 얹힌다.

## 대안 / 기각
- **클라 처리 유지**(현행): 90행엔 충분하나 엔진이 확장 안 됨·검색칼럼 DB설정 무의미. 사용자 명시 기각.
- **클라 fetch(React Query/SWR)**: RSC 와 이중 데이터 경로·라이브러리 추가. RSC+searchParams 가 더 단순(§7.1). 기각(필요 시 재검토).
- 백엔드 무변경: 불가 — 서버 쿼리는 read API 변경 필수.
