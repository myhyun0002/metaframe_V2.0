# 2026-06-09 — 검색 동적 옵션 소스(optionSource) — 백엔드 원격 옵션

> 관련 ADR: [0047](../decisions/0047-search-option-source.md) · 선행: 0032(공통코드)·0041~0046(쿼리 계층)

## 1. 목적

검색 select/multiSelect 필드의 선택지를 **서버에서 원격 로드**할 수 있게 한다. 현재 web 에 `OptionSource`(`load(): Promise<Option[]>`) 계약과 필드타입 `optionSource:true` 선언은 있으나 등록된 소스가 0이라 동작하지 않는다(死메타). 이를 백엔드 API 로 푼다.

옵션 소스는 둘이다:
- **공통코드 그룹** — 한 그룹의 코드값을 옵션으로. **이미 `/common-codes/codes?groups=` 가 서빙**(추가 백엔드 0 — §3.5 중복 금지).
- **엔티티 컬럼 distinct** — 한 동적 엔티티 컬럼의 현재 distinct 값을 옵션으로(예: 실제로 존재하는 status 값으로 필터). **신설**: `GET /data/:entity/options/:column`.

## 2. 범위

### 포함 (백엔드 — 이번 구현)
- 엔티티 컬럼 distinct 옵션: store `distinctValues(entity, column)`(queryAggregate groupBy 재사용·새 엔진 0)·use case `distinctOptions`(컬럼 검증·null/빈값 제외·OptionItem 매핑)·`GET /data/:entity/options/:column` 엔드포인트. it 로 옵션 반환·테넌트 격리·미등록 404·없는 컬럼 안내 증명.

### 제외 (web — 보류, "데모 확인 필요") → **구현 완료(2026-06-10)**
- web `OptionSource` 등록·검색 select 의 fetch·렌더 구현 완료 — 어댑터 2종(`option-sources.ts`)·검색폼 원격 로드 3상태(로딩·빈·에러+재시도)·빌더 선택지 세트 드롭다운에 등록 소스 열거. 새 refType 미도입(기존 refName 룩업으로 충분·메타 계약 0). 데모 시각 스모크는 사용자 확인(§5.2).
- 공통코드 옵션 백엔드(이미 서빙·중복 금지)·엔티티 distinct 를 가리키는 새 refType 메타(web 슬라이스에서 함께)·옵션 캐시·페이징(YAGNI).

## 3. 모듈/도메인 모델
- **dynamic-entity**: `GenericDataUseCase.distinctOptions` + `DynamicEntityStore.distinctValues` + `DataController` 엔드포인트. 기존 모듈 확장(새 모듈 0).
- **shared/query**: `queryAggregate`(0044) 재사용 — groupBy=[column]·aggregates=[] 가 곧 distinct(새 코드 0).

## 4. 포트와 어댑터

### 4.1 OptionItem (백엔드 옵션 형태)
```
OptionItem = { value: string; label: string }   // distinct 는 value=label=그 값
```

### 4.2 store (out-어댑터)
```
DynamicEntityStore.distinctValues(entityName: string, column: string): Promise<unknown[]>
```
구현: `queryAggregate(repo, { groupBy: [column], aggregates: [], orderBy: [{ref: column, dir: 'asc'}] }, tenantScope)` → 행에서 `row[column]` 추출. 컬럼은 queryAggregate 의 `assertSafeIdentifier` 가 가드(인젝션 0), 값은 바인딩. 테넌트 스코프 자체 주입.

### 4.3 use case + 컨트롤러
```
GenericDataUseCase.distinctOptions(entityName, column): Promise<OptionItem[] | null>   // null=미등록 엔티티(404)
GET /data/:entity/options/:column → OptionItem[]
```
use case: 엔티티 resolve(미등록=null), `column` 이 엔티티 컬럼(보이는 비즈니스 컬럼)인지 검증(아니면 §7.6 안내 400), store.distinctValues 호출, null/빈 문자열 제외 후 `{value:String(v), label:String(v)}` 매핑. 컨트롤러는 3세그먼트 경로라 `:entity/:id`(2세그먼트)와 충돌 없음.

### 4.4 web 소비 방침 (보류 — 설계만)
- web `OptionSource` 어댑터를 등록: 공통코드 소스는 `/common-codes/codes?groups=`→CodeMap 을 Option[] 로, 엔티티 distinct 소스는 `/data/:entity/options/:column`→Option[] 로 정규화. `registerOptionSource(key, {load})`.
- 검색 select(`optionSource:true` 필드타입)가 진입 시 `load()` 로 옵션을 받아 렌더(3상태·"(준비 중)" 폴백 유지). 엔티티 distinct 를 가리키는 새 refType(예: `'EntityColumn'`) 도입은 이 web 슬라이스에서 함께(메타 계약 변경이라 별도 합의).
- **데모 시각 확인 필요** — 이 repo 엔 소비 앱이 없어 자동 완주 불가(§5.2).

## 5. 성공 기준 (테스트)
- it: 엔티티 컬럼 distinct 옵션 반환(중복 제거·정렬)·null/빈값 제외·테넌트 격리(다른 테넌트 값 불포함)·미등록 엔티티 null(404)·없는 컬럼 400 안내·식별자 가드(인젝션 거부).
- ★0041~0046 파리티 it 불변(distinct 는 신규 경로·기존 무변경).

## 6. 死 메타 0
백엔드 옵션 API 가 실제 옵션을 반환함을 it 로 증명(설정만 한 깡통 아님). web `OptionSource` 등록·렌더는 별도 슬라이스(지금 노출 시 핸들러 0=死메타라 보류). 死메타 원장 I-? 없음 — STATUS 능력 매트릭스의 "optionSource 부분" 줄을 "백엔드 API 구현·web 소비 보류"로 갱신.

## 7. 계약 영향 (§8.3)
- 순수 추가: 새 HTTP 엔드포인트 `/data/:entity/options/:column`(additive)·포트 메서드(internal 인터페이스)·`OptionItem`(internal). index.ts 공개 표면·기존 HTTP·와이어·시드·web 0 변경.
- `shared→platform` 역의존 0. 호환 불가 0 → L2 통보 불필요(신규 표면만 — 선택적 소비).

## 8. 다음 단계
`/next` 로 백엔드 구현(store distinct → use case → 컨트롤러 → it) → 완료 게이트 → 커밋·push. web 소비는 별도(데모 확인 필요).
