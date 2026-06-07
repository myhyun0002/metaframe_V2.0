# ORM 표준 엔티티 베이스 — StandardOrmEntity 신설 + 정적 엔티티 단일 표준 통일

> 2026-06-07 · 설계 확정(구현 전). 결정 기록은 [ADR 0039](../decisions/0039-standard-orm-entity-base.md).
> 구현은 `/next` — 이 스펙의 §9 성공 기준이 완료 게이트에 더해지는 검증 목록이다.

## 1. 목적

정적 ORM 엔티티들이 표준 컬럼 4종(id·domain_id·creator_id·updater_id)을 **엔티티마다 개별 중복 선언**하고 있다 — 같은 선언이 12곳에 복붙돼 있고(§3.5 기능 일원화 위반 상태), 일부 엔티티는 감사 컬럼이 누락돼 표준이 갈라져 있다. 동적 엔티티 엔진은 이미 `STANDARD_COLUMN_NAMES`(id·domain_id·created_at·updated_at·creator_id·updater_id)로 단일 표준을 강제한다.

이 작업은 그 표준을 정적 엔티티에도 베이스 클래스 한 곳으로 일원화한다:

- **`StandardOrmEntity` 신설** (`extends BaseOrmEntity`) — id(uuid PK)·domain_id(bigint)·creator_id·updater_id 를 한 곳에서 선언. 컬럼명·타입은 `STANDARD_COLUMN_NAMES` 와 정확히 일치(정적·동적 단일 표준).
- **정적 12개 엔티티를 그 베이스 상속으로 전환** — 중복 선언 제거, 누락 컬럼 정합.
- **api_credential(유일한 복합 자연키)을 surrogate id PK 로 전환** — 전 테이블 "단일 id PK" 표준 완성.

L2(소비 서비스)가 자기 테이블들을 같은 표준으로 재구성할 때 상속할 **신규 공개 표면**이기도 하다(L2→L1 선행 작업). L2 도메인 개념 유입은 0 — 순수 L1 인프라 표준화다.

## 2. 범위

**포함**
- `src/shared/persistence/standard-orm-entity.ts` 신설 + `index.ts` export 추가(공개 표면 *추가*).
- 정적 12개 엔티티 → `StandardOrmEntity` 상속 전환(§4 델타 표).
- `api_credential` → surrogate id PK + `(provider, name)` unique 강등(§6).

**제외**
- `BaseOrmEntity` 변경 — **한 글자도 건드리지 않는다**(L2 기존 상속 무영향의 근거).
- `domains` 변경 — bigint id 유지(§5).
- 도메인 모델·매퍼·컨트롤러·DTO·HTTP 형상 변경 — ORM 선언 위치만 옮긴다.
- creator_id/updater_id **값 채움**(인증 H 영역 — 지금은 전부 null 유지, ADR 0033 그대로).
- 마이그레이션 — 없음(§3.19: ORM 수정 + dev synchronize + 멱등 시드가 스키마 소유).

## 3. StandardOrmEntity 정의

위치: `src/shared/persistence/standard-orm-entity.ts` (BaseOrmEntity 와 같은 공유 영속 인프라 계층).

```
StandardOrmEntity extends BaseOrmEntity (abstract)
├── id          @PrimaryColumn uuid          — 앱이 crypto.randomUUID 로 생성(기존 패턴 그대로, DB uuid 확장 비의존)
├── domain_id   @Column bigint NOT NULL      — bigintNumberTransformer, 테넌트 스코프(ADR 0033)
├── creator_id  @Column uuid NULL            — 인증(H) 도입 전까지 null(스키마만 준비)
├── updater_id  @Column uuid NULL            — 〃
└── (상속) created_at·updated_at             — BaseOrmEntity 그대로
```

- 컬럼명·타입·nullability 는 현 12개 엔티티의 실측 선언과 동일하고, `STANDARD_COLUMN_NAMES` 6종과 1:1 — **정적 테이블과 동적 테이블이 같은 표준 형상**이 된다.
- BaseOrmEntity 와의 **공존 근거**: 층위가 다르다. BaseOrmEntity = 최소 감사축(타임스탬프만 — PK 형태가 다른 엔티티(domains bigint·api_credential)도 상속 가능). StandardOrmEntity = "표준 데이터 테이블"의 전체 형상. 표준 형상이 안 맞는 테이블은 BaseOrmEntity 직계로 남는다.

## 4. 엔티티별 델타 표 (전수 실측 — 2026-06-07 코드 기준)

12개 전부 id(uuid PK·앱 생성)·domain_id(bigint+transformer)는 보유 — 이 둘은 전 엔티티 "중복 제거"다. 갈리는 건 creator_id/updater_id 뿐이다.

| # | 엔티티(테이블) | id | domain_id | creator/updater_id | 스키마 델타 |
|---|---------------|----|-----------|--------------------|------------|
| 1 | common_codes | 제거(중복) | 제거(중복) | 제거(중복) | **불변** |
| 2 | common_code_details | 제거 | 제거 | 제거 | **불변** |
| 3 | menus | 제거 | 제거 | 제거 | **불변** |
| 4 | menu_buttons | 제거 | 제거 | **추가(nullable)** | **+2 컬럼** |
| 5 | menu_columns | 제거 | 제거 | **추가(nullable)** | **+2 컬럼** |
| 6 | menu_details | 제거 | 제거 | 제거 | **불변** |
| 7 | menu_detail_buttons | 제거 | 제거 | **추가(nullable)** | **+2 컬럼** |
| 8 | menu_detail_columns | 제거 | 제거 | **추가(nullable)** | **+2 컬럼** |
| 9 | terminologies | 제거 | 제거 | **추가(nullable)** | **+2 컬럼** |
| 10 | entities (entity-def) | 제거 | 제거 | 제거 | **불변** |
| 11 | entity_columns | 제거 | 제거 | 제거 | **불변** |
| 12 | entity_children | 제거 | 제거 | 제거 | **불변** |

- **불변 7개**: 선언 위치만 베이스로 이동 — 동작·스키마 변화 0.
- **+2 컬럼 5개**: creator_id/updater_id(uuid, nullable)가 *추가*된다. 동작 불변은 아니지만(정직히 "추가 nullable"로 기록) — ① nullable 이라 기존 행·시드·쓰기 경로에 영향 없고 ② 마이그레이션 없음(§3.19 dev synchronize)이라 안전하며 ③ 인증(H) 예약 스키마의 누락 정합이기도 하다(ADR 0033 의 "감사 컬럼 전면"이 5곳에서 빠져 있던 것).
- 컬럼 물리 순서는 상속 때문에 달라질 수 있으나 synchronize 재생성 환경에서 코스메틱 — 의미 없음.

## 5. domains 제외 근거

domains 는 **테넌트 루트**다 — id 가 bigint 자동증가(전 메타 테이블의 domain_id 가 가리키는 값)이고, 자기 자신이 스코프의 원점이라 domain_id 를 가질 수 없다. uuid id + domain_id 를 강제하는 StandardOrmEntity 와 형상이 원리적으로 다르므로 **BaseOrmEntity 직계로 유지**한다.

## 6. api_credential 전환 절차 (terminologies 전례 패턴 + 1점 변형)

terminologies 가 같은 전환의 전례다: 자연키 PK → surrogate id(uuid) PK + 자연키는 unique 강등. api_credential 에 동일 적용하되, **id 채움 방식 한 점만 다르다**.

| 항목 | 현재 | 전환 후 |
|------|------|--------|
| PK | (provider, name) 복합 | **id uuid** (DB default `gen_random_uuid()`) |
| provider·name | @PrimaryColumn | 일반 @Column + **`@Index(['provider','name'], { unique: true })`** |
| value·meta·active | 그대로 | 그대로 |
| 베이스 | BaseOrmEntity | **BaseOrmEntity 유지** (StandardOrmEntity 아님 — 아래) |

- **id = DB default `gen_random_uuid()`** (PG 13+ 내장 함수 — 확장 불요): 이 테이블의 유일한 쓰기 경로는 **사용자 수동 INSERT**(어댑터는 읽기 전용·앱 쓰기 0)다. terminologies 처럼 앱 생성(randomUUID)으로 두면 채울 코드가 없다 — DB default 가 수동 INSERT 를 id 없이 기존 그대로 동작하게 한다.
- **StandardOrmEntity 미적용**: domain_id 가 없는 테이블이다. 크레덴셜의 테넌트 스코프 도입은 별도 결정(ADR 0033 영역)이고, 지금 NOT NULL domain_id 를 강제하면 수동 INSERT 사용법과 포트 시그니처 `get(provider, name)` 의 전제가 깨진다. 표준화 범위는 "단일 id PK"까지 — BaseOrmEntity 직계 + 자체 id 로 둔다.
- **CredentialStore 포트 시그니처 불변**: `get(provider, name)` → 어댑터의 `findOne({ provider, name, active: true })` 조회가 PK 든 unique 인덱스든 동일하게 동작(성능도 동등 — unique 인덱스). **공개 계약(포트·Credential 도메인 모델) 변화 0.**
- **ORM 엔티티는 internal**(index.ts 비공개 — 모듈 forFeature 로만 합류)이라 엔티티 형상 변화 자체가 계약 밖이다.
- **중복 차단 유지**: 복합 PK 가 막던 (provider, name) 중복을 unique 제약이 동일하게 막는다 — 수동 INSERT 재실행 시 충돌 동작 변화 없음.
- **§3.3 무관**: 컬럼 추가는 값 조회·노출이 아니다. value 접근 금지 규칙 그대로.

## 7. 멱등·회귀 보장

- **시드 헬퍼 5종은 전부 자연키 수렴 upsert** 다(메뉴=path/name, 컬럼·버튼·코드값=name 기준 — id 기준 아님). 표준 컬럼이 베이스로 이동하든 추가되든 **수렴 키가 안 바뀌므로 멱등성 영향 0** — 두 번 돌려도 중복이 쌓이지 않는 동작이 그대로 유지된다.
- +2 컬럼 5개 테이블: 시드가 creator/updater 를 명시하지 않으므로 nullable 기본 null — 시드 형상(공개 계약) 불변.
- terminologies 는 `/data` adopt 테이블 — 추가되는 두 컬럼이 정확히 `HIDDEN_RESPONSE_COLUMNS`(creator_id·updater_id)에 속해 **GET 응답 형상 불변**이고, 동적 스토어의 표준 컬럼 합성(`mapped.has('creator_id')` 등)이 이미 컬럼 존재를 조건부로 처리하므로 쓰기 경로도 그대로 동작한다.
- 회귀 경계는 통합테스트(`npm run test:it`): platform·dynamic-entity·credential int-spec 이 시드 멱등·CRUD·크레덴셜 조회를 실측으로 잡는다. credential int-spec 의 `repository.save({provider, name, ...})` 는 id DB default 로 그대로 green 이어야 한다(구현 시 확인).

## 8. 계약 영향 분석 (§8.3 — 왜 비파괴인가)

| 계약 표면 | 영향 |
|----------|------|
| ① exports 맵 | **추가만** — `StandardOrmEntity` export 1줄. BaseOrmEntity·기존 export 전부 불변 |
| ② 시드 헬퍼 5종 | 시그니처·멱등성·시드 형상 불변(§7) |
| ③ web 공개 컴포넌트 | 무관(백엔드 ORM 내부) |
| ④ 필드타입 레지스트리 | 무관 |
| ⑤ 메타 타입·HTTP 형상 | 불변 — 매퍼·DTO 를 안 바꾸므로 새 ORM 컬럼은 응답에 안 나타나고, `/data` adopt 경로는 HIDDEN_RESPONSE_COLUMNS 가 가린다 |

호환 불가 변경 0 — **ADR 의 "이전 방법" 절차가 필요 없는 순수 추가**다. L2 통보는 신규 표면 안내로 충분하다(§10).

## 9. 성공 기준 (구현 시 검증 목록)

1. 완료 게이트 전부 green(build·test·test:it·depcruise·dist 실재).
2. **표준 정합 단위 테스트 신설**: StandardOrmEntity 의 컬럼명 집합 + BaseOrmEntity 타임스탬프 = `STANDARD_COLUMN_NAMES` 와 정확히 일치함을 고정(정적·동적 표준이 다시 갈라지는 것을 테스트로 차단).
3. 정적 12개에 표준 4컬럼 개별 선언 잔존 0(grep 으로 확인).
4. credential int-spec green — 수동 INSERT 경로(id 생략) 동작을 it 로 고정.
5. 시드 2회 실행 멱등 유지(기존 it 가 커버).

## 10. L2 상속 가이드 + 통보 메모

L2 는 `import { StandardOrmEntity } from '@metaframe/backend'` 후 자기 테이블 엔티티가 상속한다 — 표준 6컬럼(id·domain_id·created_at·updated_at·creator_id·updater_id)을 받고 **비즈니스 컬럼만 선언**한다. unique 인덱스는 `(domainId, ...)` 복합으로 자기 클래스에 단다(L1 12개와 동일 패턴).

**L2 통보 메모(소비 서비스 작업 채널 전달용):**
> StandardOrmEntity 신규 제공(@metaframe/backend 루트 export) — L2 소비측은 자기 도메인 테이블을 이 베이스 상속으로 재구성하면 된다. id(uuid PK·앱 생성)·domain_id·creator_id·updater_id·타임스탬프가 베이스에서 오고 비즈니스 컬럼만 선언한다. 기존 BaseOrmEntity 상속 엔티티는 무영향(비파괴 — BaseOrmEntity 불변, 신규 표면 추가만). 근거·형상은 metaframe ADR 0039.

## 11. 리스크

- **+2 컬럼 5테이블은 "동작 불변"이 아니라 "추가 nullable"** — synchronize 환경이라 무해하지만, 보고·문서에 불변으로 위장하지 않는다(본 스펙이 그 기록).
- TypeORM 추상 베이스 2단 상속(@PrimaryColumn 포함)은 terminologies 등 기존 1단 상속과 같은 메커니즘이라 리스크 낮음 — it 가 실측 검증.
- `gen_random_uuid()` 는 PG 13+ 전제 — 이 repo 의 PG 대상 버전 범위 안(신규 제약 아님).

## 12. 다음 단계

`/next` 로 구현: StandardOrmEntity 신설 → 12개 상속 전환 → api_credential 전환 → 표준 정합 단위 테스트 → 완료 게이트 → WRITE-BACK.
