# 0104 — 공통 lookup 팝업 + 예약 메타(refUrl/refEntity) 소비

> 상태: 채택(설계) · 날짜: 2026-06-20 · 관련 스펙: [2026-06-20-grid-setup-advanced](../specs/2026-06-20-grid-setup-advanced.md) §6
> 선행: 0090(ActionModal)·0043(엔티티 참조 조인 — ref_entity/ref_value_field/ref_display_field)·0049(`__display` 표시 참조)
> 소생: STATUS I-43(예약 메타 refUrl·소비처 0)

## 맥락

컬럼 검색/편집에서 그 칼럼에 대해 팝업을 띄워 값을 고르는 기능이 없다. `menu_columns` ORM 엔 `ref_url`(원격
룩업 URL — "정의만·소비처 없음" = I-43 死메타)·`ref_entity`/`ref_value_field`/`ref_display_field`(ADR 0043 이
표시명 해석에 소비)가 있으나 web `MenuColumn` 타입엔 `refType`/`refName` 만 노출돼 lookup 에 쓸 수 없다.

## 결정

### 1. 공통 lookup 컴포넌트 1개 (커스텀 화면 0)

`packages/web/src/components/data-grid/lookup-modal.tsx` — `ActionModal`(0090·`size='wide'`) + `GridChrome`
(검색폼·표·페이저·3상태) 합성. 팝업 자체가 "검색+그리드"의 메타 주도 미니 화면 = **그리드 화면을 모달로 띄운 것**.
props: `resourceUrl`·`columns`·`searchFilters`·`valueField`·`displayField`·`onPick(value, displayText)`. 행 클릭/
[선택]→`onPick`→닫힘. 셀 앵커 아닌 중앙 모달(0101 정합·§7.5 ④ 앵커는 콤보 대상). 새 커스텀 화면 만들지 않고
한 컴포넌트가 메타로 구성된다.

### 2. 예약 메타 소비 — I-43 refUrl 소생

web `MenuColumn`(api.ts) + 백엔드 메뉴 메타 직렬화에 `refUrl`·`refEntity`·`refValueField`·`refDisplayField`
노출(옵셔널·additive). lookup 컬럼 선언:
- `refUrl`(팝업 그리드 resource URL) — 비면 `refEntity`→`/data/:entity` 파생.
- `refEntity`/`refValueField`/`refDisplayField` — ADR 0043 이 이미 채우는 참조 메타 **재사용**(같은 컬럼이
  `__display` 표시도, lookup 소스도 된다). 팝업 그리드 컬럼/검색은 refEntity 의 화면 메타 재사용 우선, 없으면
  display/value 2컬럼 최소 그리드. 소스 우선순위는 구현 s3 에서 고정.

### 3. lookup 필드타입·검색 위젯

신규 필드타입 `lookup`(편집·`picker:true`·진입 시 팝업 오픈) + 검색 위젯 `lookup`(검색칸 옆 [찾기]→팝업).
선택 시 셀=refValueField 값, 표시=refDisplayField(0102 resolver/`__display` 인라인). 미설정 메타(ref* 누락)는
안내(死박스 금지·§7.6). GRID_COLUMN_EDITOR·SEARCH_FIELD_EDITOR 시드에 `lookup` 코드값 추가.

## 계약 영향 (§8.3 — 전부 additive)

- web `MenuColumn` += refUrl/refEntity/refValueField/refDisplayField(옵셔널) → 비파괴.
- 백엔드 메뉴 메타 HTTP 응답에 ref* 필드 추가 → 비파괴(필드 추가·기존 소비 영향 0).
- 신규 web 컴포넌트 `LookupModal`·필드타입 `lookup` → 공개 표면 추가.
- 시드 코드값 `lookup` 추가 → 비파괴.
- **L2 통보**: additive — 미발송 묶음 합류. 호환 불가 변경 없음.

## 기각안

- **lookup 칼럼마다 커스텀 화면**: §8.1/§8.2 위반(범용 확장 지점으로). 공통 컴포넌트 + 메타 채택.
- **셀 앵커 Popover lookup**: 0101 이 셀 앵커→중앙 모달로 정리한 방향 회귀. 중앙 모달 채택.
- **refUrl 무시·refEntity만**: 원격(타 화면) 룩업을 못 막음. 둘 다 지원(refUrl 우선·refEntity 파생 폴백).
