# 공유 인프라 레이어 (재사용 프레임워크 토대) — 1호 조각: 타임스탬프 베이스 엔티티

- 날짜: 2026-06-03
- 단계: 횡단(인프라 토대, 1단계 진행 중 추출)
- 관련: [ADR 0012 공유 인프라 레이어](../decisions/0012-shared-infra-layer.md), [ARCHITECTURE §4.1](../../ARCHITECTURE.md), [ADR 0007 크레덴셜 스토어](../decisions/0007-credential-store.md)
- 상태: 🟡 설계 완료 / 구현 전 (구현은 `/next`)

## 1. 목적
여러 모듈·향후 다른 프로젝트(예: 어뮤즈 트래블)에서 재사용할 공통 인프라 조각을 **"나중에 떼어낼 수 있는" 깨끗한 공유 레이어**로 추출하기 시작한다. 단 CLAUDE.md §3.2 를 지켜 **예측이 아니라 추출로** 키운다 — 지금 실제로 2곳 이상에서 필요한 것만. 1호 조각은 모든 ORM 엔티티가 요구하는 `created_at`/`updated_at` 베이스 엔티티다.

## 2. 범위

### 포함
- `src/shared` 공유 레이어 신설(평평한 기술 관심사 분류).
- `src/shared/persistence/base-orm-entity.ts` — 추상 `BaseOrmEntity`(타임스탬프 2개).
- 5개 ORM 엔티티가 베이스를 상속하도록 전환. `api_credential` 의 인라인 두 컬럼을 베이스로 통합.
- depcruise 신규 규칙 1개(`shared-is-foundation`) + 게이트 실증.

### 제외 (지금 만들지 않음)
- `packages/*` 패키지화·워크스페이스 분리 — 두 번째 프로젝트가 실제 필요로 할 때(경로만 열어 둠).
- `src/shared/kernel/` 의 실제 코드 — 자리만 문서 예약, 빈 폴더도 만들지 않음.
- ADR 0012 "추출 후보 목록"의 모든 항목(CredentialStore 패턴·VO 베이스·Result 타입·IdGenerator·이벤트 버스 베이스·매퍼 베이스) — 반복이 관찰되면 그때.
- 타임스탬프를 도메인 모델·이벤트로 노출 — 영속 감사 메타데이터로만 둔다.

## 3. 구조 / 레이어 모델
```
src/
├── shared/
│   ├── persistence/
│   │   └── base-orm-entity.ts      ← @CreateDateColumn / @UpdateDateColumn (typeorm 의존 OK)
│   └── kernel/                     ← (예약: 순수 도메인 공용. 지금 비어둠)
├── sourcing/
│   └── adapter/out/.../*.orm-entity.ts   extends BaseOrmEntity
└── <catalog ...>                   (미착수 — 생기면 같은 베이스 재사용)
```
- shared 는 헥사고날 피처 모듈이 아니다. 도메인 모듈(sourcing 등)의 아래에 위치하는 토대 레이어.
- `persistence/`(인프라, ORM 의존 허용)와 `kernel/`(순수 도메인, 추후) 를 폴더로 분리해 둔다 — 나중에 kernel 순수성을 도구로 강제할 수 있게.

## 4. 1호 조각 — `BaseOrmEntity`
- 추상 클래스, 필드 2개:
  - `createdAt` — `@CreateDateColumn({ name: 'created_at', type: 'timestamptz' })`
  - `updatedAt` — `@UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })`
- **id 없음**: 엔티티마다 PK 가 다르다(예: `api_credential`·`brand_candidate` 는 복합 자연키, `source_site` 는 단일 id). 베이스는 타임스탬프만 책임진다.
- **수동 로직 0**: TypeORM 기본 동작에 맡긴다 — insert 시 둘 다 채움, update 시 `created_at` 불변·`updated_at` 자동 갱신. 라이프사이클 훅·수동 `new Date()` 금지.
- 적용:
  - `api_credential` : 기존 인라인 `createdAt`/`updatedAt` 두 컬럼 제거 → 베이스 상속(동작 동일, 정의 단일화).
  - `source_site`·`crawl_recipe`·`crawl_run`·`brand_candidate` : 베이스 상속으로 타임스탬프 **신규 추가**. synchronize 가 컬럼 추가, 기존 행은 `CreateDateColumn` 기본값(now())으로 채워짐(로컬 dev 허용).
- **매퍼 불변**: 도메인 ↔ ORM 매퍼는 타임스탬프를 도메인으로 매핑하지 않는다(감사 메타데이터). 도메인 순수 모델·단위테스트 변화 0.

## 5. 의존 규칙 (경계 강제)
- 신규 `shared-is-foundation` (depcruise): `from: ^src/shared/` → `to: ^src/(?!shared)[^/]+/` **금지**. 공유 레이어는 어떤 피처 모듈에도 의존하지 않는다(아래로만 흐름).
- 모든 모듈은 shared 를 import 가능(추가 규칙 불필요 — base 가 `domain|adapter` 가 아닌 `shared/persistence/` 라 기존 `no-cross-module-internal` 에 안 걸린다).
- `domain-stays-pure` 유지: 피처 모듈의 `domain/` 은 ORM 을 import 하지 않으므로 `BaseOrmEntity`(인프라)와 무관 — 도메인 순수성 충돌 없음.

## 6. 성공 기준 (테스트)
- `lint` · `build` · `depcruise` green. depcruise 모듈 수가 shared 추가분만큼 늘고 위반 0.
- **게이트 실증**: shared → sourcing import 프로브로 `depcruise` exit 2 확인 후 프로브 삭제.
- 기존 단위/통합 테스트 전부 green(회귀 0). 도메인 단위테스트 불변.
- 통합테스트: `api_credential` 왕복에서 타임스탬프 보존(기존 동작 유지) + 신규 엔티티(예: `source_site`) insert 시 `created_at`/`updated_at` 채워짐, update 시 `updated_at` 이 `created_at` 이후로 갱신됨을 확인(작게 1~2개).

## 7. 리스크
- synchronize 가 기존 테이블에 NOT NULL 타임스탬프 컬럼 추가 → `CreateDateColumn` 기본값(CURRENT_TIMESTAMP)으로 기존 행이 채워져 로컬 dev 에서는 안전. 운영 마이그레이션은 배포 단계 별도(지금 범위 밖).
- shared 레이어가 비대해질 위험 → ADR 0012 "추출 후보 목록 + 2회 반복 규칙"으로 통제. 예측 추출 금지.

## 8. 다음 단계
- `/next` 로 구현: `BaseOrmEntity` 작성 → 5개 엔티티 상속 전환(`api_credential` 통합) → depcruise 규칙 추가·게이트 실증 → 통합테스트 보강 → green 확인.
- (이후 추출은) catalog 모듈이 생겨 첫 엔티티가 베이스를 재사용할 때, 또는 추출 후보가 2회 반복될 때.
