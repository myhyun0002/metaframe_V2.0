# ADR 0012 — 공유 인프라 레이어 (`src/shared`) + 1호 조각 `BaseOrmEntity`

- 상태: 채택됨
- 날짜: 2026-06-03
- 관련: [ARCHITECTURE §4.1 shared/kernel](../../ARCHITECTURE.md), [0007 크레덴셜 스토어](0007-credential-store.md), [공유 인프라 레이어 스펙](../specs/2026-06-03-shared-infra-layer.md)

## 맥락
여러 ORM 엔티티(`source_site`·`crawl_recipe`·`crawl_run`·`brand_candidate`·`api_credential`)가 `created_at`/`updated_at` 감사 컬럼을 필요로 한다. 지금은 `api_credential` 한 곳만 이 두 컬럼을 인라인으로 갖고 있고 나머지 4개는 없다. 같은 컬럼 정의가 엔티티마다 반복되면 표류한다.

동시에 이 프로젝트는 **재사용 가능한 공통 인프라 조각을 "나중에 떼어낼 수 있는" 깨끗한 공유 레이어로** 키우려 한다(향후 다른 프로젝트, 예: 어뮤즈 트래블에서 재사용). 단 CLAUDE.md §3.2(무조건 단순·미리 만들기 금지)에 따라 **예측으로 프레임워크를 부풀리지 않고, 지금 실제로 2곳 이상에서 필요한 것만 추출**한다. 프레임워크는 예측이 아니라 추출로 자란다.

타임스탬프 베이스 엔티티는 그 첫 정당한 추출 트리거다(5개 엔티티가 동일한 두 컬럼을 요구).

## 결정

### 1) 공유 레이어를 `src/shared` 에 신설 (지금) — 패키지화는 두 번째 프로젝트가 실제 필요로 할 때
- 모놀리식 안의 경계 명확한 `src/shared` 레이어로 둔다. ARCHITECTURE §4.1 이 이미 `shared/` 를 명시한다.
- shared 는 헥사고날 **피처 모듈이 아니다** — `domain/`·`adapter/` 하위구조를 쓰지 않는 **평평한 기술 관심사 분류**다.
  - `src/shared/persistence/` : ORM·영속 인프라 조각(typeorm 의존 OK). **여기에 `BaseOrmEntity`**.
  - `src/shared/kernel/` : 순수 도메인 공용(VO 베이스·Result 등) 자리로 **문서상 예약만**. 지금 코드·빈 폴더 만들지 않음(YAGNI). 순수/인프라를 폴더로 갈라 두어야 나중에 depcruise 로 kernel 순수성을 강제할 수 있다.
- **패키지화(`packages/*` 또는 별도 repo)는 지금 하지 않는다.** 두 번째 프로젝트가 **실제로** 이 조각을 필요로 하는 시점에 `src/shared` → 패키지로 승격(버전 부여)한다. 지금은 그 경로만 열어 둔다(워크스페이스·package.json 분리 금지).

### 2) 의존 규칙 — shared 는 토대(아래로만), 모든 모듈은 shared 의존 가능
- 신규 depcruise 규칙 `shared-is-foundation`: `from: ^src/shared/` → `to: ^src/(?!shared)[^/]+/` **금지**. 공유 레이어는 어떤 피처 모듈(sourcing 등)에도 의존하지 않는다.
- "모든 모듈이 shared 를 의존 가능"은 추가 규칙 없이 성립한다: 기존 `no-cross-module-internal` 은 타 모듈의 `domain|adapter` 만 막는데 `BaseOrmEntity` 는 `shared/persistence/` 에 있어 매칭되지 않는다 → import 허용.
- 헥사고날·경계 규칙과 충돌 없음: `BaseOrmEntity` 는 ORM(인프라)이라 어차피 피처 모듈의 `domain/` 은 그것을 import 하지 않는다(domain-stays-pure 유지). 도메인 모델은 타임스탬프를 모른다.
- 게이트 실증: shared 가 sourcing 을 import 하는 프로브 파일을 일부러 넣어 `depcruise` 가 exit 2 로 깨지는지 확인 후 삭제(과거 경계 게이트 실증 방식 재사용).

### 3) 1호 조각 `BaseOrmEntity` — 타임스탬프 2개만, 수동 로직 0
- 추상 클래스: `@CreateDateColumn({ name:'created_at', type:'timestamptz' }) createdAt` + `@UpdateDateColumn({ name:'updated_at', type:'timestamptz' }) updatedAt`.
- **id 를 넣지 않는다.** 엔티티마다 PK 가 다르다(복합 자연키 vs 단일 id). 베이스는 타임스탬프만 책임진다.
- **수동 갱신 로직을 두지 않는다.** TypeORM 기본 동작(insert 시 둘 다 채움 · update 시 created_at 불변 · updated_at 자동 갱신)에 전적으로 맡긴다.
- 5개 엔티티 전부 `extends BaseOrmEntity`. `api_credential` 의 기존 인라인 두 컬럼은 제거하고 베이스로 통합한다. 나머지 4개는 컬럼이 신규 추가된다(synchronize, 기존 행은 default now()).
- **매퍼 불변**: 타임스탬프는 영속 감사 메타데이터다. 도메인 모델로 매핑하지 않으며 도메인 순수 모델·단위테스트는 변하지 않는다.

## 추출 후보 목록 (지금 만들지 않음 — YAGNI 명시)
아래는 **반복이 관찰되면(2회 이상 실제 필요)** 그때 같은 방식으로 추출할 후보다. 지금은 목록으로만 남기고 **구현하지 않는다.** 예측으로 미리 만들지 않는다.

- **CredentialStore 패턴** (port + adapter) — 현재 sourcing 전용. 두 번째 모듈/프로젝트가 키 관리를 요구하면 `shared` 로.
- **도메인 VO 베이스** (`shared/kernel`) — 동등성·불변 VO 공통 골격.
- **Result / Either 타입** — 예외 대신 실패를 값으로 표현하는 패턴이 반복되면.
- **IdGenerator 포트** — 현재 sourcing out-port. 다른 모듈도 ID 생성을 요구하면.
- **IntegrationEventPublisher / 인메모리 이벤트 버스 베이스** — 두 번째 모듈이 경계 이벤트를 발행/구독하기 시작하면.
- **도메인↔ORM 매퍼 베이스** (`toSnapshot`/`reconstitute` 패턴) — 매퍼가 모듈마다 반복되면.

## 대안
- **로컬 base (sourcing 안에 두고 보류)**: 모듈이 아직 1개뿐이라 엄격한 YAGNI 로는 타당. 그러나 동일 두 컬럼을 요구하는 엔티티가 이미 5개고 두 번째 프로젝트 재사용 의도가 명시되어, 지금 `src/shared` 레이어를 세워 두면 catalog 가 생길 때 즉시 재사용된다. → 지금 신설 채택.
- **베이스에 id 포함**: 엔티티들의 PK 가 이질적(복합 자연키 등)이라 공통 id 를 강제할 수 없다 → 타임스탬프만.
- **지금 packages 로 분리**: 두 번째 프로젝트가 아직 없어 과설계 → 경로만 열어 둠.

## 결과
- 신규 파일 `src/shared/persistence/base-orm-entity.ts`, depcruise 규칙 1개 추가.
- 5개 ORM 엔티티가 베이스를 상속, `api_credential` 두 컬럼 통합, 나머지 4개에 타임스탬프 추가.
- 도메인 순수성·매퍼·도메인 단위테스트 불변.
- 구현은 `/next` 가 수행(이 ADR 은 결정만).
