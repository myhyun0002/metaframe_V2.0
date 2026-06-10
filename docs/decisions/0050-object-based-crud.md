# 0050 — 객체 기반 CRUD 오버로드 (queryFor 타입드 빌더)

> 2026-06-10 · 스펙 [2026-06-10-object-based-crud](../specs/2026-06-10-object-based-crud.md) · 순수 추가(파리티)

## 맥락

`queryFor` 타입드 빌더의 쓰기는 전부 "행 배열 insert · where 누적 후 update/delete" 형태다. "이 엔티티 객체 1건을 저장/수정/삭제" 같은 단건 의도를 표현하려면 호출자가 PK 조건(`{field:'id', op:'eq', value: …}`)을 손으로 조립해야 한다 — 흔한 패턴인데 보일러플레이트가 매번 든다. 칼럼·PK 를 메타에서 자동으로 잡아 객체 한 건을 그대로 넘기는 진입을 더한다.

## 결정

`query-builder.ts` 의 `insert`/`update`/`delete` 에 **객체 기반 오버로드를 순수 추가**한다. 기존 시그니처·동작은 불변. 런타임은 인자 수·`Array.isArray` 로 분기하고 내부는 기존 실행기(`insertRows`/`updateRows`/`deleteRows`)에 위임한다(로직 중복 0). PK 는 `repo.metadata.primaryColumns[0].propertyName` 으로 자동 인식한다(단일 PK 전제).

- `insert(row: Partial<T>): Promise<T>` — 단건(저장된 1행).
- `update(obj, select): Promise<void>` — `obj` 의 PK 로 WHERE, `select` 가 지정한 칼럼만 SET.
- `delete(obj): Promise<void>` — `obj` 의 PK 로 WHERE DELETE.
- scope 는 객체형에도 AND 병합(테넌트 격리).

## 기각안

- **문자열 칼럼명으로 select** (`update(obj, ['price'])`) → **기각**. 빌더 전체가 칼럼 변수(`c.price`) 기반이라 일관성이 깨지고 오타·없는 칼럼을 컴파일이 못 잡는다. **칼럼 변수 select**(`(c) => [c.price]`) 채택 — 타입 안전·기존 upsert `conflict` 콜백과 동형.
- **이름 분리 메서드** (`insertOne`/`updateByKey`/`deleteByKey`) → **기각**. 표면이 늘고 "insert 는 무엇으로 부르나"가 갈린다. **오버로드** 채택 — 인자 형태가 기존과 겹치지 않아(배열 vs 객체·1 vs 2인자·0 vs 1인자) 런타임 분기가 명확하고 표면이 한 이름으로 모인다.
- **PK `id` 하드코딩** → **기각**. 엔티티마다 PK 명이 다를 수 있다. 메타(`primaryColumns`)에서 읽는다 — 실측으로 `propertyName` 접근 고정.
- **복합 PK 자동 처리** → **기각(이번 범위 밖)**. 무엇을 키로 쓸지 모호. 안내하며 throw 해 막다른 길을 없애고, 복합 PK 는 기존 where 누적형을 쓴다.

## 계약 (공개 API §8.3)

`queryFor`/`TypedQuery` 의 **순수 추가**다. 기존 호출(`insert(배열)`·`update(값)`·`delete()`)은 시그니처·동작 불변 — 오버로드 추가가 기존 해석을 바꾸지 않는다(인자 형태 비중첩). 호환 불가 변경 **아님**.

**L2 통보**: 즉시 통보 불필요. 0041~0049(전부 순수 추가) 와 묶어 L2 1회 통보에 합류했다(통보 완료 2026-06-10) — "L1 코드 쿼리 빌더에 객체 한 건 CRUD 진입이 늘었다(기존 호출 불변)"는 신규 표면 안내 한 줄.

## 死 메타 0

객체형 insert/update/delete·PK 자동 인식·PK 누락 throw·복합 PK throw·scope 격리·`select` 안 한 칼럼 불변을 실 Postgres it 매트릭스로 증명한다. 타입 레벨 `@ts-expect-error` 가 잘못된 select/값 타입을 컴파일 단계에서 거부한다. 기존 where형/배열형·0041~0048 파리티 전부 불변이 하드 게이트.
