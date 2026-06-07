# STATUS.md — 저토큰 현황 보드

> **마지막 갱신: 2026-06-07** · 갱신 규칙: **바뀐 줄만 델타 갱신**(전체 재작성 금지). 항목은 줄 단위로 독립.
> 이슈 번호는 **I-40부터** — I-39 이하는 추출 전 모노레포 원장 번호라 ADR·스펙 본문 인용(I-28·I-30 등)과의 충돌을 피해 재사용하지 않는다.

## 1. 능력 매트릭스 (2026-06-07 전수 실측 기준)

| 능력 | 상태 | 비고 |
|------|------|------|
| 메뉴·화면 메타 레지스트리(CRUD+Redis 캐시) | ✅ | menus 3테이블 + master-detail 3테이블, 캐시 수동 초기화 포함 |
| 서버 그리드 쿼리(검색·정렬·페이징) | ✅ | like/eq/gte/lte/in, 화이트리스트 권위, 단일 정렬만(복합 정렬 ❌) |
| 그리드 엑셀식 편집(2단계·범위선택·복붙·undo) | ✅ | TSV 복붙(행추가·타입 강제), undo 50, 미저장 이탈 경고 |
| 그리드 크롬(sticky·틀고정·리사이즈·재정렬·CSV·3상태) | ✅ | 헤더 드래그 재정렬→gridRank PATCH |
| 화면 엔진 — grid 템플릿·커스텀 화면(pageMap) | ✅ | 메타만으로 렌더, resource_url 없으면 안내 |
| master-detail 엔진 | ✅ | 행 선택→자식 바인딩, 레이아웃 데이터주도, 자식 검색/정렬/페이징=클라 쿼리 |
| 공통코드(그룹+코드값+code-combo 양방향+bake-in) | ✅ | 빌더 선택지 전부 DB 열거(하드코딩 일소) |
| 용어(terminology) 레지스트리 | ✅ | menu_columns=term 명시 키, 나머지=관례 파생 |
| 엔티티 self-hosting(정의→DDL 게이트→`/data/:entity`→화면 sync) | ✅ | 타입 변경=값 보존 ALTER 재작성, 변환 불가 시 복구 안내 |
| 필드타입 레지스트리 | ✅ | 편집 9종(text·number·date·datetime·boolean·textarea·select·code-combo·icon-combo)·검색 전용 3·표시 전용 5·key |
| 앱 셸(사이드바·탑바·⌘K·브레드크럼·브랜딩 props) | ✅ | 계정 메뉴는 데모 표기 |
| 멱등 시드 헬퍼 5종(공개 계약) | ✅ | name/path 수렴 upsert·폐기 그룹 자동 정리 |
| 멀티테넌트 | 부분 | domain_id(bigint) 전면 + Static TenantContext 골격만(ADR 0033) |
| 검색 동적 옵션 소스(optionSource) | 부분 | 계약만 — 공통코드 원격 로드 미구현(편집은 bake-in으로 동작) |
| 인증/계정/권한(baseline H) | ❌ | authority·creator_id/updater_id 예약 스키마만(의도적 deferred) |
| 폼/입력 엔진 | ❌ | formEditor·formValidator·refUrl 메타 정의만(I-43) |
| 버튼 커스텀 로직(logic) 핸들러 | ❌ | 키 정의·빌더 칸만(I-42) |
| 화면 검증 하니스(데모 앱/스토리북) | 설계 완료 | 방침 확정 = 자체 데모 앱(ADR 0038·스펙 2026-06-07) — 구현은 /next. §5.2 개정은 구현+스모크 통과 후 |
| ORM 표준 엔티티 베이스(StandardOrmEntity) | 설계 완료 | ADR 0039·스펙 2026-06-07 — 12종 상속 전환+api_credential surrogate id(비파괴·L2 상속 표면). 구현은 /next |

## 2. 이슈 원장 (미해결만 — 해결 시 줄을 "해결(날짜·커밋)"로 갱신)

| # | 발견 | 상태 | 내용 |
|---|------|------|------|
| I-40 | 2026-06-07 | 미해결 | **死 메타: `ignore_on_save`** — menu_columns 정의·API 노출(api.ts:62)뿐 저장 payload 제외 코드 0. `field-types/defs.tsx:538` 주석은 "ignoreOnSave 가 따로 결정"이라고 사실과 다르게 서술. 구현하거나 제거(공개 메타 타입=계약이라 §8.3 절차 필요) |
| I-41 | 2026-06-07 | 미해결 | **死 메타: `search_init_val`** — `SearchFilter.initValue`(columns.tsx:171)로 선언까지 전달되나 검색폼(search-filters.tsx)이 읽지 않음 → 설정해도 초기값 미적용 |
| I-42 | 2026-06-07 | 미해결 | **死 메타: `menu_detail_buttons.logic`** — 빌더에 편집 칸 실재, 런타임 핸들러 0(§2 "설정 칸은 있는데 적용 0" 정의에 정확히 해당). menu_details 예약 4종(view_section·entity_id·association·custom_view)도 소비 0 |
| I-43 | 2026-06-07 | 미해결 | **예약 메타(정의만·빌더 칸 없음)**: menu_columns의 formEditor·formValidator·refUrl(폼 엔진 미도입)·virtualField(web 소비 0)·entity_defs.ext_entity·entity_children 테이블. 폼/액션 엔진 설계 시 소생 또는 정리 결정 |

> 의도적 예약(이슈 아님): authority·creator_id/updater_id(인증 H 때 강제)·domains(테넌트 골격) — ADR 0033 참조.

## 3. 다음 할 것 후보 (고도화 로드맵 씨앗 — 착수 시 /design으로 스펙·ADR 먼저)

- **폼/입력 엔진** — formEditor·formValidator·refUrl 소생(I-43과 합류). 그리드 밖 단건 입력 화면의 메타화
- **액션 프레임워크** — 버튼 logic 핸들러 확장 지점(I-42 소생): 레지스트리 등록형, 분기 금지(§3.2)
- **死 메타 정리 1차** — I-40·I-41 구현/제거 결정(공개 계약 §8.3 절차 포함)
- **앱 셸 메타화** — 탑바·브랜딩·계정 영역을 메타/설정 주도로
- **인증/계정/권한(baseline H)** — authority 강제·creator/updater 기록(멀티유저·외부배포 트리거 시)
- **화면 검증 하니스 구현** — 설계 완료(ADR 0038·스펙 2026-06-07) → apps/demo 구현+스모크 → §5.2 개정
- **ORM 표준 엔티티 베이스 구현** — 설계 완료(ADR 0039·스펙 2026-06-07) → StandardOrmEntity+12종 전환+api_credential 전환(L2→L1 선행)
- **검색 동적 옵션 소스** — optionSource 계약의 공통코드 원격 로드 구현
- **마이그레이션 도입 재평가** — 스키마 안정·운영 근접 시점(ADR 0034 보류 해제 조건)
