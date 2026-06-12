# 0075 — L1 기본 DB명 중립화 + 데모 DB 통일 (I-49)

> 상태: 채택(설계·코드 0) · 날짜: 2026-06-12 · 스펙: [2026-06-12 계정·역할 화면 분리 + 메뉴 단위 권한](../specs/2026-06-12-account-role-screens-and-menu-permissions.md) §2.6
> 관련: [0033 멀티테넌트 골격](0033-multi-tenancy-skeleton.md)·[0034 마이그레이션 보류](0034-meta-schema-reference-alignment-and-migrations.md) · 이슈: STATUS I-49

## 맥락 (실측)

I-49(seedEntities 死메타0 디버깅 중 발견):

1. **★L1 도메인명 하드코딩(§8.1 위반)**: `shared/persistence/data-source-options.ts:14` 의 기본 DB 가 `process.env.DB_NAME ?? 'ecommerce_copilot'` — **L1 중립 코드에 특정 L2 서비스 이름이 박혀 있다**. `buildDataSourceOptions` 는 공개 export(`index.ts:71`)다. `test/it-db-name.ts:5` 도 같은 base.
2. **데모 메타 DB ↔ 동적 store DB 분리**: 데모 메타 DataSource=`demoDatabaseName()=DB_NAME ?? 'metaframe_demo'`, 동적 엔티티 store=`typeorm-dynamic-entity-store.ts:99` 가 `buildDataSourceOptions([])` 를 직접 호출 → `DB_NAME ?? 'ecommerce_copilot'`. **DB_NAME 미설정 시 메타(metaframe_demo)와 동적 데이터 테이블(ecommerce_copilot)이 갈린다**(메뉴/화면=metaframe_demo·`/data` 테이블=ecommerce_copilot). 같은 PG 인스턴스라 둘 다 채워져 동작은 하나, 데이터 격리 의미상 정합하지 않고 데모 시각 검증이 한 DB 에서 일관되지 않다.

## 결정

### 1. L1 기본 DB명 중립화 (§8.1)

- `data-source-options.ts:14` `'ecommerce_copilot'` → `'metaframe'`. `test/it-db-name.ts:5` base 동일(`metaframe_test`).
- **L1 코드·기본값에서 L2 도메인 이름 0** — §8.1("발견 즉시 제거 대상") 이행. 동작 변경(기본 DB명)이라 별도 결정으로 분리한 것을 여기서 확정.

### 2. 데모 DB 통일 = 데모가 DB_NAME 설정 (L1 무변경)

- **L1 store 는 데모를 모른다**(중립·§8.1) — 동적 store 에 demo 오버라이드를 주입하지 않는다.
- 대신 **데모가 `DB_NAME=metaframe_demo` 를 데모 실행/시드 컨텍스트에 설정**(데모 .env·`demo:seed`/`demo:service` 스크립트). 그러면 `demoDatabaseName()` 과 `buildDataSourceOptions([])`(동적 store) 둘 다 `metaframe_demo` 로 수렴 — **메타·동적 데이터가 한 DB**. 코드 변경은 데모(apps/demo)뿐, L1 0.
- `demoDatabaseName()` 은 그대로(시드 `CREATE DATABASE` 단일 출처). DB_NAME 설정 시 그 값을 반환하므로 정합.

## 기각

- **동적 store 에 demo DB명 DI 주입**: L1 store 가 데모를 알게 됨(§8.1 위반·중립 깨짐). 데모가 환경변수로 통일하는 것이 L1 비침투.
- **L1 기본값을 `metaframe_demo` 로**: 데모 전용 이름을 L1 기본에 박는 것도 중립 위반. L1=`metaframe`(범용)·데모=`metaframe_demo`(데모가 명시).
- **마이그레이션 동반**: 운영 데이터 없음·멱등 시드가 스키마 소유(§3.19·ADR 0034 보류) — DB 재생성/synchronize 로 충분.

## 계약 영향 (§8.3)

- **동작 변경(통보 대상)**: `buildDataSourceOptions`(공개 export) 기본 DB명 `ecommerce_copilot`→`metaframe` — **DB_NAME 미설정 시에만** 영향. L2 가 DB_NAME 을 명시하면 무영향.
- **L2 이전 메모**: "DB_NAME 미설정 환경은 기본 DB 가 `metaframe` 로 바뀐다. 기존 `ecommerce_copilot` 를 계속 쓰려면 `DB_NAME=ecommerce_copilot` 를 명시하라." 인증+멀티테넌트 묶음(0052~0075) L2 통보에 합류.
- 데모 `.env.example` 주석 갱신(DB_NAME 기본 metaframe_demo 명시). 테스트는 `_test` 강제라 무영향(`metaframe_test`).

## 검증

기존 it 파리티(DB명 무관·test:it 는 `_test` 강제) + 데모 시각(§5.2): fresh seed 후 메뉴·화면·`/data` 데이터가 **한 DB(metaframe_demo)** 에서 일관되게 보임(데모 DB 리셋 절차 — dropdb/createdb + GRANT).
