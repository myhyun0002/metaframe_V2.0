# 스펙 — 공통코드 풀범위 + master-detail 엔진 + DB-insert 화면 [L1]

- 날짜: 2026-06-06 · 근거: [ADR 0032](../decisions/0032-common-code-registry.md)(개정 2)·[ADR 0036](../decisions/0036-master-detail-engine.md)(신설)·[0035](../decisions/0035-near-solution-reference-adoption.md)(near-solution 정합 완료 위)
- 층: **L1(범용 프레임워크)** — L2 도메인 개념 0.
- 전제: 마이그레이션 0(§3.19 — synchronize+재시드, **platform 테이블만 drop**·DROP SCHEMA 금지[I-28]). domain_id bigint(0035). HTTP shape·기존 동작 보존. 코드 분기 0·데이터 주도(§3.2).

## 1. 목적

사용자 비전 — **"모든 관리 화면을 메타로, 새 화면 = DB insert만"** 의 첫 실증. ① 공통코드를 풀범위로 구현(테이블+API+빌더 드롭다운 DB화+code-combo 양방향) ② master-detail(좌우/상하) 화면 엔진 ③ 공통코드 관리 화면을 메타 insert 로 생성(self-hosting).

## 2. 범위

**포함**: Phase A(공통코드 전부)·B(master-detail 엔진)·C(공통코드 화면=메타).
**제외**: 폼/디테일 입력 폼 엔진(form_* — N4 잔여)·creator/updater 문자열화(인증 H)·col_type 값 체계 전면 정합(필요분만).

## 3. 슬라이스 로드맵 (각 /next 1회·독립검증·green 체크포인트)

> **합본 구조(2026-06-06 재편)**: 남은 슬라이스를 **합본1=A3+B1**(✅ 완료 2026-06-06) → **합본2=B2+B3**(✅ 완료 2026-06-06) → **C1** 로 묶어 /next 1회당 한 합본을 끝낸다(단계별 green 후 한 커밋).

### Phase A — 공통코드 전부 (ADR 0032) — ✅ A1·A2·A3 완료

| 슬라이스 | 내용 | 게이트 |
|---|---|---|
| **A1 백엔드** | `common_codes`(그룹)/`common_code_details`(코드값) 엔티티(domain_id bigint·id uuid·FK 없는 ID 참조·unique(domain_id,name)/(parent_id,name)). platform 모듈 도메인+out-port `CommonCodeRepository`/`CommonCodeCache`+TypeORM/Redis 어댑터(`platform:{domainId}:codes:{group}`)+application `CodeMapProvider`(read-through)+HTTP 읽기/CRUD/bulk. 쓰기→codes+screen+tree 동반 무효화. | lint·unit·it·build+dist·depcruise·재시드 멱등·psql 테이블/인덱스·캐시 키 정수 차원·HTTP CRUD curl |
| **A2 빌더 DB화** | near solution 코드그룹 시드(구현된 값만): `ALIGNMENT`·`GRID_COLUMN_EDITOR`·`SEARCH_FIELD_EDITOR`·`ENTITY_FIELD_TYPE`·`BOOLEAN`·`SEARCH_OPER`·`VIEW_LAYOUT`·`ASSOCIATION` 등. 빌더 column-setup/menu-form 의 하드코딩 배열(COL_TYPES·ALIGNS·SEARCH_OPERS·allFieldTypes·allOptionSets)을 **DB 코드 열거로 전환**. web `option-sets.ts` 하드코딩(sourceCount=I-30) 정리. | 빌더 드롭다운이 DB 코드로 채워짐(헤드리스)·하드코딩 배열 grep 0·회귀(빌더 3탭·저장)·I-30 해소 |
| **A3 code-combo** ✅(합본1 2026-06-06) | field-type `code-combo` def(표시=코드값→description·편집/검색=select[메타 options]·paste=양쪽 매칭·커밋=colType 역직렬화). `assembleScreenMeta` 에 codeMap 인자(termMap 동형)→code-combo 컬럼 options bake-in. 선언=`grid_editor='code-combo'`+`ref_type='CommonCode'`+`ref_name`. | code-combo 컬럼: 코드값→description 표시·description 편집→코드값 저장(헤드리스 양방향)·옵션 bake-in HTTP·미매칭 원시값+title |

### Phase B — master-detail 엔진 (ADR 0036)

| 슬라이스 | 내용 | 게이트 |
|---|---|---|
| **B1 테이블** ✅(합본1 2026-06-06 — details[] 조립·detailLayout 노출까지 선행 구현) | `menu_details`/`menu_detail_columns`(menu_columns 동형)/`menu_detail_buttons` 엔티티(domain_id bigint·ID 참조). 도메인·매퍼·HTTP `details[]` 노출. | psql 3테이블/인덱스·재시드 멱등·HTTP details[] shape·lint/unit/it/build/depcruise |
| **B2 엔진** ✅(합본2 2026-06-06) | ~~assembleScreenMeta details[] 조립~~(B1 에서 선행 완료). 마스터 행 선택→`master_field`→자식 `search_url` `:id` 바인딩 조회. 자식 그리드=메타 그리드 본체 재사용. `menus.detail_layout`(VIEW_LAYOUT 바인딩·B1 에서 스키마 완료)→flex 축 데이터 매핑(좌우/상하·분기 0). 상세 쓰기 경로(리포지토리·HTTP). 3상태·골격 불변(I-29) 자식에도. +`GET /common-codes/grid`(그룹 envelope)·실증 시드 `/test/codes`. | 헤드리스: 마스터 선택→자식 조회·detail_layout=left-right/top-bottom 둘 다 렌더·자식 편집/저장 왕복·회귀 0 — **41체크 green** |
| **B3 빌더 상세 탭** ✅(합본2 2026-06-06) | 빌더에 '상세' 탭(menu_details 행 편집+자식 컬럼/버튼 셋업·detail_layout 선택·CommonCode 바인딩 입력 — ColumnSetup/ButtonSetup detail 스코프 재사용). | 헤드리스: 상세 탭 CRUD·저장 영속·기존 메뉴/컬럼/버튼 탭 회귀 0 — green |

### Phase C — DB insert 화면 (self-hosting 실증)

| 슬라이스 | 내용 | 게이트 |
|---|---|---|
| **C1 공통코드 화면** ✅(2026-06-06) | 공통코드 관리 화면을 `menus`+`menu_details` 행 **insert(시드)** 로 생성 — 좌 코드그룹(common_codes)↔우 코드값(common_code_details, master_field=id·search_url=`/common-codes/:id`). 손코딩 0(화면 컴포넌트 신규 0). 마스터 자체 CRUD=`grid_save_url`→신설 그룹 bulk `POST /common-codes/bulk`(코드값 bulk 동형·삭제=코드값 동반). `/test/codes` 실증 시드 제거(정식 승격). 빌더 드롭다운이 이 화면에서 관리하는 코드를 참조(자기참조 도그푸딩). | 헤드리스 25체크 green: /settings/codes 좌우 dual·그룹 선택→코드값·코드값/그룹 추가·수정·삭제 저장 왕복(DB 영속)·★도그푸딩(GRID_COLUMN_EDITOR 코드값 추가→빌더 편집위젯 드롭다운 반영)·사이드바 노출·골격 불변·회귀 0·전 게이트 green |

## 4. 파일 영향 (예상)

- **백엔드**: platform 모듈 — common-code 도메인/포트/어댑터/service/controller 신설·menu-detail 3 엔티티·매퍼·screen-meta(details[]·codeMap)·menu.orm-entity(detail_layout)·platform-seed(코드그룹+공통코드 화면 메타).
- **프론트**: field-types(code-combo def)·column-setup/menu-form(드롭다운 DB화)·option-sets 정리·grid-screen/data-grid(master-detail dual 렌더·detail_layout)·menu-builder(상세 탭).

## 5. 성공 기준

- 빌더 모든 드롭다운이 DB 코드(하드코딩 0)·code-combo 양방향 실동작·master-detail 좌우/상하 둘 다·**공통코드 화면이 메타 insert 로 생성·동작**(self-hosting 첫 실증). 전 게이트 green·HTTP shape 보존·재시드 멱등.

## 6. 리스크

- A2 빌더 DB화: 부팅/시드 순서(빌더가 코드를 읽는데 코드가 비면) — 시드가 코드그룹 먼저, 미매칭은 원시값+title(§7.6).
- B2 자식 그리드 재사용: 마스터/자식 상태 격리(선택·드래프트) — 컴포넌트 키 분리.
- C1 자기참조: 공통코드 화면이 자기가 정의한 편집기 코드를 씀 — 부트스트랩 순서 명시.

## 7. 다음 단계

Phase C 완료 후 N4(폼/입력 엔진→액션 프레임워크→앱셸 메타화) — 그러면 "모든 화면 메타" 비전 골격 완성.
