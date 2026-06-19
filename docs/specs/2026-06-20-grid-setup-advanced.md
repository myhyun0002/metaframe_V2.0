# 2026-06-20 · 그리드 셋업 고도화 (A~G)

> 상태: 설계 확정(코드 0) · 관련 ADR: [0102](../decisions/0102-grid-widget-dead-meta-audit-and-value-resolver.md)·[0103](../decisions/0103-editable-range-field-type-and-initial-values.md)·[0104](../decisions/0104-common-lookup-modal-and-reserved-ref-meta.md)·[0105](../decisions/0105-master-detail-split-ratio-and-setup-layout-containment.md)
> 선행: 0090(ActionModal)·0043(엔티티 참조 조인 — ref_entity/ref_value_field/ref_display_field)·0049(web 표시 참조·array)·0047(optionSource)·0040(死메타 ignore_on_save·search_init_val)·0099/0100(트리 그리드·GridChrome)·0101(file 편집 모달)

## 1. 목적

그리드 편집·검색 위젯을 **死메타 0**(설정 칸은 있는데 런타임 적용 0/반쪽인 것 0)으로 닫고, 값→라벨 변환을
**어떤 상황에서든 한 함수로** 통일한다. 더해 날짜 범위 편집·초기값·공통 lookup 팝업·master-detail 분리 비율·
셋업 펼침 레이아웃 버그까지를 한 묶음으로 설계한다. 새 케이스는 분기가 아니라 **레지스트리 구현체/시드 데이터
추가**로 늘린다(§3.2·§3.10). 전부 도메인 중립(§8.1)·가능한 전부 additive(§8.3).

## 2. 死메타 감사표 (실측 기준 — 2026-06-20)

필드타입 레지스트리(`packages/web/src/lib/grid/field-types/defs.tsx`) 23종 전수 + 빌더 드롭다운 시드
(`packages/backend/src/platform/platform-seed.ts` GRID_COLUMN_EDITOR·SEARCH_FIELD_EDITOR) 대조.

범례: ✅ 동작 · ⚠️ 빌더에서 선택 불가(런타임은 colType 파생/명시키로만 도달) · — 해당 없음(그 표면 미보유)

| 필드타입 | 편집(edit) | 검색(search) | 표시(display) | 빌더 gridEditor | 빌더 searchEditor | 비고 |
|---|---|---|---|---|---|---|
| text | ✅ | ✅ like | ✅ | ✅ | ✅ | |
| readonly | — 잠금 | — | ✅ | ✅ | — | **死메타: display=formattedText 라 options(코드콤보) 무시 → raw 코드 표시** (D) |
| hidden | — | — | (안 그림) | ✅ | — | |
| key | ✅(신규행) | — | ✅ | ✅ | — | |
| textarea | ✅ | ✅ like | ✅ | ✅ | ⚠️ 미시드(text가 가림) | |
| number | ✅ | ✅ eq | ✅ | ✅ | ✅ | |
| date | ✅ 피커 | ✅ eq | ✅ | ✅ | ✅ | |
| datetime | ✅ 텍스트 | ✅ eq | ✅ | ✅ | ⚠️ **미시드**(date가 가림) | 검색 코드값 누락 (A) |
| boolean | ✅ 토글 | ✅ eq | ✅ | ✅ | ✅ | |
| radio | ✅ 단일선택 | — | ✅ | ✅ | — | 0097 |
| select | ✅ 피커 | ✅ eq | ✅ | ✅ | ✅ | |
| code-combo | ✅ 피커 | ✅ eq | ✅ 라벨 | ✅ | ✅ | |
| icon-combo | ✅ 피커 | — | ✅ 미리보기 | ✅ | — | |
| multiSelect | — | ✅ in | ✅(text 폴백) | — | ✅ | 검색 전용 |
| range | — | ✅ between | ✅(text 폴백) | — | ✅ | **검색 전용 — 편집 없음** (B) |
| dateRange | — | ✅ between | ✅(text 폴백) | — | ✅ | **검색 전용 — 편집 없음** (B) |
| badge | — | — | ✅ 배지 | ⚠️ **미시드** | — | 표시 전용·빌더 경로 0 (A) |
| tag | — | — | ✅ 배지 | ⚠️ **미시드** | — | 표시 전용·빌더 경로 0 (A) |
| array | ✅(JSON 텍스트) | — | ✅ 칩 | ⚠️ **미시드** | — | colType='array' 파생만·빌더 경로 0 (A) |
| button | — 잠금 | — | ✅ 버튼 | (제외) | — | cell-action 전용·컬럼 에디터 아님(유지) |
| link | — | — | ✅ 링크 | ⚠️ **미시드** | — | 표시 전용·빌더 경로 0 (A) |
| image | — | — | ✅ 썸네일 | ⚠️ **미시드** | — | 표시 전용·빌더 경로 0 (A) |
| file | ✅ 모달(0101) | — | ✅ 썸네일/링크 | ⚠️ **미시드** | — | colType='file' 파생만·빌더 경로 0 (A) |

### 결론(메우기 — 분기 0, 시드/데이터/구현체 추가만)

1. **A — 빌더 드롭다운 누락 메우기**(시드 코드값 추가): GRID_COLUMN_EDITOR `+file·+array·+badge·+tag·+link·+image`,
   SEARCH_FIELD_EDITOR `+datetime`(+textarea 선택). 런타임 def 는 이미 존재 — 시드 코드값만 추가하면 빌더에서
   선택 가능해지고 런타임 동작은 그대로 살아난다(死메타 소생). `button` 은 cell-action 전용이라 컬럼 에디터
   드롭다운에서 제외 유지(혼동 방지).
2. **D — readonly·전 상황 변환 단일화**: 값→라벨 변환을 한 resolver 로 빼고 readonly 포함 모든 표시 경로가 경유.
3. **B — 편집 가능 범위 필드타입 신설**(아래 §4).
4. **검색 연산자**: SEARCH_OPER `+notBetween`(range/dateRange 위젯이 between/notBetween 둘 다 도달하게 urlKeys·기본 연산자 보강).

## 3. D — 값→라벨 변환 resolver 단일화 (★최우선 강조)

**문제**: 현재 변환이 세 곳에 흩어져 있다 — `codeComboDisplay`/`optionLabel`(defs.tsx 로컬 함수)·`refDisplay`
(display-ref.ts·`__display` 인라인). `readonly` 는 `formattedText` 라 options 를 아예 안 본다. 같은 코드값이
편집 셀에선 라벨, readonly 셀에선 raw 코드로 갈리는 死메타.

**설계**: 순수 모듈 `packages/web/src/lib/grid/value-resolver.ts` 신설(부수효과·React 없음).
- `optionLabelOf(value, options?): string` — options 에 매칭되면 라벨, 없으면 원값 문자열(미등록 코드 title 안내는 호출측).
- `resolveCellText(value, ctx)` — `__display`(refDisplay) → options 라벨 → 포맷(formattedText) 우선순위를 한 곳에 합성.
- 소비처(전 상황 동일 함수 경유): ① 편집 select/code-combo 표시 ② 읽기 셀 ③ **readonly 셀(options 인지)** ④
  readonly 폼/상세 표시 ⑤ 검색 필터 칩(적용된 검색값 표시). defs.tsx 의 `codeComboDisplay`/`optionLabel` 은
  이 resolver 호출로 환원(중복 정의 제거 §3.5).
- `readonly` 필드 def: display 가 `resolveCellText` 를 쓰도록 교체(편집은 계속 잠금·변환만 적용). commonCode/
  code-combo 컬럼을 readonly 로 둬도 라벨로 보인다 = "편집 막되 변환은 그대로".

**계약**: resolver 는 web 내부 신규 모듈(L2 직접 의존 아님) — 동작은 "raw→라벨"로 통일되는 비파괴 개선.

## 4. B — 편집 가능 날짜/숫자 범위 (두 값 저장)

**검색**(이미 존재): `range`/`dateRange` 검색 위젯 + `between` 연산자가 단일 비교값 컬럼을 범위로 거른다.
보강: `notBetween` 도달(SEARCH_OPER 코드값 + urlKeys/연산자 매핑). 신규 컬럼 0(연산자 레지스트리 16종에 이미 존재).

**편집**(신규): 한 컬럼에 **두 값(from·to)을 저장**하는 편집 필드타입 신설. 그리드 셀=단일 컬럼 모델을 지키려
값은 **JSON envelope `{"from":...,"to":...}` 문자열**(file/array envelope 선례·CellValue=string 유지).
- 신규 colType 코드값(ENTITY_FIELD_TYPE): `dateRange`·`dateTimeRange`(필요 시 `numberRange`). PG 저장=`text`.
- 신규 gridEditor 코드값 + 필드타입 def: `dateRange`(date 2피커)·`dateTimeRange`(datetime 2입력). 표시=`from ~ to`
  (빈쪽은 열린 범위 `~ to`/`from ~`)·편집=`SearchRangePair` 룩 재사용한 2칸 위젯·`paste`/`commitValue`(envelope 직렬화)·
  `validate`=`range-validation.ts` `rangeIssue` 규칙 공유(from>to 안내). 빈 값=`emptyValue:''`(=null 저장).
- **명명 충돌 회피**: 기존 검색 전용 키 `range`/`dateRange` 는 그대로 두고, 편집 저장형은 `dateRange`/`dateTimeRange`
  **colType + 동명 gridEditor def**로 둔다(검색 def 와 편집 def 는 같은 레지스트리에서 key 충돌하지 않게 — 검색
  전용 `range`/`dateRange` 는 search-only, 편집 저장형은 별도 key 로 분리한다. 구현 슬라이스에서 최종 키 고정).

> 결정(자율): 편집 저장형 범위는 **단일 컬럼 JSON envelope**(두 컬럼 바인딩 위젯 기각 — 셀=단일 컬럼 모델 파괴·복잡도↑).
> `numberRange` 편집은 동일 위젯 패턴이라 같은 슬라이스에서 함께(추가 비용 0). 저장형 범위 컬럼의 **검색은 범위 밖**
> (YAGNI — 범위로 거르는 건 단일 비교값 컬럼의 기존 경로).

## 5. C — 초기값 (def_val · search_init_val)

**실측 결과**: 둘 다 대체로 살아있다.
- `def_val`: `draft-grid.tsx defaultRowValues`(신규 행)가 `def.defVal` 을 실제 적용(boolean='true' 해석).
  서버 데이터 그리드는 `writeContract.newRow` 미제공 → `defaultRowValues(columns)` 경유라 **def_val 실적용**.
  (빌더 셋업 그리드는 명시 newRow 제공이라 defVal 우회 — 의도된 손수 폼.)
- `search_init_val`: I-41 해결(search-init.ts 단일 출처·URL 권위>initValue).

**닫을 엣지**:
- 코드콤보/select 컬럼의 `def_val` 을 **코드값으로** 세팅 → 신규 행이 그 코드값을 갖고, 표시는 D resolver 로 라벨 매칭(D 연계).
- 死메타 회귀 방지 단위 테스트(def_val 적용·코드콤보 초기값 라벨)로 liveness 고정.

## 6. E — 공통 lookup 팝업 (신규)

**개념**: 컬럼 검색(또는 편집)에서 그 칼럼에 대해 팝업을 띄워 값을 고른다. 팝업 자체가 "검색+그리드"의 메타 주도
미니 화면 = **그리드 화면을 모달로 띄운 것**. 행 선택 → 값이 원래 칼럼으로 역류. **공통 컴포넌트 1개**가 메타로
구성된다(새 커스텀 화면 0).

**컴포넌트**: `packages/web/src/components/data-grid/lookup-modal.tsx` — `ActionModal`(0090·`size='wide'`) +
`GridChrome`(검색폼·표·페이저·3상태) 합성. props: `resourceUrl`(팝업 그리드 데이터)·`columns`·`searchFilters`·
`valueField`·`displayField`·`onPick(value, displayText)`. 행 클릭/[선택] → `onPick` → 닫힘. 셀 앵커가 아니라 중앙
모달(0101 정합·§7.5 ④ 앵커는 콤보 대상).

**메타 형상(예약 메타 소비 — I-43 refUrl 소생)**: web `MenuColumn` 에 노출(api.ts·백엔드 직렬화 추가):
- `refUrl`(팝업 그리드 resource URL — 비면 `refEntity`→`/data/:entity` 파생)·`refEntity`·`refValueField`·`refDisplayField`
  (ADR 0043 이 이미 채우는 참조 메타 재사용 — 같은 컬럼이 `__display` 표시도, lookup 소스도 됨).
- 신규 필드타입 `lookup`(편집·`picker:true`·진입 시 팝업 오픈) + 검색 위젯 `lookup`(검색칸 옆 [찾기]→팝업).
  선택 시 셀=refValueField 값, 표시=refDisplayField(D resolver/`__display` 인라인). 미설정 메타는 안내(死박스 금지).

> 결정(자율): 팝업 그리드 컬럼/검색 메타는 **대상 엔티티의 화면 메타 재사용**(refEntity 의 menu_columns) 우선,
> 없으면 displayField/valueField 2컬럼 최소 그리드. refUrl 직접 지정도 허용(원격 화면). 구현 슬라이스에서 소스 우선순위 고정.

## 7. F — master-detail 분리 비율

**실측**: `master-detail.tsx` 의 master pane·detail pane 둘 다 `flex-1`(=5:5 고정). 비율 재정의 수단 0.

**설계**(additive): `menus.split_ratio`(ORM nullable·기본 null=50) 신규 컬럼 → web `MenuDetailMeta`/`MenuMeta` 에 노출.
`MasterDetail` 이 master `flex-grow=ratio`, detail-group `flex-grow=100-ratio`(또는 flex-basis %)로 적용. 상하·좌우
공통(`LAYOUT_FLEX` 축과 무관·flex-grow 비율). 미지정=50(현행 5:5 보존=비파괴). 자식이 여럿이면 비율은 master vs
detail-그룹(자식들 간 분배는 기존 동률 유지·YAGNI).

## 8. G — 셋업 펼침 레이아웃 버그

**증상**: 상/하로 분리된 화면에서 칼럼 셋업을 펼치면 공간을 넘어 그리드까지 먹고 아래로 밀려 안 보임.
**원인 가설**(web-gate-blindspot — 빌드가 못 잡음): 펼친 셋업 패널 컨테이너에 `min-h-0`/`overflow` 컨테인이 없어
flex 자식이 콘텐츠 높이만큼 늘며 형제(그리드)를 밀어냄.
**설계**: 펼친 셋업 패널이 **자기 pane 안에서만 세로 스크롤**(부모 flex 트랙에 `min-h-0`, 패널에 `overflow-auto`)
하도록 컨테인. 동작 변경 0(순수 CSS 컨테인). **데모 시각으로 최종 확인**(소비 앱 없어 빌드 검증 불가·§5.2).

## 9. 모듈/계층 (헥사고날 — ARCHITECTURE §10)

- **web(순수)**: `lib/grid/value-resolver.ts`(D)·range 편집 def(B)·`lookup-modal.tsx`+`lookup` def(E)·columns.tsx 매핑(refUrl 등).
- **web(컴포넌트)**: master-detail splitRatio(F)·셋업 컨테인(G).
- **backend(platform)**: 시드 코드값 추가(A·B colType·연산자)·menu_columns 직렬화에 refUrl/refEntity/refValueField/refDisplayField
  추가(E)·`menus.split_ratio` ORM+매퍼+직렬화(F). 메뉴 메타 레지스트리 경계 안(새 모듈 0).
- 새 케이스는 전부 **레지스트리 def·시드 행 추가**(분기 0).

## 10. 메타/계약 영향 (§8.3 — 전부 additive)

| 표면 | 변경 | 파괴? |
|---|---|---|
| 시드 코드값(GRID_COLUMN_EDITOR·SEARCH_FIELD_EDITOR·SEARCH_OPER·ENTITY_FIELD_TYPE) | 행 추가 | 비파괴(기존 코드값 불변) |
| 필드타입 레지스트리 | `lookup`·범위 편집 def 추가·readonly display 변환 | 비파괴(키 추가·readonly 는 raw→라벨 개선) |
| web `MenuColumn` 타입 | `refUrl`·`refEntity`·`refValueField`·`refDisplayField` 노출(옵셔널) | 비파괴(순수 추가) |
| web `MenuMeta`/master-detail props | `splitRatio` 추가(옵셔널·기본 50) | 비파괴 |
| `menus` 스키마 | `split_ratio` 컬럼(nullable) | 비파괴(멱등 시드·§3.19) |
| 신규 web 컴포넌트 `LookupModal` | 공개 표면 추가 | 비파괴 |
| 백엔드 메뉴 메타 HTTP 응답 | 컬럼에 ref* 필드·메뉴에 split_ratio 추가 | 비파괴(필드 추가) |

**L2 통보**: 전부 additive — 미발송 묶음(0052~0101)에 합류(발송은 사용자 지시 후). 호환 불가 변경 없음.

## 11. 성공 기준 (死메타0 = 합격)

- §2 감사표의 ⚠️·死메타 칸이 전부 ✅로 닫힘(빌더에서 선택 → 런타임 적용 실증).
- D: 코드값 컬럼이 편집·읽기·readonly·상세·검색칩 **전 상황에서 동일 라벨**(한 함수 경유 단위 테스트).
- B: 범위 편집 셀이 두 값 저장·표시·검증·저장 라운드트립(단위 + 데모 시각).
- C: def_val·search_init_val 적용 단위 테스트(코드콤보 초기값 라벨 포함).
- E: lookup 팝업이 메타로 떠서 행선택→값 역류(데모 시각·refUrl 소생).
- F: splitRatio 메타가 master/detail 공간 비율 실변경(데모 시각).
- G: 셋업 펼침이 그리드를 안 밀고 자기 pane 스크롤(데모 시각·web-gate-blindspot).
- 완료 게이트(build·test·test:it·depcruise·dist·demo:check) 전부 green.

## 12. 리스크

- **web-gate-blindspot**(G·E·B 렌더): 빌드·.mjs·next build 가 런타임 렌더를 못 잡음 → 핵심 로직은 순수 함수로
  빼 단위 못박고(.mjs), 화면 실동작은 데모 시각(§5.2·사용자)으로만 진짜 검증.
- 시드 코드값 추가는 **메뉴 행 create-only(I-46)** 영향 없음(공통코드 details 는 수렴 upsert) — 단 화면 시각 검증은
  fresh seed 권장(데모 DB 리셋).
- 범위 편집 키 명명(검색 전용 `range`/`dateRange` 와 충돌) — 구현 슬라이스 첫 단계에서 최종 키 고정.

## 13. 슬라이스 (구현=다음 /next·게이트 판정 가능한 최대 단위·slice-coarse-grained)

설계는 A~G 전부 이 한 묶음으로 종료. 구현은 전 슬라이스를 끝까지 몰아쳐 마무리(s1만 하고 멈춤 금지). 사용자 개입=마지막 데모 시각.

- **s1 (A + D + C)**: 시드 코드값 보강(file/array/badge/tag/link/image·datetime·notBetween) + `value-resolver.ts` 단일화
  (readonly 포함 전 상황) + def_val/search_init_val/코드콤보 초기값 死메타0 단위 테스트. 백엔드 시드 + web 순수.
- **s2 (B)**: 편집 범위 필드타입(date·datetime·number) + colType 시드 + range-validation 재사용 + envelope 직렬화 단위.
- **s3 (E)**: web MenuColumn ref* 노출(백엔드 직렬화 + api 타입) + `LookupModal` + `lookup` 편집/검색 위젯 + refUrl 소생.
- **s4 (F + G)**: `menus.split_ratio` ORM/매퍼/직렬화 + master-detail 비율 적용 + 셋업 펼침 컨테인.
- **s5**: 데모 fresh seed + 시각 검증(사용자) — §11 성공 기준 전수.

## 14. 다음 단계

이 스펙·ADR 0102~0105 확정 → OVERVIEW/STATUS 인덱스 갱신 → 커밋·push. 구현은 `/next` s1 부터.
