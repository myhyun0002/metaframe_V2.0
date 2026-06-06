# 용어 레지스트리 — 메뉴·컬럼·버튼 라벨을 terminology 키로 전면 전환

> 설계일: 2026-06-03 · 단계: 1 (platform 모듈) · 관련: [ADR 0023](../decisions/0023-terminology-registry.md)
> ADR 0021/0022 계승. 코드는 안 짠 설계 문서다 — 구현은 `/next`.

## 1. 목적

메뉴·컬럼·버튼의 **사용자 표시 라벨**이 지금은 메타 행에 inline 으로 박혀 있다(`menus.label`·`menu_columns.term`·`menu_buttons.text`). 이걸 전부 **용어 레지스트리(`terminologies`)의 키 참조**로 바꿔, 라벨을 한 곳(레지스트리)에서 관리한다.

- **단일 출처**: 같은 용어가 여러 화면에 흩어지지 않고 한 행에서 정의된다(어드민 용어 일관성 = 레지스트리의 핵심 가치).
- **다국어 토대**: `locale` 축을 데이터 모델에 둔다(지금은 `ko-KR` 고정, 전환은 YAGNI).
- **빌더 토대**: Phase 3 빌더가 "라벨 입력"을 하려면 라벨이 별도 레지스트리에 있어야 한다 — 이 스펙이 그 계약을 깐다.

키 규약(사용자 확정): **`menu.{name}` · `label.{name}` · `button.{name}`**.

## 2. 범위

### 포함
- 새 `terminologies` 테이블 + 도메인 타입 + 키 규약 한 곳.
- 라벨 해석 = **용어 맵 메모리 머지**(아래 §5) — 메타 엔드포인트(`GET /menus`·`GET /menus/screen`)에서만, 캐시 미스 때 1회.
- 스키마 전환: `menus.label`·`menu_columns.term`·`menu_buttons.text` 컬럼 **삭제**, `menus.name`·`menu_buttons.name` **신설**(컬럼은 기존 `name` 재사용).
- 빌더용 쓰기 계약: `PUT /terminologies/:category/:name` upsert + 그에 맞춘 캐시 무효화 연장.
- 시드(`seedScreen`) 전환 = 데이터 마이그레이션(dev·seed 소유).
- 키 누락 fallback = **키 노출 + ⚠ 마커**.

### 제외 (deferred / 의도적 비범위)
- **빌더 UX 자체** = Phase 3. 이 스펙은 빌더가 호출할 **계약·캐시까지만** 정의한다(라벨 입력 → `PUT /terminologies` upsert + 메타 CRUD, 두 호출 오케스트레이션 지점).
- **프론트 dict / locale 전환** = 백엔드 머지로 해석하므로 프론트는 사전을 받지 않는다. locale 은 `ko-KR` 고정.
- **공통코드 레지스트리**(`common_codes`) = 형제 패턴이나 별도 단계(ADR 0022 Phase 4 영역).
- **키 scope(화면별 다른 라벨)** = §8 트레이드오프 참조. 필요해지면 별도 단계.

## 3. 데이터 모델 — `terminologies` (신설)

| 컬럼 | 타입 | 의미 |
|------|------|------|
| `category` | varchar | `'menu' \| 'label' \| 'button'`(향후 `common` 등 확장). 키 앞부분. |
| `name` | varchar | 키 뒷부분(예 `brandName`). `category`+`name`+`locale` 이 복합 PK. |
| `locale` | varchar | 표시 언어(기본 `'ko-KR'`). |
| `value` | text | 사람이 보는 표시 라벨(예 `브랜드`). |

- **복합 자연 PK = (category, name, locale)** — 조회가 곧 키다. surrogate uuid 없음(`BaseOrmEntity` 가 id 없이 timestamp 만 주므로 정합, ADR 0012).
- 키 규약 `{category}.{name}` 은 domain 한 곳에서만 조립(§3.5 일원화). `locale` 기본값은 named 상수 `DEFAULT_LOCALE = 'ko-KR'` 한 곳(§3.6, 지금 고정 제약).

## 4. 스키마 전환 (전면 폐기 + name 신설)

| 테이블 | 삭제 | 신설 | 키 |
|--------|------|------|----|
| `menus` | `label` | `name`(**글로벌 unique**) | `menu.{name}` |
| `menu_columns` | `term` | — (기존 `name` 재사용) | `label.{name}` |
| `menu_buttons` | `text` | `name`(**메뉴 내 unique**) | `button.{name}` |

- `menus.name` = 글로벌 unique 제약. `menu_buttons.name` = 메뉴 내(menuId 범위) unique 제약.
- **HTTP 응답 shape 불변**: 도메인 `Menu`/`MenuColumn`/`MenuButton` 인터페이스는 `label`/`term`/`text` 필드를 **유지**(이제 "해석된 표시 라벨", 출처만 terminology). ORM 엔티티만 inline 컬럼을 버리고 `name` 을 든다. 거기에 `name`(+선택 `missing`) 필드를 응답에 **추가** → 프론트 엔진은 label/term/text 만 읽어 **소비자 코드 변경 0**, 빌더만 `name` 사용.

## 5. 해석 = "용어 맵 메모리 머지" (SQL JOIN 아님)

> **"백엔드 조인"이라는 말의 정확한 의미**: 캐시된(작은) 화면/트리 메타에 Redis 캐시된 용어 `Map<string,string>` 을 **메모리에서 머지**해 라벨을 baked-in 하는 것이다. **SQL JOIN 이 아니다.** 모든 select 에 붙지 않는다. 데이터 쿼리(`resource_url` = 실제 행)는 **전혀 불변**이다.

흐름(메타 엔드포인트 한정, 캐시 미스 때만 1회):
1. 서비스가 용어 맵(해당 locale 전체)을 read-through 로 로드한다.
2. 순수함수가 메타 구조에 라벨을 머지한다:
   - `buildMenuTree(menus, termMap)` → 각 노드 `label = resolve('menu', menu.name)`.
   - `assembleScreenMeta(menu, columns, buttons, termMap)` → menu `label`, 각 컬럼 `term = resolve('label', col.name)`, 각 버튼 `text = resolve('button', btn.name)`.
   - 도메인은 I/O 없이 맵만 받는다(순수 유지). 시그니처 +1 = 호출처 동반 수정(§3.9).
3. 순수 헬퍼 `resolveTerm(map, category, name) → { text, missing }`:
   - 히트 → `{ text: value, missing: false }`.
   - 미스 → `{ text: '⚠{category}.{name}', missing: true }` (키 노출 + ⚠ 마커, §7.6 침묵·빈말 금지). 서비스 계층 warn 로그.
4. **해석된** 메타를 캐시에 저장(라벨 baked-in). 다음 읽기는 캐시 히트로 머지 없이 반환.

해석 비용 = 메타 엔드포인트 캐시 미스 시 1회. `/brands` 데이터(랭킹 행)는 `resource_url` = `/recommendations/brands` 로 따로 받으며 이 변경과 무관하다.

## 6. 캐시 무효화 연장

라벨이 화면/메뉴 메타 캐시에 **baked-in** 되므로, terminology 쓰기는 용어 캐시뿐 아니라 메타 캐시도 무효화해야 한다(안 하면 라벨 바꿔도 화면 미반영).

- `PUT /terminologies/...`(빌더 upsert) → **`platform:terms:{locale}` + `platform:screen:*` + `platform:menus:tree` 통째 무효화**(기존 "쓰기 통째 무효화" 연장).
- 메뉴/컬럼/버튼 CRUD 무효화는 기존대로(거기에 terms 무효화까지 더할 필요는 없다 — 라벨은 안 건드리므로. 단 구현 단순성을 위해 동일 무효화 묶음 재사용 가능).
- 쓰기는 빌더 트리거로 드물어 통째 무효화 비용 무시 가능.

## 7. 포트·어댑터·application (전부 platform 모듈 내부, 헥사고날 경계 유지)

- **domain**: `terminology.ts`(타입 `Terminology`·`TermCategory`·키 규약 조립·`resolveTerm`). `assembleScreenMeta`/`buildMenuTree` 에 termMap 인자 추가.
- **out-port**: `TerminologyRepository`(`findAll(locale)`·`upsert(category,name,locale,value)`·`delete(category,name,locale)`), `TerminologyCache`(read-through, 키 `platform:terms:{locale}`).
- **adapter/out**: `TypeOrmTerminologyRepository`·`RedisTerminologyCache`(기존 `RedisMenuCache` 형제 패턴 §3.10), ORM `terminology.orm-entity.ts`(+ mapper).
- **application**: `GetScreenMetaService`·`ListMenusService` 에 맵 로드+머지 단계 추가, `ManagePlatformService.setTerminology(...)`(쓰기 후 무효화 연장).
- **adapter/in**: `MenuController` 에 `PUT /terminologies/:category/:name`(body `{ value, locale? }`) 추가 — 또는 별도 `TerminologyController`(같은 모듈). 메타 CRUD 엔드포인트 shape 불변.
- dependency-cruiser: 전부 platform 내부라 모듈 경계 규칙 불변. 다른 도메인 모듈 미의존.

## 8. 키는 글로벌 `{category}.{name}` — 의도된 트레이드오프

- 키가 글로벌이라 **서로 다른 화면의 같은 `name` 컬럼/버튼은 같은 라벨을 공유한다**. 예: 두 화면의 `status` 컬럼은 둘 다 `label.status` → 같은 라벨.
- 이건 버그가 아니라 **레지스트리의 핵심 가치**(어드민 전체 용어 일관성). 화면별로 다른 라벨을 주는 건 **지금 불가** = 의도된 트레이드오프.
- 화면별 분리가 진짜 필요해지면 그때 키에 scope 를 추가(예 `label.{menuName}.{name}`)하는 별도 단계로 — 지금 미리 만들지 않는다(YAGNI).

### 버튼 name 구별 필수
- `button.{name}` 이 글로벌 키라, `/demo` 의 export 버튼 3개는 `name` 을 **`export`·`exportPrimary`·`exportDanger`** 로 구별한다(전부 `export` 면 셋 다 `button.export` → 같은 라벨로 뭉개짐).
- 이는 현재 `seedScreen` 이 버튼을 `action` 으로 매칭하던 잠재 버그도 해소한다(action `export` 3개 충돌 → 1행만 수렴). 매칭을 **`action`→`name`** 으로 전환한다.

## 9. 마이그레이션 = `seed:platform` 재실행

- 운영 유저 데이터 없음(dev, 메타는 seed 소유) → **유저 데이터 백필 불필요**. 스키마 전환 후 `npm run seed:platform` 재실행이 곧 데이터 마이그레이션.
- `seedScreen` 전환: 화면당 정의를 `{ name, label, ...metaFields }` 로 받아
  - terminology(`menu`/`label`/`button`) **upsert**(한국어 문구는 시드 한 곳 §3.5),
  - `name` 보유 메타 행 upsert,
  를 같이 기록. 버튼 매칭을 `name` 기준으로(데모 3버튼 멱등 시드).
- 멱등: terminology upsert by (category,name,locale), 메타 행 upsert by name → 재시드 수렴(중복 0).

## 10. 성공 기준 (테스트)

**순수 단위**
- `resolveTerm` 히트 → value, 미스 → `⚠{category}.{name}` + `missing:true`.
- `assembleScreenMeta`/`buildMenuTree` 가 `name`→label/term/text 를 termMap 으로 머지, 미스 시 ⚠ 마커.

**통합(실 Postgres+Redis)**
- `terminologies` 왕복(복합 PK upsert·findAll).
- read-through: 첫 읽기 미스→DB, 재읽기 히트.
- **`PUT /terminologies`(또는 setTerminology) 쓰기 → `platform:screen:*`·`platform:menus:tree` 무효화 → 다음 메타 읽기에 새 라벨 반영.**
- 시드 멱등: 재시드 시 terminology·name 보유 행 수렴, **demo 버튼 3개 name 으로 구분돼 3행 멱등 시드**.

**라이브(실 Nest+web prod+Postgres+Redis)**
- seed → `GET /menus/screen?path=/brands` 라벨이 terminology 출처 한국어로 옴(label/term/text).
- `PUT /terminologies/label/brandName` 값 변경 → 재조회 시 라벨 반영(캐시 무효화 동작).
- `terminologies` 에서 한 행 삭제 → 재조회 시 **⚠ 마커** 노출(미등록 가시화).
- **데이터 엔드포인트 불변**: `/recommendations/brands`(resource_url) 응답·쿼리는 전혀 안 바뀜(라벨 전환과 직교).

## 11. 리스크

- 글로벌 키 공유로 화면별 다른 라벨 불가(§8, 의도). 모니터링하다 필요 시 scope 단계.
- assemble/buildTree 시그니처 변경 호출처 누락 → 단위 테스트로 고정(§3.9).
- terminology 쓰기가 메타 캐시까지 무효화하는 걸 빠뜨리면 라벨 미반영 → 통합 테스트로 고정.

## 12. 다음 단계

1. `/next` 로 이 스펙 구현(엔진이 라벨을 키로 머지·시드 마이그레이션·`PUT /terminologies`).
2. 그 위에서 ADR 0022 **Phase 3 빌더**(`/settings/menus` 메타 풀 CRUD + 라벨 입력 시 terminology 동시 upsert) → **Phase 4 룩업+master-detail**.
