# 0036 — master-detail(dual) 화면 엔진: menu_details 3테이블 + 좌우/상하 데이터주도 + DB-insert 화면 [L1]

> **개정 1(2026-06-06)**: detail = master 완전 동형 크롬(GridChrome 공용)·menu_detail_buttons 동형 확장(action/position/rank)·자식 검색/정렬/페이징=클라이언트 쿼리 — §9 참조.
> **개정 2(2026-06-06)**: 빌더 자식 셋업 = 상위 셋업 탭과 **4탭 동형**(자식 컬럼셋업·자식 조회셋업·자식 그리드셋업·자식 버튼셋업) — '자식 조회셋업' 서브탭 신설(ColumnSetup search 모드의 detail 스코프 재사용·menu_detail_columns 의 검색 순서/위젯/연산자 설정). 개정 1의 자식 검색폼(클라 쿼리)이 이 설정을 소비해 자식 검색이 빌더에서 끝까지 닫힌다(구현 완료).

> 상태: 채택(**§2 B1 구현 완료 2026-06-06[합본1]** — menu_details/menu_detail_columns[menu_columns 39컬럼 동형]/menu_detail_buttons 3테이블+menus.detail_layout+screen 메타 `details[]`·`detailLayout` 노출[빈 details 도 shape 확립] · **§3/§4 B2+B3 구현 완료 2026-06-06[합본2]** — 엔진[행 선택→`:id` 바인딩 자식 조회·자식=DraftGrid 재사용·LAYOUT_FLEX 룩업·3상태 골격 불변·save_url 게이트 편집/저장]+상세 쓰기 백엔드 CRUD 9라우트+`GET /common-codes/grid`+빌더 '상세' 탭[배치 select·섹션 그리드·자식 컬럼/그리드(refType/refName 입력)/버튼 서브탭]+실증 시드 `/test/codes`[좌 코드그룹↔우 코드값] · **§5 C1 구현 완료 2026-06-06** — 정식 `/settings/codes` 시드[menus+menu_details 행만·화면 컴포넌트 신규 0]+그룹 bulk `POST /common-codes/bulk`[코드값 bulk 동형·삭제=코드값 동반]+`/test/codes` 실증 시드 제거[정식 승격]·자기참조 도그푸딩 헤드리스 실증[코드값 추가→빌더 편집위젯 드롭다운 반영]) · 날짜: 2026-06-06 · 관련: [0032 공통코드](0032-common-code-registry.md)(첫 소비처)·[0035 near-solution 정합](0035-near-solution-reference-adoption.md)(menus 기각 컬럼 재고)·[0033 멀티테넌트](0033-multi-tenancy-skeleton.md)(domain_id bigint)·[0023 terminology](0023-terminology-registry.md)·스펙 [2026-06-06 공통코드·master-detail](../specs/2026-06-06-common-code-and-master-detail.md)
> supersede: **0035 §3 "menus 기각 컬럼 부활 안 함" 중 master-detail 필요분** → `detail_layout` 부활(VIEW_LAYOUT 바인딩)·`detail_form_id` 등은 `menu_details` 테이블로 대체. envelope `{items,total}` 고정·`resource_url` 손수 계약(0021 ①)은 유지.

## 1. 맥락

사용자 비전(확정): **"모든 관리 화면을 메타로, 새 화면 = DB insert만."** 그 첫 구체 목표가 공통코드 관리 화면 — 좌측 코드그룹 목록 → 우측 그 그룹의 코드값 목록(master-detail dual). near solution 은 이를 `menu_details`/`menu_detail_columns`/`menu_detail_buttons` 3테이블 + `menus.detail_layout` 로 메타화해 화면을 손코딩 0으로 띄운다(self-hosting). 우리도 이 엔진을 세워 공통코드 화면을 메타 행 insert 로 만든다.

원칙(0035 계승): 스키마는 참조 동형, 배치·관계는 **데이터 주도**(코드 분기 0·§3.2) — 좌/우·상/하 배치를 common_code 코드그룹으로 두고 메뉴 메타가 가리킨다.

## 2. 결정 ① — menu_details 3테이블 (참조 동형 − 우리 컨벤션)

사용자 제공 DDL 을 우리 컨벤션(id uuid 앱생성·domain_id bigint[0035]·FK 없는 ID 참조)으로 채택:

- **`menu_details`**(한 화면의 상세 섹션 1건): `id`·`menu_id`(부모 menus.id 참조)·`name`·`view_section`(섹션 식별/표시 영역)·`entity_id`(자식 엔티티)·`data_prop`·`association`(마스터-디테일 관계 종류 — CommonCode ASSOCIATION 바인딩)·`search_url`(자식 조회 — `:id` 등 master 키 바인딩)·`save_url`(자식 bulk 저장)·`master_field`(부모-자식 연결 키)·`custom_view`·`domain_id` bigint·creator/updater(null)·BaseOrmEntity. **unique(menu_id, name)**·index(menu_id).
- **`menu_detail_columns`**: `menu_columns` 동형(전 컬럼)+`menu_detail_id`(부모 참조). 자식 그리드 컬럼 메타 — 메타 그리드 파이프라인 재사용.
- **`menu_detail_buttons`**: `menu_detail_id`·`name`·`icon`·`style`·`logic`(text)·`domain_id`. 자식 그리드 버튼.

## 3. 결정 ② — 배치(좌우/상하) = 데이터 주도

- **`menus.detail_layout` 부활**(0035 §3 재고) — varchar·CommonCode **`VIEW_LAYOUT`** 바인딩(코드값 예: `left-right`·`top-bottom`). 화면 단위 배치 방향.
- 엔진은 detail_layout 값을 CSS 축(flex-direction row/column)으로 매핑 — **분기 없이 데이터→스타일**. 새 배치(예 `tab`)는 코드값+매핑 1줄 추가(§3.2).
- 마스터(부모)는 기존 화면 그리드(menus + menu_columns), 디테일은 menu_details[] — 한 화면 메타에 master 1 + detail N.

## 4. 결정 ③ — master-detail 엔진 (메타 주도·envelope 불변)

- **화면 메타 확장**: `assembleScreenMeta` 가 menu_details(+그 columns/buttons)를 details[] 로 조립(menu_columns 와 동형 파이프라인·termMap/codeMap 동일 적용). HTTP shape = 기존 screen 메타 + `details[]`·`detailLayout`.
- **연결**: 마스터 행 선택 → `master_field` 값을 detail 의 `search_url` `:id`(또는 키)에 바인딩해 자식 조회. 자식 저장 = detail `save_url` bulk(0031 편집 모델·0032 양방향 그대로).
- **자식 그리드 = 기존 메타 그리드 재사용**(그리드 본체 1개·중복 0) — 부모/자식이 같은 draft-grid 를 다른 메타로 렌더.
- 빈/로딩/에러 3상태·그리드 골격 불변 원칙(I-29) 자식 그리드에도 동일 적용.

## 5. 결정 ④ — 공통코드 화면 = 이 엔진 위 메타 insert (self-hosting 첫 실증)

- 0032 §5 의 "2화면 v1(그룹/코드 별도·그룹명 검색)" 을 **이 master-detail 엔진으로 대체** — 한 화면(좌 코드그룹↔우 코드값)을 `menus`+`menu_details` 행 insert 로 생성. 손코딩 0.
- 이로써 "DB insert 로 관리 화면" 이 처음 실제 동작 — 이후 다른 관리 화면도 같은 방식.

## 6. 대안 / 기각

- **menus.detail_form_id/detail_layout 만으로(테이블 없이)**: 자식 컬럼·버튼 메타를 담을 곳이 없어 기각 — menu_details 3테이블 채택(참조 동형).
- **master-detail 손코딩 1화면**(0032 §5 v1): self-hosting 실증 가치 약화·재사용 0. 기각 — 사용자 "모든 화면 메타" 비전과 배치.
- **배치를 menus 컬럼 enum(분기)으로**: §3.2 위반. common_code VIEW_LAYOUT 데이터 주도 채택.
- **자식 그리드 전용 컴포넌트**: 메타 그리드 본체 재사용으로 중복 0 — 별도 구현 기각.

## 7. 트레이드오프

- 화면 메타 페이로드에 details[] 추가 — 어드민 규모 무시 가능(캐시 상쇄).
- detail_layout 부활로 0035 "fixed_columns 만" 결정에 1개 추가 — master-detail 필수라 수용(나머지 기각 컬럼은 여전히 부활 안 함).
- search_url `:id` 바인딩 규약 = resource_url 손수 계약(0021 ①) 연장 — 제네릭 CRUD 아님.

## 8. 구현 (스펙 §구현 — Phase B, 마이그레이션 0·synchronize+재시드·§3.19)

Phase A(공통코드 풀범위·ADR 0032) → **Phase B(이 ADR: menu_details 3테이블+엔진+배치+빌더 상세 탭)** → Phase C(공통코드 화면을 메타 insert 로 — self-hosting 실증). 슬라이스·게이트 = 스펙.

---

## 9. 개정 1 (2026-06-06) — detail = master 완전 동형 크롬 + menu_detail_buttons 동형 확장 (사용자 확정)

§2·§4를 다음으로 확장한다(구현 완료):

- **`menu_detail_buttons` = `menu_buttons` 동형**: 기존 최소 형상(name·icon·style·logic)에 **`action`·`position`(4분면)·`rank`** 를 추가 — 자식 그리드 버튼도 마스터와 같은 핸들러 레지스트리·4분면 배치·rank 정렬을 탄다(ADR 0022 개정 1 과 한 몸). `logic` 은 참조 동형으로 존치(소비처는 엔진 확장에서).
- **상세 섹션 = 마스터와 완전 동형 크롬**: `DetailGridSection` 이 마스터와 같은 공용 크롬 **`GridChrome`**(server-grid-controls 에서 추출 — 검색폼·정렬 헤더·리사이즈/재정렬·페이저·busy·이탈 경고)을 재사용한다. 검색폼은 `menu_detail_columns` 의 검색 설정, 버튼은 `menu_detail_buttons`, 컬럼 재정렬 영속은 detail 엔드포인트로 — 데이터 소스(마스터 행 `:id` 바인딩)만 다르다. `ScreenMeta.details[].buttons` 가 grid-screen→MasterDetail→DetailGridSection 까지 흐른다(기존 손실 복구).
- **자식 검색·정렬·페이징 = 클라이언트 쿼리(사용자 확정)**: 자식 조회 계약(search_url + data_prop)은 그리드 envelope 이 아니라 쿼리 파라미터를 못 받는다. 마스터 1행의 자식 전체(소량)를 한 번 받아 두고 **순수 함수 `web/lib/grid/client-query.ts`** 가 백엔드 `applyGridQuery` 와 같은 연산자 의미(like·eq·gte/lte·in)·page clamp 로 거른다 — 화면 동작은 서버 그리드와 동형, 백엔드·계약 변경 0. (대안 "자식마다 grid envelope 엔드포인트 신설"은 손수 계약 비용·dataProp 계약 이원화로 기각.)
- 자식 3상태·골격 불변(I-29)·save_url 게이트 영속은 그대로 — 빈 안내만 emptyOverride 로 크롬 위에 얹는다.
- detail 검색→master 동반 조회(역조회)는 이번 범위 밖 — 별도 사이클.
