# 0103 — 편집 가능 범위(range) 필드타입 + 초기값 실적용

> 상태: 채택(설계) · 날짜: 2026-06-20 · 관련 스펙: [2026-06-20-grid-setup-advanced](../specs/2026-06-20-grid-setup-advanced.md) §4·§5
> 선행: 0040(search_init_val)·0057(file envelope 선례)·0049(array envelope 선례)

## 맥락

`range`/`dateRange` 필드타입은 **검색 전용**(edit 없음) — 시작~끝 날짜 *범위로 거르는* 검색만 있고, 한 컬럼에
**범위(두 값)를 저장·편집**하는 수단이 없다(스펙 §2). 초기값(def_val·search_init_val)은 실측상 대체로 살아
있으나(draft-grid `defaultRowValues` 가 def_val 실적용·search_init_val=I-41 해결) 코드콤보 초기값 라벨 매칭과
死메타 회귀 방지 테스트가 빠져 있다.

## 결정

### 1. 편집 범위 = 단일 컬럼 JSON envelope (두 컬럼 바인딩 기각)

그리드 셀=단일 컬럼 모델을 지키려, 범위 두 값을 한 컬럼에 **JSON envelope `{"from":...,"to":...}` 문자열**로
저장한다(file/array envelope 선례·CellValue=string 유지). PG 저장=`text`.
- 신규 colType 코드값(ENTITY_FIELD_TYPE): `dateRange`·`dateTimeRange`·`numberRange`.
- 신규 gridEditor 코드값 + 편집 필드타입 def: date 2피커 / datetime 2입력 / number 2입력(`SearchRangePair` 룩 재사용).
  표시=`from ~ to`(열린 범위 `~ to`/`from ~`)·`paste`/`commitValue`=envelope 직렬화·`validate`=`range-validation.ts`
  `rangeIssue` 규칙 공유(from>to 안내)·`emptyValue:''`(=null 저장).
- 검색 전용 키 `range`/`dateRange` 는 불변(search-only) — 편집 저장형은 별도 key(`dateRange`/`dateTimeRange`/
  `numberRange` colType+동명 gridEditor def)로 분리해 레지스트리 key 충돌 0. 최종 키는 구현 s2 첫 단계에서 고정.

### 2. 검색 between/notBetween 도달

연산자 레지스트리(16종)에 between·notBetween 이미 존재 — `SEARCH_OPER` 코드값 `notBetween` 추가 +
range/dateRange 위젯 urlKeys/기본 연산자가 둘 다 도달하게 보강(신규 비교 로직 0).

### 3. 초기값 死메타0

- def_val: 서버 데이터 그리드(newRow 미제공)는 `defaultRowValues` 가 def_val 실적용 — 회귀 방지 단위 테스트로 고정.
- 코드콤보/select def_val 을 코드값으로 세팅 → 표시는 0102 resolver 로 라벨 매칭(단위 테스트).
- search_init_val: I-41 단일 출처 유지(추가 변경 없음·테스트 보강).

## 계약 영향 (§8.3 — 전부 additive)

- colType·gridEditor·SEARCH_OPER 시드 코드값 추가 → 비파괴.
- 필드타입 레지스트리: 범위 편집 def 키 추가 → 비파괴.
- envelope 저장형은 신규 colType 한정 — 기존 컬럼 불변.
- **L2 통보**: additive — 미발송 묶음 합류.

## 기각안

- **두 컬럼(start_date·end_date) 바인딩 위젯**: 셀=단일 컬럼 모델 파괴·위젯이 형제 컬럼을 알아야 함(복잡도↑). 기각.
- **저장형 범위 컬럼의 범위 검색**: YAGNI(범위로 거르는 건 단일 비교값 컬럼의 기존 between 경로). 보류.
- **문자열 구분자 `"from~to"`**: 파싱 취약·열린 범위 표현 모호. JSON envelope 채택(선례 정합).
