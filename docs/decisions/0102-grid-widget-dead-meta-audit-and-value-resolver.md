# 0102 — 그리드 위젯 死메타 감사 + 값→라벨 변환 resolver 단일화

> 상태: 채택(설계) · 날짜: 2026-06-20 · 관련 스펙: [2026-06-20-grid-setup-advanced](../specs/2026-06-20-grid-setup-advanced.md) §2·§3·§5
> 선행: 0040(死메타 ignore_on_save·search_init_val)·0049(web 표시 참조·array)·0047(optionSource)

## 맥락

빌더 드롭다운·메타엔 있는데 그리드 편집·검색 런타임 적용이 0이거나 반쪽인 필드타입을 전수 감사했다(스펙 §2 표).
또한 값→라벨 변환이 세 곳(`codeComboDisplay`·`optionLabel`=defs.tsx 로컬, `refDisplay`=display-ref.ts)에 흩어져,
`readonly` 표시는 `formattedText` 라 options 를 아예 안 본다 — 같은 코드값이 편집 셀에선 라벨, readonly 셀에선
raw 코드로 갈리는 死메타다(사용자 강조).

## 결정

### 1. 死메타는 분기가 아니라 시드 코드값·구현체 추가로 메운다 (§3.2·§3.10)

런타임 def 는 이미 존재하나 빌더에서 선택 불가한 필드타입을 **공통코드 시드 행 추가**로 소생한다:
- `GRID_COLUMN_EDITOR` += `file`·`array`·`badge`·`tag`·`link`·`image`(표시 전용도 빌더가 표시 렌더를 고를 수 있게).
- `SEARCH_FIELD_EDITOR` += `datetime`(+`textarea` 선택). `SEARCH_OPER` += `notBetween`.
- `button` 은 cell-action 전용이라 컬럼 에디터 드롭다운 제외 유지(혼동 방지).

코드 분기 0 — def 는 그대로, 코드값(데이터)만 추가하면 빌더 선택→런타임 동작이 살아난다.

### 2. 값→라벨 변환을 단일 resolver 로 (★)

순수 모듈 `packages/web/src/lib/grid/value-resolver.ts` 신설(React·부수효과 0):
- `optionLabelOf(value, options?)`·`resolveCellText(value, ctx)` — `__display`(refDisplay) → options 라벨 →
  formattedText 우선순위를 한 곳에 합성.
- 소비처(전 상황 동일 함수): 편집 select/code-combo 표시·읽기 셀·**readonly 셀(options 인지)**·readonly 폼/상세·
  검색 필터 칩. defs.tsx 의 `codeComboDisplay`/`optionLabel` 은 이 resolver 호출로 환원(중복 제거 §3.5).
- `readonly` def 의 display 를 `resolveCellText` 로 교체 — 편집은 계속 잠금, 변환만 적용. commonCode/code-combo
  컬럼을 readonly 로 둬도 라벨로 보인다("편집 막되 변환은 그대로").

### 3. 死메타0 게이트

감사표의 ⚠️·死 칸이 전부 ✅로 닫혀야 합격 — 빌더 선택→런타임 적용 실증 + "전 상황 동일 라벨" 단위 테스트.

## 계약 영향 (§8.3 — 전부 additive)

- 시드 코드값: 행 추가만(기존 코드값·시드 형상 불변) → 비파괴.
- 필드타입 레지스트리: readonly display 가 raw→라벨로 개선(키·시그니처 불변).
- value-resolver 는 web 내부 신규 모듈.
- **L2 통보**: additive — 미발송 묶음(0052~0101) 합류. 호환 불가 변경 없음.

## 기각안

- **분기로 readonly 변환**: §3.2 위반(룩업/다형성으로 모은다). resolver 단일화 채택.
- **표시 전용 타입 빌더 노출 안 함**: 死메타 유지가 되어 기각 — 시드 코드값로 노출.
