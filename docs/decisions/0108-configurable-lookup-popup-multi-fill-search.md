# 0108 — 구성 가능한 lookup 팝업 + 선택 시 행 다중 필드 자동 채움 + 검색 lookup

> 2026-06-21 · 설계(코드 0) · 스펙 [2026-06-21-lookup-advanced](../specs/2026-06-21-lookup-advanced.md)
> 선행: 0104(공통 LookupModal·예약 ref 메타 소비)·0106(참조 표시 조인 키 캐스팅)·0107(빌더 lookup 소스 UI)·0043(참조 메타 join)

## 맥락

ADR 0104 의 공통 `LookupModal` 은 ① refEntity 의 표시/값 **2칸을 자동 생성**해 그리고 ② 행 선택 시 **valueField 한 값만** 셀에 역류시킨다. ③ 검색칸에서는 lookup 을 못 쓴다(`SEARCH_FIELD_EDITOR` 미시드 — 0104 가 死메타 회피로 보류). 사용자 요구는 (가) "팝업을 화면처럼 구성"(컬럼·검색을 셋업) (나) "행을 고르면 동명 컬럼이 자동으로 다 입혀짐" (다) "검색에서도 같은 팝업으로 고르기" 셋이다.

## 결정

세 방향 전부 **additive** 로 구현한다(매핑/메타/시드 미지정 시 기존 단일값·2칸 동작 보존).

### 1. 구성 가능한 팝업 = 대상 엔티티 자체 화면 메타 재사용 (keystone1 (A))

LookupModal 이 자동 2칸 대신 **대상 엔티티의 자체 화면 메타(컬럼·검색)** 를 로드해 그 화면대로 그린다. 즉 "팝업 만드는 화면"은 별도 빌더가 아니라 **그 엔티티 화면의 일반 컬럼셋업·검색셋업** 그 자체다(메타 단일 출처·신규 빌더 0).

- 실측: 화면 메타 엔드포인트 `GET /menus/screen?path=`·클라 `fetchScreenMeta`·매퍼 `toGridColumns`/`toSearchFilters` 모두 존재(재사용).
- 갭: lookup 은 `refEntity`/`refUrl`(=resourceUrl `/data/:entity`)만 주는데 화면은 **path** 로만 조회된다. menu ORM 에 `resource_url` 이 있으므로 **resource_url 로 화면을 찾는 경로 1개**(`findByResourceUrl`·`GET /menus/screen?resource=`)를 추가해 메운다.
- 화면 메타가 없거나 다대일이면 현 2칸 fallback(비파괴).

**기각 (B) 팝업 전용 메타**: 메타 출처가 둘로 갈라지고(§3.5 위반) 사용자가 팝업용 컬럼셋업을 따로 해야 한다. (A)는 화면 한 번 구성 = 목록이자 팝업.

### 2. 선택 시 다중 필드 자동 채움 (keystone2)

행 선택 → 현재 그리드 행의 **동명 컬럼**에 선택 행 값을 한 번에 주입(기본) + 이름이 다를 때를 위한 **명시 매핑 `ref_field_map`**(JSON `{현재컬럼:팝업필드}`).

- 순수 모듈 `resolveLookupFill(selectedRow, gridColumnKeys, refFieldMap?)` 이 매핑을 푼다(명시 우선 → 동명 → 없는 컬럼/필드 안전 무시).
- undo 1동작: draft-grid 의 `commitEdit` 이 진입 전 전체 스냅샷 1개만 올리므로, 편집 중 `setCell` 다중 호출이 **자동으로 undo 1동작에 묶인다**(타이핑과 동일 메커니즘·실측 고정). 머지된 셀은 다음 저장 때 재검증된다.
- `EditRenderProps` 가 현재 행에 다중 값을 쓰는 콜백을 못 가져 additive 확장(현재 행 머지 + 컬럼 key 목록 + refFieldMap). `LookupModal.onPick` 은 선택 행 전체를 함께 넘기도록 3번째 인자 additive 확장(2인자 호출 호환).

**`ref_field_map` = 신규 컬럼**(varchar·JSON·`menu_columns`/`menu_detail_columns`). 예약 `ref_related`/`ref_params` 재사용 기각 — 도메인/매퍼/web 미노출의 DB 레벨 死 예약이라 의미 불명(§3.15 의도 분명한 이름). 신규 DB 컬럼은 멱등 시드 소유·마이그레이션 없음(§3.19).

### 3. 검색 lookup 위젯 (keystone3)

검색칸에서도 같은 `LookupModal` 로 값을 고른다(편집 lookup 과 컴포넌트 공유). `SearchFilter.lookup`/`SearchRenderProps.lookup` additive 추가·`toSearchFilters` 가 `lookupSourceOf` 로 채움·`lookup` 검색 def 1개 등록·`SEARCH_FIELD_EDITOR` 시드 코드값 추가(빌더 드롭다운 死메타 방지). 검색 위젯 렌더는 단일 디스패치(`fieldType(widget).search.render`)라 분기 0(§3.2).

## 공개 API 영향 (§8.3)

전부 **additive** — 호환 불가 변경 없음. 표면별 변경·호환은 스펙 §4 표. 핵심: `MenuColumn.refFieldMap?`·`GET /menus/screen?resource=`·`LookupModal` 화면 메타 재사용+`onPick` 3인자·`lookup` 검색 def·`EditRenderProps.mergeRow`·`SearchRenderProps.lookup`·`SEARCH_FIELD_EDITOR` +lookup.

- **왜**: lookup 을 "구성 가능한 팝업 + 다중 채움 + 검색"으로 끌어올림(ADR 0104 의 자동 2칸·단일값·검색 보류 해소).
- **영향**: 소비 변경 0(전부 옵셔널·미지정 시 기존 동작). `ref_field_map` 미설정 화면은 종전대로 단일값. 검색 lookup 은 `searchEditor='lookup'`+ref* 설정 시만.
- **L2 이전 방법**: 코드 변경 불요. DB 컬럼 추가는 dev `synchronize`/재시드가 흡수(§3.19). 미발송 진행 묶음(0052~0107)에 합류해 함께 통보(발송은 사용자 지시 후).

## 死메타0 (협상 불가)

설계 칸만 만들고 런타임 적용 0인 메타는 결함이다. 합격 기준:
- 대상 화면 메타가 있으면 팝업이 그 메타대로 그려진다(2칸 아님)·없으면 fallback.
- `ref_field_map`/동명 매핑이 현재 행 여러 셀에 실제로 주입된다(순수 단위 + 데모 시각).
- `lookup` 검색 def 가 검색폼에 실제로 그려지고 픽이 필터 값을 세팅한다.

## 기각

- 팝업 전용 메타(B)·refEntity 드롭다운(0107 후속)·다중 행 픽(YAGNI)·충돌 확인 UI(무조건 덮되 없는 컬럼 무시)·resource 다대일 선택 UI(첫 매칭/fallback).
