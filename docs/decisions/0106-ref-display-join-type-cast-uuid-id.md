# 0106 — 참조 표시 조인 키 타입 캐스팅(식별자 참조) + lookup 읽기 표시 死메타 해소

> 상태: 채택(구현) · 날짜: 2026-06-20 · 관련 스펙: [2026-06-20-grid-setup-advanced](../specs/2026-06-20-grid-setup-advanced.md)
> 선행: 0043(엔티티 참조 조인 — ref_entity/ref_value_field/ref_display_field·`__display`)·0104(공통 lookup 팝업)
> 해소: STATUS I-60(lookup 컬럼 읽기 표시가 raw 코드(id) 노출)

## 맥락

데모 시각 검증에서 발견(I-60): `/settings/sample_doc` 의 분류(`category`) 셀이 읽기 모드에서 참조 대상의 id(uuid)를
그대로 보였다(표시명 '알파' 아님). 편집 lookup 팝업(0104)은 정상.

실측으로 두 가지 원인이 겹쳐 있었다.

1. **참조 메타가 엔티티 컬럼이 아니라 화면 컬럼에만 선언됨.** 읽기 표시명(`col__display`)은 조회 경로(`/data/:entity`)가
   `buildRefSpecs` 로 **entity_columns** 의 ref 메타를 읽어 leftJoin 으로 만든다(0043). 데모 시드는 ref 를
   `menu_columns` 에만(SQL UPDATE) 박고 엔티티 컬럼엔 안 박아 RefSpec 이 0개 → join 0 → `__display` 부재.
2. **참조키 타입 불일치.** lookup 이 저장하는 식별자는 대상의 surrogate id(uuid)인데 본 컬럼은 `string`(varchar)이라
   값을 text 로 담는다. 조인 ON `ref.id = e.category` 는 `uuid = varchar` 라 Postgres 가 거부한다(재현 스파이크로
   `operator does not exist: uuid = character varying` 확인). 0043 의 기존 테스트는 text=text(업무키 'code')만
   검증해 이 경로가 드러나지 않았다.

## 결정

### 1. 참조 조인 키를 text 로 캐스팅한다 (엔진·query-runner)

단일/배열 참조의 매칭 조각에서 양쪽(또는 참조키 쪽)을 `::text` 로 캐스팅한다.

- 단일: `leftJoin ... ON ref.{value}::text = e.{column}::text`.
- 배열: 상관 서브쿼리 멤버 `a.{value}::text = ANY(jsonb_array_elements_text(...))`(원소는 이미 text).

본 컬럼이 참조키(uuid·bigint·text)를 text 로 담아도 타입 충돌 없이 비교된다. 참조 테이블은 작은 lookup 소스라 인덱스
미사용 비용은 무시 가능(value_field 의 스코프 내 unique 성질·count 정확성은 불변). text=text 기존 동작은 무변경
(`text::text` 동치).

### 2. 참조 관계는 엔티티 컬럼이 소유한다 (데모 시드 정정)

lookup 편집기는 화면(menu_columns)의 선택이지만, "이 컬럼이 다른 엔티티의 식별자를 가리킨다"는 **참조 관계는 엔티티의
성질**이다. 데모 `sample_doc.category` 엔티티 컬럼에 `refEntity='sample_category'`·`refValueField='id'`·
`refDisplayField='name'` 을 선언한다. 화면 동기화(`composeSyncScreen`)가 이 ref 를 menu_columns 로 전파하고,
`buildRefSpecs` 가 같은 ref 로 읽기 표시 join 을 만든다 — 한 출처(엔티티 컬럼)가 표시·편집·검색·정렬을 모두 구동한다.
데모 `seedGridSetupSamples` 의 menu_columns `grid_editor='lookup'`+ref SQL UPDATE 는 그대로 둔다(sync 가 기존 메뉴
컬럼을 안 덮으므로 비-fresh 재시드에서도 lookup 편집기를 보장).

## 계약 영향 (§8.3)

- query-runner 의 `::text` 캐스팅은 **내부 SQL 변경**이다 — 응답 형상(`col__display` 인라인·additive)은 불변. 기존
  text=text 조인 동작도 불변. 이전엔 에러나던 식별자(uuid/bigint) 참조 표시가 동작하게 되는 **순수 개선**이라 호환 불가
  변경 없음 → L2 통보 불요.
- 데모 시드 변경은 데모 전용(계약 표면 아님). 저장 동작 불변(읽기 표시만).

## 死메타0

- `query-runner-ref.int-spec`: 본 컬럼(varchar)이 참조키(uuid id)를 가리킬 때 표시명 인라인·미매칭 null·표시명 검색.
- `dynamic-entity.int-spec`: 엔티티 컬럼 ref(refValueField='id' uuid)로 `/data` 조회 시 분류가 표시명('알파')으로 읽힘
  (sample_doc.category 시나리오의 전체 스택 못박기·미매칭 null 폴백).

## 기각안

- **lookup 팝업이 선택 시 표시 라벨을 별도 칸에 적재**(I-60 후보 ②): 기존(pre-existing) 행의 읽기 표시는 못 고친다
  (선택한 신규 값만 라벨 보유) — 읽기 경로 근본 해결 아님.
- **데모를 업무키(text) 참조로 변경**: lookup 이 저장하는 건 식별자(id)라 팝업 동작과 어긋난다. 식별자 참조가 lookup 의
  일반 형태라 엔진이 식별자 타입을 흡수하는 게 맞다.
