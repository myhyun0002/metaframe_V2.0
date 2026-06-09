# 선언적 쿼리 계층 코어 — 명명 연산자·SQL 푸시다운

> 날짜: 2026-06-08 · 상태: 설계(코드 0) · 관련 ADR: [0041](../decisions/0041-declarative-query-core.md)
> 선행: ADR 0019(서버사이드 그리드 쿼리)·0037(엔티티 self-hosting)·0033(멀티테넌트 골격)

## 1. 목적

테이블명·컬럼명을 문자열 리터럴로, `>=` 같은 raw 비교기호를 코드에 박지 않고, 엔티티·컬럼을
**레지스트리/메타로 참조**하며, 필터·정렬·페이징을 **인메모리가 아니라 SQL로 내려보내는** 범용 쿼리
계층 코어를 만든다. 어떤 사이트든 위에 올리는 L1 인프라이며 L2 도메인 어휘는 0이다.

두 층으로 설계한다:

1. **코드 API(선언적 쿼리 표면)** — 백엔드 개발자(L1·L2)가 호출하는 타입 인자형 인터페이스(HTTP 아님).
   전체 연산자·복합 정렬·select(목록/단건)·page·insert/update/delete/upsert 를 제공한다. 연산자는
   단일 레지스트리 토큰, 엔티티/컬럼은 레지스트리·메타 참조 — 문자열 리터럴·raw 비교기호 0.
2. **HTTP 그리드(URL키)** — 그 코드 API에 얹는 얇은 매퍼. 현 와이어 동작·회귀 0을 보존한다.

## 2. 배경 — 코드로 확인된 현 상태 (고정)

| 위치 | 현 동작 |
|------|---------|
| `shared/query/grid-query.ts` | `applyGridQuery(rows, query, opts)` 순수 함수 — 인메모리 배열에 필터·정렬·페이징. 명명 op(`like·eq·gte·lte·in`)는 `matchesFilter` 한 곳. `like`=대소문자 무시 부분일치, `eq`/`in`=대소문자 무시 일치. 페이지는 `[1,lastPage]` clamp(초과 시 마지막 페이지). 화이트리스트(`filterable`)가 권위(클라 field/op 불신). |
| `dynamic-entity/application/generic-data.service.ts:76` | `store.findAll(def.name)` 로 테넌트 테이블 **전체 load** → `applyGridQuery`. |
| `platform/application/list-common-codes.service.ts:38` | `repository.findAllGroups()` 전체 load → `applyGridQuery`. |
| `dynamic-entity/application/manage-entity-defs.service.ts` | `defs.findAll()` 전체 load → `applyGridQuery`. |
| `dynamic-entity/.../typeorm-dynamic-entity-store.ts` | 동적 엔티티 read/write 가 이미 `getRepository(name)` 경유. `applyBulk`=단일 트랜잭션 insert(batch `save`)·update·delete(`In(ids)`)·`tenantScope`(domain_id 주입)·표준 컬럼 서버 권위 채움. |
| `dynamic-entity/domain/model/grid-options.ts` | `deriveGridOptions` 가 `entity_columns` 메타에서 화이트리스트(`filterable`/`sortKeys`) 파생 — `string/text`→`like`, 그 외→`eq`, 숫자/날짜류→`{name}_gte`/`{name}_lte` 범위 키. |
| `dynamic-schema.ts:73` | `SAFE_IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/` — 테이블·컬럼명 안전 검증(등록 시). |
| `platform/domain/port/out/tenant-context.ts` | `TenantContext.domainId(): number` — 정적 테넌트(ADR 0033). |
| `data.controller.ts` | `/data/:entity` 5라우트(page·bulk·one·update·remove). 화면 엔진의 그리드 계약(`{items,total}`)을 따른다. |

**한계**: 목록 조회가 전부 인메모리 load-all 이라 대용량 미대응. 명명 연산자는 인메모리 전용·SQL
미하강. `between`/`isNull`/`ne`/`ilike` 부재. 복합 정렬 부재. → STATUS 이슈로 등록(아래 §9).

## 3. 범위

### 포함
- **연산자 레지스트리(단일 정의)**: `eq·ne·gte·lte·like·ilike·in·between·isNull` 9종을 토큰→`FindOperator`
  팩토리 한 곳에 둔다(raw 비교기호 코드 0).
- **코드 API(`QuerySpec`)**: `where`(조건 AND 결합)·`orderBy`(복합 정렬)·`page`/`size` + select(목록=page·단건)
  + insert/update/delete/upsert. 컬럼 참조는 정적=엔티티 프로퍼티(타입 `keyof T`)·동적=`entity_columns` 메타명.
- **SQL 푸시다운 실행기**: `Repository<T>` + `QuerySpec` → `findAndCount`/`findOne`/insert/update/delete/upsert.
  정적 DataSource·동적 EntitySchema 둘 다 `getRepository()` 경유라 **동일 경로**.
- **테넌트 스코프 항상 주입**: 호출자가 스코프 조건(`{domain_id}`)을 명시 전달 — 실행기는 where·insert/update에
  병합. (실행기는 `TenantContext` 를 import 하지 않는다 — 경계 보존, §6.)
- **HTTP 그리드 매퍼**: URL키 화이트리스트 → `QuerySpec` 변환. 현 와이어 동작·회귀 0 보존.
- **3 소비자 마이그레이션**: generic-data·list-common-codes·manage-entity-defs 의 인메모리 load-all →
  SQL 푸시다운. 와이어 계약·동작 보존.
- **死 메타 0 증명**: 모든 연산자·정렬·CRUD 는 단위 + it(`_test` DB)로 동작 경로가 증명된다(§8 매트릭스).

### 제외(후속 슬라이스로 명시)
- **group-by/집계·조인(reference 해석)·표시명으로 검색·정렬** — 조인은 관계 선언 메타에 의존하므로
  별도 설계 슬라이스. 이번 코어가 그 배치 조회 `in()` 토대를 깐다.
- **복합 정렬의 HTTP 노출** — 복합 정렬은 코드 API에만. HTTP 그리드는 현 단일 정렬 와이어 유지(YAGNI).
- **`between`/`isNull` 의 HTTP 노출** — URL키 모델과 모호(아래 §5.3). 코드 API엔 존재, 그리드엔 미노출.

## 4. 모듈/도메인 모델

전부 **공유 인프라**(`packages/backend/src/shared/query/`)다 — 기존 `grid-query.ts` 와 같은 자리.
DB 접근(TypeORM `Repository`)을 다루므로 `shared/persistence`(DataSource 빌더·BaseOrmEntity)와 같은
인프라 계층이다(§3.7 — DB 접근은 인프라/어댑터 한 곳).

| 파일(신규) | 책임 |
|------------|------|
| `shared/query/operators.ts` | 연산자 토큰→`FindOperator` 팩토리 **단일 레지스트리**. raw 비교기호가 존재하는 유일한 곳. |
| `shared/query/query-spec.ts` | 코드 API 선언 타입 — `QueryOp`·`Condition<T>`·`Sort<T>`·`QuerySpec<T>`·`WriteSpec`. |
| `shared/query/query-runner.ts` | SQL 실행기 — `Repository<T>`+`QuerySpec`→결과. page/one/insert/update/delete/upsert. |
| `shared/query/grid-to-spec.ts` | HTTP 그리드 매퍼 — URL키 화이트리스트→`QuerySpec`(현 와이어 보존). |

`grid-query.ts`(`applyGridQuery`·`matchesFilter`)는 **불변·삭제 금지** — 계산 읽기모델(랭킹 등 비테이블)
용으로 공개 계약에 잔존(§7).

### 4.1 연산자 레지스트리 (단일 정의)

```
토큰      → FindOperator(TypeORM)            대소문자
eq        → Equal(v)                         구분
ne        → Not(Equal(v))                    구분
gte       → MoreThanOrEqual(v)               —
lte       → LessThanOrEqual(v)               —
like      → Like('%'+v+'%')                  구분(부분일치)
ilike     → ILike('%'+v+'%')                 무시(부분일치)
in        → In(values[])                     구분
between   → Between(a, b)                     —
isNull    → IsNull()                          —
```

- 모든 비교는 TypeORM `FindOperator` — 값은 **파라미터 바인딩**(인젝션 0). 컬럼은 **엔티티 프로퍼티명**으로
  지정하고 TypeORM이 컬럼명·바인딩을 변환한다. 코드에 `"table"."col" >= $1` 같은 문자열이 0.
- 이 레지스트리가 **raw 비교기호가 존재하는 유일한 곳**(§3.2 — 분기 대신 데이터 주도 룩업).

### 4.2 코드 API 타입(형상)

```ts
type QueryOp = 'eq'|'ne'|'gte'|'lte'|'like'|'ilike'|'in'|'between'|'isNull';

interface Condition<T> { field: keyof T & string; op: QueryOp; value?: unknown; }
interface Sort<T>      { field: keyof T & string; dir: 'asc'|'desc'; }   // orderBy 배열 = 복합 정렬
interface QuerySpec<T> {
  where?: Condition<T>[];        // AND 결합
  orderBy?: Sort<T>[];           // 복합 정렬(앞에서부터 우선)
  page?: number; size?: number;  // 페이징(코드 API 기본값 적용)
}
```

- 정적 엔티티: `field` 는 `keyof T`(컴파일 타임 검증) — 임의 문자열 불가.
- 동적 엔티티(컴파일 타임 타입 없음): `field` 는 `entity_columns` 메타명 + `SAFE_IDENTIFIER` 검증.
- `isNull` 은 `value` 불필요, `between` 은 `value=[a,b]`, `in` 은 `value=[...]`.

### 4.3 실행기 (정적/동적 양립)

`query-runner.ts` 는 `Repository<T>` 위에서만 작동(어느 DataSource 든 무관):

| 메서드 | 구현 |
|--------|------|
| `queryPage(repo, spec, scope)` | where=조건+scope 병합 → `repo.count(where)` 로 total·lastPage 산출 → page clamp → `repo.find({where, order, skip, take})`. **clamp 보존**(§5.2). |
| `queryOne(repo, idCond, scope)` | `repo.findOne({where: id+scope})`. |
| `insertRows(repo, rows, scope)` | scope·표준 컬럼 병합 후 `repo.save(rows)` (batch, §3.8). |
| `updateRows(repo, idCond, values, scope)` | `repo.update(id+scope, values)`. |
| `deleteRows(repo, idCond(In), scope)` | `repo.delete({id: In(ids), ...scope})`. |
| `upsertRows(repo, rows, conflictCols)` | `repo.upsert(rows, conflictCols)` (멱등, §3.11). |

- **테넌트 스코프**: `scope: Record<string, unknown>`(예: `{domain_id: 7}`)를 호출자가 넘긴다. 실행기는
  where·insert/update에 병합한다. 비-테넌트 테이블은 `{}`. 실행기는 `TenantContext` 를 모른다(§6).
- 정적 repo·동적 EntitySchema repo 모두 `Repository<T>` 라 같은 코드가 돈다.

### 4.4 HTTP 그리드 매퍼 (와이어 보존)

`grid-to-spec.ts` 가 `parseGridFilters`(현존) 다음 단계를 잇는다:

1. URL `Record<key,val>` → 화이트리스트(`filterable`)로 채택할 키만 → `GridFilter[]`(현 `parseGridFilters` 그대로).
2. `GridFilter[]` → `Condition[]`: 화이트리스트의 op 토큰을 연산자 레지스트리로 매핑.
   - **대소문자 보존**: 그리드 `like`→코드 `ilike`(무시 부분일치). 그리드 `eq`/`in` 은 현재 텍스트가 아닌
     컬럼에만 붙으므로(`deriveGridOptions`: 텍스트=`like`) 네이티브 `eq`/`in`이 결과 동일. 정적
     화이트리스트가 텍스트에 `eq`/`in`을 쓰는 경우만 `ilike`(무wildcard) 로 매핑해 무시 일치를 보존한다.
   - 범위: `{name}_gte`→`gte`, `{name}_lte`→`lte`(현 URL 규약 그대로).
3. 단일 `sort`/`dir` → `orderBy=[{field,dir}]`(현 단일 정렬 유지). 무효 sort 는 기본 정렬로.
4. page clamp·기본 size 는 §5.2 규칙 — 프론트 `safePage` 와 일치.

화이트리스트가 최종 권위(클라 field/op 불신)는 현행 그대로 유지된다.

## 5. 동작 보존 결정(회귀 0)

### 5.1 대소문자
- `like`→`ILIKE('%v%')`(무시 부분일치 보존), `eq`/`in`→무시 일치 보존(텍스트는 `ilike`, 비텍스트는 네이티브).
- 코드 API엔 **대소문자 구분 변종**도 존재(`like`·`eq`·`in` 구분 / `ilike` 무시) — 그리드는 보존 매핑만 쓴다.

### 5.2 페이지 clamp
- `count` 로 `lastPage` 산출 → `page` 를 `[1,lastPage]` clamp → 해당 페이지 조회. 초과 page 는 마지막
  페이지를 돌려준다(빈 결과 아님) — 프론트 `safePage` 표시와 일치. (`findAndCount` 도 내부 2문장이라 비용 동일.)

### 5.3 연산자 세트 노출
- 코드 API: 9종 전부.
- HTTP 그리드: `like(→ilike)·eq·gte·lte·in` + 범위 `_gte/_lte`. `between` 은 `_gte/_lte` 쌍으로 충당(중복 op
  안 만듦). `isNull`·`ne` 는 와이어 규약이 모호(빈 `?key=`=스킵과 충돌)하므로 그리드 미노출 — 코드 API엔 존재.

### 5.4 날짜 필터
- 현재 동적 경로는 날짜 필터 값을 epoch 숫자로 정규화(`normalizeFilterValues`) — 인메모리 extract 가 epoch라서.
  SQL 푸시다운에선 `timestamptz` 컬럼을 **Date 바인딩 값**과 직접 비교한다(epoch 변환 불필요). 매퍼가 날짜류
  컬럼의 `_gte/_lte` 값을 `Date` 로 파싱해 바인딩한다. 결과 동치를 it 테스트가 고정한다.

## 6. 포트와 어댑터 · 경계

- 실행기·연산자 레지스트리는 **공유 인프라**(`shared/query`). `TenantContext`(platform 모듈 포트)를 import
  하지 않는다 — 호출자(각 소비자의 out-어댑터)가 스코프를 주입한다. shared→platform 역의존 0(depcruise 유지).
- 3 소비자의 **out-포트(리포지토리)에 페이지 메서드 추가**, 그 어댑터가 실행기를 쓴다(§3.7 — DB 접근은 어댑터):
  - `CommonCodeRepository` ← `findGroupsPage(spec, scope)` (어댑터가 `queryPage` 호출)
  - `EntityDefRepository` ← `findDefsPage(spec, scope)`
  - `DynamicEntityStore` ← `findPage(entityName, spec)` (동적 스토어가 `queryPage` 호출 — 스코프 자체 보유)
- application 서비스(generic-data·list-common-codes·manage-entity-defs)는 화이트리스트로 `QuerySpec` 을
  만들어 포트의 페이지 메서드를 호출한다(인메모리 `applyGridQuery` 호출 제거).
- 모듈 간 FK 0·조인 0(단일 테이블 코어). depcruise 0위반 유지.

## 7. 메타/계약 (공개 API §8.3 영향)

- **순수 추가(비파괴)**: `shared/query` 의 신규 export — `QueryOp`·`Condition`·`Sort`·`QuerySpec`·연산자
  레지스트리·실행기 함수. `index.ts` 에 export 추가만.
- **와이어 계약 불변**: `GridQuery`/`GridFilter`/`GridPage` 형상 0 변경. `/data/:entity`·공통코드·엔티티정의
  목록 HTTP 응답 형상·동작 보존(회귀 0). 복합 정렬·full 연산자는 와이어가 아니라 코드 API 층에만 추가.
- **`applyGridQuery` 불변**: 계산 읽기모델용으로 잔존(공개 계약 — 삭제 금지).
- **호환 불가 변경 0** → ADR 0041은 *순수 추가*로 분류. 단 새 공개 표면이 늘어나므로 **L2 통보 메모**(도메인
  중립)를 ADR에 수록한다 — L2는 submodule 포인터를 올릴 때 새 코드 API를 선택 소비한다.

## 8. 성공 기준 — 연산자 × 테스트 매트릭스 (死 메타 0)

모든 칸이 **실측 통과**해야 "완료"다. 선언만 있고 안 쓰이는 연산자·정렬·CRUD 금지.

| 대상 | 단위(`npm test`) | 통합 it(`_test` DB) |
|------|------------------|---------------------|
| `eq·ne·gte·lte·like·ilike·in·between·isNull` | 각 토큰→`FindOperator` 매핑 형상 | 각 연산자 실 SQL 결과(픽스처 행) 검증 |
| 대소문자 보존 | — | 혼합 케이스 픽스처에서 `like`/`eq`/`in` 결과가 현 인메모리와 동일 |
| 복합 정렬 | orderBy→order 객체 매핑 | 다중 컬럼 정렬 실 SQL 순서 |
| 페이징 clamp | clamp 산식 | 초과 page→마지막 페이지(빈 결과 아님) |
| 테넌트 스코프 | scope 병합 형상 | 두 domain_id 격리(타 테넌트 행 불노출) |
| 화이트리스트 거부(그리드) | 비화이트 field/op 탈락 | 비화이트 키 URL 무시 |
| 인젝션 방어 | — | 악성 값(`'; DROP ...`)이 바인딩돼 0행·무오류 |
| insert/update/delete/upsert | — | batch insert·update·delete(`In`)·upsert 멱등 |
| 회귀 0 | — | 기존 generic-data·common-codes·entity-defs 목록 it 와이어 파리티 |

완료 게이트(구현 시): build·test·test:it·depcruise·dist 실재·git. (이 스펙 단계는 문서만 — build·depcruise
green 유지 + dist 실재.)

## 9. 리스크

- **회귀**: 인메모리→SQL 전환의 미세 동작 차(대소문자·정렬 동률·날짜축). → §5 보존 결정 + §8 파리티 it 로 고정.
- **TypeORM 동적 repo**: 동적 EntitySchema repo 의 `find`/`upsert` 가 정적과 동일하게 동작하는지 — it 로 실증.
- **YAGNI 균형**: CRUD 4종은 코드 API에 추가하되 **it 로 동작 경로 증명**으로 死 메타 0을 만족한다(테스트가
  liveness 증명). 동적 스토어 `applyBulk` 의 실행기 채택은 회귀 위험을 보며 구현(/next)에서 판단 — 채택 시
  실 소비자까지 확보.
- **화면 영향**: 와이어 보존이라 화면 변경 0 예상. 구현 후 데모(apps/demo) 그리드 스모크로 재확인(§5.2).

## 10. 다음 단계

`/next` 슬라이스(권장 순서): ① 연산자 레지스트리+`QuerySpec`+실행기(단위·it) → ② 그리드 매퍼 + 3 소비자
마이그레이션(파리티 it) → ③ CRUD it 매트릭스 완성 → ④ 데모 스모크. 후속 설계: 조인/표시명 해석(별도 ADR).
