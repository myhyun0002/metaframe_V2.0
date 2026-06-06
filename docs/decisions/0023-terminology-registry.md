# ADR 0023 — 용어 레지스트리 (메뉴·컬럼·버튼 라벨을 terminology 키로 전면 전환)

- 상태: 채택됨 · **개정 [0035](0035-near-solution-reference-adoption.md)(2026-06-06): menu_columns 라벨 해석을 `label.{name}` 자동 파생 → `term` 명시 키 조회로 전환(null 폴백). menus·menu_buttons 는 현행 파생 유지.** · **개정(2026-06-06): ⑥에 수동 '캐시 초기화' 추가 — 아래 §6 보강 참조**
- 날짜: 2026-06-03
- 관련: [0021 메타 주도 어드민 플랫폼(계승)](0021-metadata-driven-admin-platform.md), [0022 메타 주도 플랫폼 고도화(빌더 전 토대)](0022-metadata-driven-platform-enhancement.md), [0012 BaseOrmEntity](0012-shared-infra-layer.md), [ARCHITECTURE §4·§5](../../ARCHITECTURE.md), [CLAUDE.md §3·§7.1](../../CLAUDE.md), [스펙](../specs/2026-06-03-terminology-registry.md)

## 맥락

ADR 0021/0022 로 메타 주도 플랫폼이 동작한다: `menus`/`menu_columns`/`menu_buttons` DB 메타 + 제네릭 엔진이 컬럼별 검색·툴바 버튼까지 렌더한다. 그러나 **사용자 표시 라벨**은 아직 메타 행에 inline 으로 박혀 있다:

- 메뉴/화면 이름 = `menus.label`
- 컬럼 헤더 = `menu_columns.term`
- 버튼 문구 = `menu_buttons.text`

CLAUDE.md §7.1(메시지·문구 단일 출처)와 baseline I(설정 레지스트리 — 메뉴·칼럼·용어를 한 DB 에서 관리)에 따르면 라벨은 한 곳에서 관리돼야 한다. 또 Phase 3 빌더가 "라벨 입력" UX 를 하려면 라벨이 메타 구조와 분리된 레지스트리에 있어야 한다. 그래서 빌더 **직전**의 foundational 단계로, 라벨을 전부 **용어 레지스트리 키**로 전환한다.

키 규약(사용자 확정): `menu.{name}` · `label.{name}` · `button.{name}`.

`/design` 에서 사용자가 확정한 5 forks: ① 해석 위치 ② name 필드 신설 ③ 누락 fallback ④ 시드 마이그레이션 ⑤ 빌더 연동.

## 결정

### ① 해석 = "용어 맵 메모리 머지" (SQL JOIN 아님) — 메타 엔드포인트에서만

- 라벨 해석은 **백엔드에서** 한다(프론트 dict 기각). 단 **"조인"이라는 말의 정확한 의미를 못박는다**: 캐시된(작은) 화면/트리 메타에 Redis 캐시된 용어 `Map` 을 **메모리에서 머지**해 라벨을 baked-in 하는 것이다.
- **SQL JOIN 이 아니다. 모든 select 에 붙지 않는다.** 용어 해석은 메타 엔드포인트(`GET /menus`·`GET /menus/screen`)에서 **캐시 미스 때만 1회** 일어난다. 데이터 쿼리(`resource_url` = 실제 행, 예 `/recommendations/brands`)는 **전혀 불변**이다.
- 도메인 순수 유지: `buildMenuTree(menus, termMap)`·`assembleScreenMeta(menu, columns, buttons, termMap)` 가 용어 맵을 인자로 받아 `name`→label/term/text 를 채운다(I/O 없음). 순수 헬퍼 `resolveTerm(map, category, name) → {text, missing}`.
- 캐시에는 **해석된**(라벨 baked-in) 메타를 저장 → 다음 읽기는 히트로 머지 없이 반환.
- **근거**: 프론트 소비자(사이드바·⌘K·브레드크럼·그리드 헤더·버튼·검색 라벨) 코드 변경 0(label/term/text 필드 shape 유지). 해석 단일 지점. locale 전환은 지금 불필요(YAGNI) — 프론트 dict 의 유일한 이점이 없어 기각.

### ② inline 라벨 컬럼 전면 폐기 + stable name 신설

- `menus.label`·`menu_columns.term`·`menu_buttons.text` **컬럼 삭제**(폴백 유지 기각 — 출처 둘로 갈라져 drift, "전면 전환" 의도와 충돌).
- `menus.name`(**글로벌 unique**)·`menu_buttons.name`(**메뉴 내 unique**) 신설. 컬럼은 기존 `name` 재사용(새 필드 없음).
- 도메인 인터페이스의 `label`/`term`/`text` 는 **유지**하되 의미를 "해석된 표시 라벨"로 바꾼다(출처=terminology). ORM 엔티티만 inline 컬럼을 버린다. 응답에 `name`(+선택 `missing`) **추가** → 프론트 엔진은 무시, 빌더만 사용.

### ③ 데이터 모델 — `terminologies` 테이블

- 복합 자연 PK **(category, name, locale)** → `value`(표시 라벨). `BaseOrmEntity`(timestamp, id 없음, ADR 0012) 상속 — 복합키와 정합.
- `category` ∈ `'menu'|'label'|'button'`(향후 확장). `locale` 기본 `'ko-KR'`(named 상수 `DEFAULT_LOCALE`, §3.6 고정 제약). 키 규약 `{category}.{name}` 조립은 domain 한 곳(§3.5).

### ④ 키 누락 fallback = 키 노출 + ⚠ 마커

- terminology 행이 없으면 라벨 자리에 `⚠{category}.{name}`(예 `⚠menu.brands`)을 보이고, 서비스 계층 warn 로그를 남긴다.
- 침묵·빈말·빈 문자열 금지(§7.6). 미등록이 화면에서 즉시 가시화돼 빌더가 바로 등록하도록 유도.

### ⑤ 키는 글로벌 `{category}.{name}` — 의도된 트레이드오프

- 키가 글로벌이라 **서로 다른 화면의 같은 `name` 컬럼/버튼은 같은 라벨을 공유한다**(예 두 화면의 `status` → 둘 다 `label.status`).
- 이건 버그가 아니라 **레지스트리의 핵심 가치**(어드민 전체 용어 일관성). 화면별 다른 라벨은 **지금 불가** = 의도된 트레이드오프. 필요해지면 그때 키에 scope 추가(`label.{menuName}.{name}`)하는 별도 단계(지금 YAGNI).
- **버튼 name 구별 필수**: `button.{name}` 이 글로벌이라 `/demo` 의 export 버튼 3개는 `name` 을 `export`·`exportPrimary`·`exportDanger` 로 구별한다(전부 `export` 면 셋 다 `button.export` 로 뭉개짐). 이는 `seedScreen` 의 버튼 매칭을 `action`→`name` 으로 바꿔, action `export` 3개가 충돌해 1행만 수렴되던 **잠재 버그도 해소**한다.

### ⑥ 캐시 무효화 연장

- 라벨이 메타 캐시에 baked-in 되므로, terminology 쓰기(`PUT /terminologies`)는 `platform:terms:{locale}` 뿐 아니라 **`platform:screen:*`·`platform:menus:tree` 도 함께 통째 무효화**한다(기존 "쓰기 통째 무효화" 연장). 안 하면 라벨을 바꿔도 화면에 미반영.
- 쓰기는 빌더 트리거로 드물어 통째 무효화 비용 무시 가능.
- **(개정 2026-06-06) 수동 '캐시 초기화'**: 유스케이스를 안 거치는 DB 직접 변경(DBeaver 등)은 어떤 쓰기 무효화도 안 타므로, `POST /platform/cache/clear`(`ManagePlatform.clearCaches` — 현재 테넌트의 메뉴/화면·용어·공통코드 캐시 전부, 각 어댑터의 기존 invalidate 재사용)를 신설하고 `/settings/menus` 의 메타 버튼(action `cache-clear`)으로 노출한다. 클릭 = 캐시 비움 + 화면 재조회 — 재기동 없이 직접 변경이 반영된다(기존 복구 절차였던 redis-cli 수동 삭제+재기동을 대체).

### ⑦ 빌더(Phase 3) 연동 = 계약·캐시까지만 이번 스펙

- 이번 스펙은 빌더가 호출할 **계약·캐시까지만** 정의한다: `PUT /terminologies/:category/:name`(upsert) + 메타 CRUD, 두 호출 오케스트레이션 지점.
- **빌더 UX 자체(`/settings/menus` 폼·라벨 입력)는 Phase 3.** 빌더는 라벨 입력값을 `PUT /terminologies` 로, 구조(name·메타)는 메타 CRUD 로 동시에 쓴다.

### ⑧ 마이그레이션 = `seed:platform` 재실행

- 운영 유저 데이터 없음(dev·메타는 seed 소유) → **유저 데이터 백필 불필요**. 스키마 전환 후 `npm run seed:platform` 재실행이 데이터 마이그레이션.
- `seedScreen` 이 화면당 `{name, label, ...metaFields}` 를 받아 **terminology(menu/label/button) upsert + name 보유 메타 행** 을 같이 기록(한국어 문구는 시드 한 곳 §3.5). 버튼 매칭 `name` 기준 → 데모 3버튼 멱등.

## 헥사고날 경계

전부 platform 모듈 내부에 둔다(다른 도메인 모듈 미의존). domain `terminology.ts`(타입+키 규약+`resolveTerm`) · out-port `TerminologyRepository`/`TerminologyCache` · adapter `TypeOrmTerminologyRepository`/`RedisTerminologyCache`(기존 `RedisMenuCache` 형제 패턴 §3.10)/`terminology.orm-entity.ts` · application 의 머지·`setTerminology`. dependency-cruiser 규칙 불변(intra-module).

## 기각한 대안

- **프론트 dict**(프론트가 용어 사전 받아 렌더 시 해석): locale 클라 전환이 유일한 이점인데 지금 불필요(YAGNI). 해석 로직이 모든 소비자에 분산되고 메타 소비자 전부가 키 기반으로 바뀜 → 기각.
- **inline 컬럼 폴백 유지**: 출처가 둘(레지스트리+inline)로 갈라져 drift. "전면 전환" 의도와 충돌 → 기각.
- **SQL JOIN 으로 라벨 해석**: 데이터 쿼리에까지 조인이 붙고 매 select 비용 발생. 메모리 머지(캐시 미스 1회)가 더 싸고 데이터 엔드포인트 불변 보장 → 기각.
- **menu/button 식별을 path/action 재사용**: path 는 슬래시라 키로 부적절, action 은 화면 내 중복(데모 export 3개) → stable `name` 신설.

## 결과

- 라벨 단일 출처(terminology) 확보, baseline I(용어 관리) 한 축 충족, Phase 3 빌더 토대 완성.
- HTTP 응답 shape 불변(+`name`) → 프론트 엔진 변경 0. 데이터 엔드포인트 불변.
- 성공 기준: terminology 삭제→⚠ 마커 · `PUT /terminologies`→재조회 라벨 반영 · demo 버튼 3개 name 구분 멱등 시드 · 데이터 엔드포인트 불변(스펙 §10).
- 구현은 `/next`. 그 위에서 ADR 0022 Phase 3 빌더 → Phase 4 룩업+master-detail.
