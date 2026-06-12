# 0072 — 데이터 엔티티 시드 헬퍼(seedEntities)

> 상태: 채택·구현 완료(2026-06-12) · 공개 시드 헬퍼 추가(비파괴 additive)

## 배경

데모(또는 소비 서비스 L2)가 부트스트랩에서 **실 테이블이 있는 데이터 엔티티**를 코드로 만들 길이 없었다.
기존 `seedDynamicEntities`(terminology 편입)는 **이미 존재하는 테이블을 adopt**할 뿐 DDL 을 돌리지 않는다.
파일 업로드 UX 를 데모에서 매번 빌더로 만들지 않고 바로 시각 검증하려면, `col_type='file'` 컬럼이 있는
표본 엔티티(테이블+화면)를 fresh seed 가 만들어 둬야 했다.

self-hosting 의 풀스택([엔티티 생성/적용]→[화면 동기화])을 구동하는 use case(ManageEntityDefs·ApplyEntityDdl·
SyncEntityScreen)는 모두 backend 내부 토큰이라 외부(데모 시드)에서 직접 조합할 수 없었다.

## 결정

엔티티 self-hosting 을 코드로 구동하는 **공개 시드 헬퍼 `seedEntities(app, specs)`** 를 신설한다(시드 헬퍼
7종째). 내부에서 그 use case들을 app.get 으로 조합하므로 **토큰은 노출하지 않는다**(헬퍼가 오케스트레이션
캡슐화). 입력 `EntitySeedSpec = { entity: NewEntityDef, columns: NewEntityColumnDef[] }`.

각 spec 에 대해 멱등하게: 엔티티 정의(name 으로 찾아 없으면 생성·있으면 patch) → 컬럼(name 기준 수렴
upsert·관리 화면 추가분 보존) → **DDL 게이트로 실 테이블 생성/정합**(`applyDdl.apply(id, true)` — 가산적
즉시·이미 정합이면 no-op) → 화면 동기화(`sync.sync` — 빌더 편집 우선·중복 안 쌓임).

`seedDynamicEntities`(adopt·DDL 0)와의 차이는 **새 테이블을 만든다**는 것 하나다.

## 계약 영향(비파괴 additive)

- `@metaframe/backend` 의 시드 헬퍼 계약(§8.3 ②)에 `seedEntities`·타입 `EntitySeedSpec` **추가**. 기존
  헬퍼·표면 변경 0. L2 는 부트스트랩 엔티티 시드에 선택적으로 쓸 수 있다(통보는 묶음 합류).
- 데모: `seed-demo` 가 `sample_doc`(도메인 중립 — title·attachment[file]·memo) 표본을 멱등 시드 +
  CRUD 권한 자동 시드(`provisionForEntity('sample_doc')` — seedEntities 는 repository 직행이라 saveEntities
  의 자동 시드 훅을 안 타므로 명시 호출). fresh seed 로 파일 업로드 UX 를 빌더 없이 바로 검증.

## 실증(死메타 0)

실제 demo:seed 로 `sample_doc` 테이블이 만들어지고(컬럼: 표준 6 + title varchar·**attachment text(file
colType)**·memo text), 화면 메뉴(`/settings/sample_doc`)·CRUD 권한 4종(sample_doc:read/create/update/delete)이
생김을 확인. 재실행은 "DDL 변경 없음"(멱등). 데모 동적 데이터 DB 는 `DB_NAME` 환경변수 해석을 따른다.

## 기각안

- **use case 토큰 다수 공개**: ManageEntityDefs·ApplyEntityDdl·SyncEntityScreen·EntityDefRepository 토큰을
  외부에 노출하면 표면이 넓어지고 조합 책임이 소비측으로 샌다. 헬퍼 하나로 캡슐화하는 게 시드 헬퍼
  계약의 기존 결(seedScreen·seedCommonCodes…)과 일관.
- **데모 표본을 빌더 스모크로만**: 데이터 엔진의 빌더 생성 루프 검증은 그대로 빌더 스모크가 맡되, 파일
  업로드 UX 만큼은 fresh seed 후 바로 보이게 표본을 둔다(사용자 요청·도메인 중립).
