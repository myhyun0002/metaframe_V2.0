# 0051 — 객체 한 건 upsert: PK 값 분기 (ON CONFLICT 기각)

> 2026-06-10 · 스펙 [2026-06-10-object-upsert](../specs/2026-06-10-object-upsert.md) · 순수 추가(파리티)

## 맥락

객체 기반 CRUD(0050)가 `queryFor` 빌더에 객체 한 건 insert·update·delete 를 메웠다. 남은 흔한 의도는 "있으면 고치고 없으면 넣어라"(upsert) 단건이다 — 지금은 호출자가 객체의 PK 유무를 직접 보고 insert/update 를 갈라 불러야 한다. 빌더가 이 갈림을 PK 메타로 자동 처리한다.

이 시스템 PK 는 전부 DB 생성이다. 그래서 **객체에 PK 값이 있으면 이미 저장된 기존 행, 없으면 새 행**이라는 등식이 성립한다 — 이 등식이 분기형 upsert 의 근거다.

## 결정

`query-builder.ts` `upsert` 에 **객체 한 건 오버로드를 순수 추가**한다. 기존 배열형 `upsert(rows, conflict)` 는 시그니처·동작 불변. 런타임은 `Array.isArray` 로 분기(비배열 1인자 → 객체형)하고, 객체형은 **PK 값 유무로 insert/update 를 고른다**(★`ON CONFLICT` 아님).

- `upsert(obj: Partial<T>): Promise<T>` — `obj[pk]` 있으면 update(담긴 칼럼만 SET·WHERE pk), 없으면 insert(새 행·PK 자동).
- PK 는 0050 의 `primaryKeyField(repo)`(`metadata.primaryColumns[0].propertyName`) 재사용 — 단일 PK 전제·복합/부재 throw.
- scope 는 양 경로에 병합(update=WHERE pk AND scope·insert=각인) — 테넌트 격리.
- 내부는 기존 실행기(`insertRows`·`updateRows`)에 위임 — 로직 중복 0.

## ★ 실측 근거 — PK-자동 ON CONFLICT 기각 경위

직전 설계에서 SQL `INSERT … ON CONFLICT (pk) DO UPDATE` 단일문 upsert 를 시도했으나 **이 시스템 전제(PK 전부 DB 생성)와 양립 불가**임을 확인하고 멈췄다. 한계 둘:

1. **NOT NULL / PK-자동 충돌**: `ON CONFLICT (pk)` 가 발화하려면 INSERT 가 **PK 값을 실어야** 한다(충돌할 PK 가 있어야 충돌). 그런데 새 행은 PK 를 비워 DB 가 생성하므로 절대 충돌하지 않고(항상 insert), 기존 행을 노리려면 호출자가 PK 를 손으로 채워야 한다 — PK-자동을 깨는 모순. "객체에 PK 있으면 기존·없으면 새 행"이라는 의도는 **단일 ON CONFLICT 문으로 표현되지 않는다**(판별자가 PK 존재 자체인데, 그 PK 가 INSERT 입력으로 강제되기 때문).
2. **arbiter 부재**: ON CONFLICT 는 명시 arbiter(unique 제약/인덱스)가 필요하다. 객체만 받는(충돌 콜백 없는) upsert 에서 객체 본연의 arbiter 는 PK 뿐인데, 그 PK 는 위 1번 때문에 못 쓴다. 2차 unique 를 arbiter 로 삼으려면 그게 무엇인지 받아야 하고(=배열형의 `conflict` 콜백) 그건 "객체만" 요구를 벗어난다.

결론: 단일문 ON CONFLICT 로는 PK-자동 + 부분 SET 를 동시에 만족할 수 없다. **앱 코드에서 PK 값 유무로 분기**하는 A안이 이 시스템 전제에 맞는 유일한 단순 경로다. (이 한계는 PG ON CONFLICT 의미론과 DB 생성 PK 전제로부터 도출되는 사실이라 별도 스파이크 불요 — 분기 구현은 0050 이 이미 it 로 검증한 `primaryKeyField`·`insertRows`·`updateRows` 와 PK-자동 동작[widgetId 증명]에 그대로 얹는다.)

## 기각안

- **B — 전체행 + 충돌 컬럼 받는 객체 upsert** (`upsert(obj, conflict)`) → **기각**. 전체행을 EXCLUDED 로 덮고 conflict 를 받는 ON CONFLICT 형태인데, 이는 "객체 한 건만 넘기면 PK 자동·부분 SET" 요구를 위배한다(충돌 콜백 강제·전체행 덮어쓰기). 그게 진짜 필요한 동시성 케이스는 §제외로 분리.
- **C — 미추가**(배열형 upsert 로 충분) → **기각**. 배열형은 충돌 컬럼을 강제하고 단건 의도엔 보일러플레이트(PK 조건 수동 조립)가 남아 요구 미충족.
- **순수 `repo.save(obj)`** → **기각**. TypeORM `save` 는 PK 유무로 insert/update 를 자동 가르지만 **scope(WHERE) 를 안 거쳐** 다른 테넌트 행을 덮어쓸 수 있다(스코프 격리 깨짐). 분기형은 update 경로에 `WHERE pk AND scope` 를 박아 격리를 보존한다.
- **PK `id` 하드코딩** → **기각**(0050 동일). 메타에서 읽는다.

## 계약 (공개 API §8.3)

`queryFor`/`TypedQuery` 의 **순수 추가**다. 기존 호출(`upsert(배열, 충돌콜백)`·객체형 insert/update/delete[0050])은 시그니처·동작 불변 — 오버로드 추가가 기존 해석을 바꾸지 않는다(인자 형태 비중첩: 배열+2인자 vs 객체+1인자). 호환 불가 변경 **아님**.

**L2 통보**: 즉시 통보 불필요. 0041~0050(전부 순수 추가) 와 묶어 L2 1회 통보에 합류했다(통보 완료 2026-06-10) — "L1 코드 쿼리 빌더에 객체 한 건 upsert(있으면 수정·없으면 추가) 진입이 늘었다(기존 호출 불변)"는 신규 표면 안내 한 줄. (도메인 중립 — L2 어휘·개수 미언급.)

## 死 메타 0

객체 upsert 의 PK 없음→insert·PK 있음→부분 update·scope 격리·PK 자동 인식(widgetId)·복합/부재 throw 를 실 Postgres it 매트릭스로 증명한다. 타입 레벨 `@ts-expect-error` 가 잘못된 값 타입을 컴파일 단계에서 거부한다. 기존 배열형 upsert·객체형 CRUD·0041~0050 파리티(test 197·test:it 134) 전부 불변이 하드 게이트.
