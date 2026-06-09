# 객체 한 건 upsert — PK 값 분기 (queryFor 타입드 빌더)

> 2026-06-10 · ADR 0051 · 순수 추가(기존 배열형 upsert·객체형 insert/update/delete 불변·파리티)

## 1. 목적

`queryFor` 타입드 빌더(`packages/backend/src/shared/query/query-builder.ts`)에 **객체(엔티티 형상) 한 건을 그대로 넘기면 새 행이면 insert·기존 행이면 update** 하는 단건 upsert 진입을 더한다. 객체 기반 CRUD(0050)가 insert·update·delete 단건을 메웠으나, "있으면 고치고 없으면 넣어라"는 흔한 단건 의도는 호출자가 직접 PK 유무를 보고 insert/update 를 갈라 호출해야 한다. 이 갈림을 빌더가 PK 메타로 자동 처리한다.

이 시스템의 PK 는 전부 DB 생성(DEFAULT/serial)이다 — **객체에 PK 값이 있으면 이미 저장된 기존 행, 없으면 아직 저장 안 된 새 행**이라는 등식이 성립한다. 그래서 SQL `ON CONFLICT` 가 아니라 **PK 값 유무로 insert/update 를 고르는 분기형**으로 구현한다(§3.1, ON CONFLICT 기각은 ADR 0051).

## 2. 범위

### 포함
- `upsert(obj: Partial<T>): Promise<T>` — 객체 한 건 upsert 오버로드(저장된 1행 반환).
- PK 값 분기: `obj[pk]` 가 있으면(undefined/null 아님) update, 없으면 insert.
- update 경로: 객체에 **담긴 칼럼만**(undefined·PK 제외) SET · WHERE pk · scope AND 병합.
- insert 경로: 새 행(PK 자동 생성) · scope 각인.
- PK 자동 인식 — 기존 `primaryKeyField(repo)` 재사용(단일 PK 전제·복합/부재는 안내 throw).

### 제외
- SQL `ON CONFLICT` 기반 단일문 upsert — 의미론상 PK-자동 + 부분 SET 불가(ADR 0051 실측 근거). 동시성 원자 upsert 가 진짜 필요해지면 명시 conflict·전체행으로 별도 설계.
- 기존 배열형 `upsert(rows, conflict)` 의미 변경 — 그대로 유지(파리티).
- HTTP·화면 노출 — 코드 API 전용(기존 CRUD 와 동일).

## 3. 설계 (오버로드 순수 추가)

기존 `upsert(rows, conflict)` 시그니처는 한 글자도 바꾸지 않는다. 같은 메서드 이름에 1인자 객체 오버로드를 더하고 런타임은 **`Array.isArray`** 로 분기한다(1인자·비배열 → 객체형). 내부는 기존 실행기(`insertRows`·`updateRows`)에 그대로 위임 — 로직 중복 0.

```
upsert(rows: Partial<T>[], conflict: (c) => ColumnRef[]): Promise<void>   // 기존(배열·충돌 컬럼형)
upsert(obj: Partial<T>): Promise<T>                                        // 신규(객체 PK 분기형)
```

### 3.1 동작 (★ON CONFLICT 아님 — PK 값 분기)
1. `Array.isArray(첫 인자)` → 배열이면 기존대로 `upsertRows`(충돌 컬럼 멱등 upsert). 비배열(객체)이면 아래.
2. PK propertyName 을 메타에서 읽는다(`primaryKeyField` 재사용·§3.3).
3. `obj[pk]` 가 PK 값.
   - **있으면(undefined·null 아님) → update**: 객체에 담긴 칼럼 중 PK·undefined 를 뺀 것만 `setValues` 로 추려 `updateRows(repo, [{field: pk, op:'eq', value: obj[pk]}], setValues, scope)` 위임 → `UPDATE … SET 담긴칼럼 … WHERE pk = :v AND scope`. 반환은 `obj` 반영본.
   - **없으면 → insert**: `insertRows(repo, [obj], scope)` 위임 → 새 행(PK 자동 생성·scope 각인). 반환은 저장된 1행(`saved[0]`).

update 경로가 "담긴 칼럼만" SET 하는 이유: 객체에 일부 칼럼만 채워 보내면 그 칼럼만 고치고 나머지는 보존한다(부분 수정). PK 는 WHERE 로, scope 는 `updateRows` 가 WHERE 에 병합(테넌트 격리).

### 3.2 분기형의 경계 (한계 — 명시)
PK 값은 있는데 그 행이 DB 에 실제로 없으면 update 가 **0 rows**(insert 로 폴백하지 않는다). 이 시스템 PK 는 전부 DB 생성이라 "PK 값을 가진 객체"는 곧 "이미 저장됐던 행"이므로 이 케이스는 실질적으로 생기지 않는다. 외부에서 PK 를 임의로 지어 넣는 흐름이 생기면 그건 분기형 upsert 가 아니라 명시 conflict 의 단일문 upsert 가 맞다(§2 제외).

### 3.3 PK 자동 인식 (메타 — 0050 재사용)
0050 이 만든 모듈 스코프 헬퍼 `primaryKeyField(repo)`(= `repo.metadata.primaryColumns[0].propertyName`, 단일 PK 아니면 안내 throw)를 그대로 쓴다 — 새 헬퍼·중복 0. 단 객체형 update/delete(0050)는 PK 값 부재를 throw 로 막지만, **upsert 는 PK 값 부재를 insert 신호로 받는다**(throw 아님). 그래서 `pkCondition`(PK 값 없으면 throw) 을 쓰지 않고 `primaryKeyField` + 값 유무 직접 판정으로 분기한다.

## 4. 계약 (공개 API §8.3)

`@metaframe/backend` 루트 진입점이 export 하는 `queryFor`/`TypedQuery` 의 **순수 추가**다:
- 기존 호출(`upsert(배열, 충돌콜백)`)은 시그니처·동작 모두 **불변** — 오버로드 추가는 기존 호출 해석을 바꾸지 않는다(인자 형태 비중첩: 배열+2인자 vs 객체+1인자).
- 객체형 insert/update/delete(0050)·배열형 upsert·전부 불변.
- 호환 불가 변경 **아님** — L2 즉시 통보 불필요. 0041~0050 와 묶어 1회 통보 대기에 합류한다.

## 5. 성공 기준 (死 메타 0 — it 매트릭스)

`query-runner.int-spec.ts` 동형의 실 Postgres it 로 다음을 전수 증명한다:
- `upsert(obj)` **PK 없음 → insert**(새 행 생성·PK 자동 부여·scope 각인·1행 반환).
- `upsert(obj)` **PK 있음 → update**(객체에 담긴 칼럼만 변경·안 담은 칼럼 불변·다른 행 불변).
- **scope 격리** — 다른 테넌트의 같은 PK 객체를 upsert 해도 못 건드림(WHERE pk AND scope 로 0 rows).
- PK 자동 인식(`id` 아닌 PK 명 — `widgetId` 로 실증).
- 복합 PK·PK 부재 엔티티 → 안내 throw(`primaryKeyField`).
- 타입 레벨(`@ts-expect-error`): 잘못된 값 타입 거부.
- **기존 배열형 upsert·객체형 CRUD·0041~0050 파리티(test 197·test:it 134) 전부 불변**(순수 추가 하드 게이트).

## 6. 리스크
- 분기형은 동시성 원자 upsert 가 아니다(§3.2). 단일 트랜잭션에서 두 세션이 같은 새 객체를 동시에 insert 하면 둘 다 들어갈 수 있다 — 그 보장이 필요하면 명시 conflict·단일문 upsert(별도 설계). 현재 코드 API 단건 흐름엔 충분.
- update 경로 반환은 `obj` 반영본(DB 라운드트립 없음)이라 insert 경로(저장 1행=생성 PK·감사 타임스탬프 포함)보다 필드가 적다 — 둘 다 `T`. 필요 시 호출자가 재조회.

## 7. 다음 단계
`/next` 로 query-builder.ts `upsert` 오버로드 추가(`primaryKeyField` 재사용) + 객체 upsert it 매트릭스 구현 → 완료 게이트 전종 → 커밋·push.
