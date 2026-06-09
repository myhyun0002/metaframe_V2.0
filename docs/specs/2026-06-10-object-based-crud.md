# 객체 기반 CRUD 오버로드 (queryFor 타입드 빌더)

> 2026-06-10 · ADR 0050 · 순수 추가(기존 where형/배열형 불변·파리티)

## 1. 목적

`queryFor` 타입드 빌더(`packages/backend/src/shared/query/query-builder.ts`)에 **객체(엔티티 형상) 한 건을 그대로 넘기는 CRUD** 진입을 더한다. 지금은 쓰기가 전부 "행 배열 insert · where 누적 후 update/delete" 형태라, "이 엔티티 객체 1건을 저장/수정/삭제" 같은 흔한 단건 의도를 표현하려면 호출자가 PK 조건을 손으로 조립해야 한다. 객체형은 PK 를 메타에서 자동으로 읽어 그 수고를 없앤다 — 칼럼·PK 모두 칼럼 변수/메타로 잡으므로 raw 문자열은 0이다.

## 2. 범위

### 포함
- `insert(row: Partial<T>): Promise<T>` — 단건 insert 오버로드(저장된 1행 반환).
- `update(obj: Partial<T>, select): Promise<void>` — 객체 PK형 update(선택 칼럼만 SET, WHERE pk).
- `delete(obj: Partial<T>): Promise<void>` — 객체 PK형 delete(WHERE pk).
- PK 자동 인식(`repo.metadata.primaryColumns[0].propertyName`) — 단일 PK 전제·복합/부재는 안내 throw.
- 객체형에도 scope AND 병합(테넌트 격리 — 다른 테넌트 행 못 건드림).

### 제외
- 복합 PK 자동 처리 — 무엇을 쓸지 모호하므로 안내하며 throw(필요해지면 별도 설계).
- 객체형 upsert — 기존 `upsert(rows, conflict)` 로 충분(YAGNI).
- HTTP·화면 노출 — 코드 API 전용(기존 CRUD 와 동일).

## 3. 설계 (오버로드 순수 추가)

기존 시그니처는 한 글자도 바꾸지 않는다. 같은 메서드 이름에 오버로드를 더하고 런타임은 **인자 수·`Array.isArray`** 로 분기한다(분기 명확·기존 경로 불변). 내부는 기존 실행기(`insertRows`·`updateRows`·`deleteRows`)에 그대로 위임 — 로직 중복 0.

### 3.1 insert (단건 오버로드)
```
insert(rows: Partial<T>[]): Promise<T[]>   // 기존
insert(row: Partial<T>): Promise<T>        // 신규
```
런타임 `Array.isArray(rowOrRows)` 분기. 배열이면 기존대로 `insertRows`→배열 반환. 단건이면 `insertRows(repo, [row], scope)` 후 저장된 **1행**(`saved[0]`)을 반환. scope 병합은 `insertRows` 가 이미 한다.

### 3.2 update (객체 PK형 오버로드)
```
update(values: Partial<T>): Promise<void>                                       // 기존(where 누적형)
update(obj: Partial<T>, select: (c: Columns<T>) => ColumnRef<T,…>[]): Promise<void>  // 신규(객체 PK형)
```
인자 수로 분기(1=where형·2=객체형). 객체형:
1. PK propertyName 을 메타에서 읽는다(§3.4).
2. `obj[pk]` 가 PK 값. 없으면 무엇이 빠졌는지 안내하며 throw(§7.6).
3. `select(columns)` 가 지정한 칼럼명만 추려 `obj` 에서 값을 읽어 `values` 를 만든다(바꿀 칼럼 명시 — 칼럼 변수).
4. `updateRows(repo, [{field: pk, op:'eq', value: obj[pk]}], values, scope)` 위임 → `UPDATE … SET 선택칼럼 … WHERE pk = :v AND scope`.

`select` 는 **필수** — "무엇을 바꿀지"를 강제해 의도치 않은 전 칼럼 덮어쓰기를 막는다. 누적 where 와 무관(객체형은 PK 기준).

### 3.3 delete (객체 PK형 오버로드)
```
delete(): Promise<void>             // 기존(where형)
delete(obj: Partial<T>): Promise<void>  // 신규(객체 PK형)
```
인자 수로 분기(0=where형·1=객체형). 객체형: PK 읽어 `deleteRows(repo, [{field: pk, op:'eq', value: obj[pk]}], scope)` → `DELETE … WHERE pk = :v AND scope`.

### 3.4 PK 자동 인식 (메타 — 실측 고정)
TypeORM `repo.metadata.primaryColumns: ColumnMetadata[]`, 각 항목의 `.propertyName: string`(클래스 프로퍼티명 = `Condition.field` 규약과 동일)을 읽는다. **실측 확인**(typeorm 타입 정의): `EntityMetadata.primaryColumns` 배열·`ColumnMetadata.propertyName`. `id` 하드코딩 금지.
- `primaryColumns.length === 1` 이 아니면(복합 PK·부재) 무엇을 쓸지 모호하므로 안내하며 throw — 객체형 CRUD 는 단일 PK 전제.
- 단일 PK 추출은 한 헬퍼(`primaryKeyField(repo)`)로 모아 update/delete 가 공유(§3.5 단일 출처).

## 4. 계약 (공개 API §8.3)

`@metaframe/backend` 루트 진입점이 export 하는 `queryFor`/`TypedQuery` 의 **순수 추가**다:
- 기존 호출(`insert(배열)`·`update(값)`·`delete()`)은 시그니처·동작 모두 **불변** — 오버로드 추가는 기존 호출 해석을 바꾸지 않는다.
- 신규 오버로드는 인자 형태가 기존과 겹치지 않는다(insert: 배열 vs 객체·update: 1 vs 2인자·delete: 0 vs 1인자).
- 호환 불가 변경 **아님** — L2 즉시 통보 불필요. 0041~0049 와 묶어 1회 통보 대기에 합류한다.

## 5. 성공 기준 (死 메타 0 — it 매트릭스)

`query-runner.int-spec.ts` 동형의 실 Postgres it 로 다음을 전수 증명한다:
- 단건 `insert(obj)` → 1행 반환·scope 병합.
- 객체 `update(obj, select)` → **선택 칼럼만** 변경·**select 안 한 칼럼 불변**·**다른 행 불변**.
- 객체 `delete(obj)` → 그 행만 삭제.
- PK 자동 인식(`id` 아닌 PK 명도 동작 — 메타에서 읽음 증명).
- PK 값 누락 → 안내 throw.
- 복합 PK → 안내 throw.
- scope 격리 — 다른 테넌트의 같은 PK 객체를 update/delete 해도 안 건드림.
- 타입 레벨(`@ts-expect-error`): `select` 가 없는 컬럼 거부·잘못된 값 타입 거부.
- **기존 where형/배열형 it·0041~0048 파리티 전부 불변**(순수 추가 게이트).

## 6. 리스크
- 복합 PK 엔티티에 객체형을 쓰면 throw — 메시지로 "where 누적형을 쓰라"를 안내해 막다른 길을 없앤다.
- `select` 강제가 "전 칼럼 저장" 의도를 불편하게 할 수 있으나, 의도치 않은 덮어쓰기 방지가 우선(저장은 단건 insert/배열로 가능).

## 7. 다음 단계
`/next` 로 query-builder.ts 오버로드 + PK 헬퍼 + 객체 CRUD it 매트릭스 구현 → 완료 게이트 전종 → 커밋·push.
