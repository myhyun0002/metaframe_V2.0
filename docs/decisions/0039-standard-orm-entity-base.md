# 0039. ORM 표준 엔티티 베이스 — StandardOrmEntity 신설 + 단일 id PK 표준 통일

> 2026-06-07 · 상태: 채택·구현 완료(2026-06-07). 스펙: [2026-06-07-standard-orm-entity-base](../specs/2026-06-07-standard-orm-entity-base.md).
> 번호는 metaframe 로컬 시퀀스.

## 맥락

- 정적 ORM 12개가 표준 컬럼(id uuid PK·domain_id·creator_id·updater_id)을 **개별 중복 선언** — 같은 코드가 12곳에 복붙(§3.5 위반 상태)이고, 5개(menu_buttons·menu_columns·menu_detail_buttons·menu_detail_columns·terminologies)는 감사 컬럼이 누락돼 ADR 0033 의 "감사 컬럼 전면"이 갈라져 있다.
- 동적 엔티티 엔진은 `STANDARD_COLUMN_NAMES` 로 이미 단일 표준을 강제한다 — 정적만 표준의 단일 출처가 없다.
- `api_credential` 만 복합 자연키 PK(provider, name)로 남아 "전 테이블 단일 id PK" 표준에 구멍이다.
- L2(소비 서비스)가 자기 테이블들을 같은 표준으로 재구성하려 한다 — 상속할 공개 표면이 필요하다(L2→L1 선행 작업).

## 결정

1. **`StandardOrmEntity extends BaseOrmEntity` 신설** — id(uuid PK·앱 생성)·domain_id(bigint)·creator_id·updater_id(uuid nullable)를 한 곳에서 선언. 컬럼명·타입은 `STANDARD_COLUMN_NAMES` 와 1:1(정적·동적 단일 표준). **exports 맵에 등록 = 신규 공개 표면 추가.**
2. **정적 12개를 그 상속으로 전환** — 7개는 중복 제거(스키마 불변), 5개는 creator/updater nullable 2컬럼 추가(누락 정합). 전수 델타는 스펙 §4 표.
3. **api_credential 을 surrogate id 로 전환** — terminologies 전례(id uuid PK + 자연키 unique 강등) 적용. 단 id 는 앱 생성이 아닌 **DB default `gen_random_uuid()`**(쓰기 경로가 사용자 수동 INSERT 뿐이라 앱이 채울 수 없음 — 수동 INSERT 가 id 없이 그대로 동작).
4. **BaseOrmEntity 는 불변** · **domains 제외**(테넌트 루트 — bigint id, domain_id 를 가질 수 없음) · **api_credential 도 StandardOrmEntity 미적용**(domain_id 없음 — 크레덴셜 테넌트 스코프는 별도 결정).

## 왜

- **기능 일원화(§3.5)**: 같은 선언 12곳 복붙 제거 — 표준의 단일 출처를 코드로 만든다.
- **정적·동적 단일 표준**: 엔진이 합성하는 표준 컬럼과 정적 테이블 형상이 같아져, 정적 테이블의 `/data` adopt(terminologies 전례)가 형상 충돌 없이 일반화된다.
- **L2 상속 표면**: L2 소비측이 자기 도메인 테이블들을 코드 몇 줄로 표준 형상에 올린다 — L1 수정 없이 확장(§8.2).
- **BaseOrmEntity 공존**: 층위가 다르다 — Base=최소 감사축(이형 PK 테이블도 상속), Standard=표준 데이터 테이블 전체 형상. Base 를 바꾸면 L2 기존 상속이 깨지므로 *추가*로만 늘린다.

## 영향 (계약 — 비파괴)

- exports 맵: **추가 1줄**(StandardOrmEntity). 기존 export·BaseOrmEntity·시드 헬퍼 5종 시그니처·멱등성·HTTP 형상 전부 불변 — **호환 불가 변경 0, 이전(마이그레이션) 가이드 불요**. 상세 분석은 스펙 §8.
- CredentialStore 포트 시그니처 `get(provider, name)` 불변 — api_credential ORM 은 internal(포트만 공개).
- 시드 멱등: 5종 전부 자연키 수렴 upsert(id 비의존)라 영향 0.
- 스키마: 마이그레이션 없음(§3.19 — dev synchronize + 멱등 시드). +2 컬럼 5테이블은 nullable 추가라 안전.

## L2 통보

> StandardOrmEntity 신규 제공(@metaframe/backend 루트 export) — L2 소비측은 자기 도메인 테이블을 이 베이스 상속으로 재구성하면 된다. id(uuid PK·앱 생성)·domain_id·creator_id·updater_id·타임스탬프가 베이스에서 오고 비즈니스 컬럼만 선언한다. 기존 BaseOrmEntity 상속 엔티티는 무영향(비파괴 — BaseOrmEntity 불변, 신규 표면 추가만). 근거·형상은 metaframe ADR 0039.

## 기각한 대안

- **BaseOrmEntity 에 표준 컬럼 직접 추가**: 기각 — 이형 PK 테이블(domains·api_credential)과 L2 기존 상속 엔티티 전부에 강제돼 호환 불가 변경이 된다. 신규 클래스 추가가 비파괴의 유일한 길.
- **api_credential 현상 유지(복합 PK)**: 기각 — "전 테이블 단일 id PK" 표준에 예외가 남아 제네릭 엔진·L2 가이드의 전제가 갈라진다. 포트 불변으로 전환 비용이 0에 가깝다.
- **api_credential 에 StandardOrmEntity 적용**: 기각 — NOT NULL domain_id 강제가 수동 INSERT 사용법과 포트 시그니처 전제를 깬다. 테넌트 스코프 도입은 별도 결정으로 미룬다.
