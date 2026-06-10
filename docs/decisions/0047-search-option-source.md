# 0047 — 검색 동적 옵션 소스(optionSource) 백엔드 원격 옵션

> 상태: 채택 · **백엔드 구현 완료(2026-06-09) + web 소비 구현 완료(2026-06-10 — 데모 시각 스모크는 사용자 확인 대기 §5.2)** · 날짜: 2026-06-09 · 관련 스펙: [2026-06-09-search-option-source](../specs/2026-06-09-search-option-source.md)
> 선행: 0032(공통코드 레지스트리)·0044(group-by 집계)
> **web 소비(2026-06-10)**: OptionSource 어댑터 2종(`commonCodeOptionSource`=기존 공통코드 경로 재사용·`entityColumnOptionSource`=`/data/:entity/options/:column`) + 검색 select 원격 로드 렌더(로딩·빈·에러 3상태·재시도). 새 refType 은 도입하지 않음(기존 refName→등록 소스 룩업으로 충분 — 메타 계약 0 변경).

## 맥락

web 에 검색 select/multiSelect 의 동적 선택지 계약 `OptionSource`(`load(): Promise<Option[]>`)와 필드타입 `optionSource:true` 선언이 있으나, 등록된 소스가 0이고 옵션을 줄 백엔드 경로가 정리돼 있지 않아 동작하지 않는다(死메타 — "공통코드 원격 로드 미구현"). 옵션 소스로 합리적인 둘은 (1) 공통코드 그룹의 코드값, (2) 엔티티 컬럼의 현재 distinct 값이다.

조사 결과 **공통코드 그룹 옵션은 이미 `/common-codes/codes?groups=` 가 서빙**한다(CodeMap). 따라서 백엔드의 새 가치는 **엔티티 컬럼 distinct** 옵션이다.

## 결정

**검색 옵션을 서버에서 원격 로드하는 백엔드 API 를 갖춘다 — 공통코드는 기존 엔드포인트를 재사용(추가 0)하고, 엔티티 컬럼 distinct 는 `queryAggregate`(0044) 를 재사용한 신규 엔드포인트 `GET /data/:entity/options/:column` 로 제공한다. web 의 OptionSource 등록·렌더는 화면 검증이 본질이라 이번엔 설계만(보류).**

1. **공통코드 옵션 = 기존 재사용** — `/common-codes/codes?groups=` 가 이미 그룹별 코드값을 준다. 새 엔드포인트를 만들지 않는다(§3.5 중복 금지). web OptionSource 가 CodeMap→Option[] 로 정규화한다(보류 슬라이스).

2. **엔티티 컬럼 distinct = 신규** — `GET /data/:entity/options/:column` → `OptionItem[]`(`{value,label}`·distinct 는 value=label). store `distinctValues(entity,column)` = `queryAggregate(repo,{groupBy:[column],aggregates:[],orderBy:[{ref:column,dir:'asc'}]},tenantScope)` 의 행에서 값 추출 — **groupBy 가 곧 distinct 라 새 엔진 0**. use case 가 컬럼 유효성 검증·null/빈값 제외·매핑.

3. **분기 대신 모듈 경계 존중** — 옵션 소스 둘을 한 cross-module 서비스로 묶지 않는다(공통코드=platform·distinct=dynamic-entity). 각 모듈이 자기 소스를 서빙하고 web 어댑터가 refType 으로 라우팅한다.

4. **web 보류** — OptionSource 등록·검색 select fetch·렌더·엔티티 distinct 용 새 refType 은 화면 시각 검증이 필요 → 스펙에 방침만 남기고 데모에서 사용자가 깬다(§5.2).

### 死 메타 0
백엔드 distinct 옵션 API 가 실제 옵션을 반환함을 it 로 증명(테넌트 격리·미등록 404·없는 컬럼 안내·인젝션 거부 포함). web 등록·렌더는 별도 슬라이스(지금 노출하면 소비 0=死메타라 보류). ★0041~0046 파리티 it 불변.

## 기각안
- **공통코드 옵션 신규 엔드포인트** — `/common-codes/codes` 와 중복(§3.5). 기존 재사용.
- **옵션 통합 엔드포인트(cross-module 서비스)** — 두 모듈 결합. 모듈별 서빙 + web 라우팅이 경계상 깨끗.
- **엔티티 distinct 를 web 까지 이번에** — 화면 검증 필요·자동 완주 불가. 보류.
- **옵션 캐시·페이징** — 선택지는 보통 소규모. 필요해지면 별도. YAGNI.

## 계약 영향 (§8.3)
- 순수 추가: 신규 HTTP `/data/:entity/options/:column`(additive)·포트 메서드(internal)·`OptionItem`(internal). index.ts 공개 표면·기존 HTTP·와이어·시드·web 0 변경.
- `shared→platform` 역의존 0. **호환 불가 0** → 마이그레이션·L2 통보 불필요(신규 선택적 표면).

## 결과
- 검색 필드가 서버 원격 옵션을 가질 길이 열린다 — 공통코드(기존)·엔티티 컬럼 distinct(신규). 死메타("optionSource 미구현")의 백엔드 절반이 해소되고 it 로 고정된다.
- web 소비 절반은 데모 검증과 함께 후속 슬라이스.

## 로컬 시퀀스
0046(다중/동적 join) 다음 **0047**(검색 동적 옵션 소스 백엔드).
