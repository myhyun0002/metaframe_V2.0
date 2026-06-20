# 범용 Job 스케줄러 — jobs 테이블(SSOT) + 메뉴메타 기본 폼 화면

> 설계일: 2026-06-21 · 코드 0(스펙 + ADR 0109만) · 구현은 `/next` 슬라이스로.
> 관련 결정: [ADR 0109](../decisions/0109-job-scheduler-dynamic-schedule-registry.md) · 참조: [ADR 0048](../decisions/0048-action-framework-and-reserved-meta.md)(ActionRegistry)·[ADR 0072](../decisions/0072-seed-entities-helper.md)(seedEntities)·[ADR 0039](../decisions/0039-standard-orm-entity-base.md)(StandardOrmEntity)

## 1. 목적

모든 주기 작업(어느 `service` 의 어떤 `method` 를 어느 주기로 실행)을 **`jobs` 테이블 한 곳(SSOT)** 에서 등록·관리·실행한다. 코드에 `@Cron(...)` 을 하드코딩하는 대신 **DB 행이 스케줄을 구동**한다 — 부팅 시 고정되는 `@Cron` 의 한계를 런타임 add/remove(`SchedulerRegistry` 동적 API)로 넘는 것이 이 기능의 존재 이유다.

**도메인 중립 L1 범용 자산이다(§8.1).** 특정 서비스/도메인 개념이 0 — 어느 소비자(L2)든 자기 메서드에 `@Schedulable()` 만 달고 `jobs` 에 행을 넣으면 스케줄된다. "어떤 사이트든 위에 올릴 수 있는가"(§0) 통과: 스케줄러는 모든 어드민이 갖는 운영 기능이다.

## 2. 범위

### 포함
- **`jobs` 엔티티** — `StandardOrmEntity` 상속(id uuid·domain_id bigint·creator/updater·created/updated) + 잡 고유 컬럼. 멱등 시드로 중립 데모 잡 1건.
- **동적 스케줄러 엔진**(신규 opt-in `JobModule`·헥사고날) — 부팅 시 `jobs` 로드 → `is_active=true` 만 `schedule_type` 별 `SchedulerRegistry` 등록·CRUD(저장/토글) 시 해당 잡 remove 후 재등록(jobs 가 SSOT).
- **`@Schedulable()` 화이트리스트**(★RCE 차단·필수) — 데코레이터 단 메서드만 `DiscoveryService`+`MetadataScanner` 로 부팅 수집·`jobs.service/method` 가 화이트리스트 안일 때만 등록/실행.
- **실행 결과** — 성공 `ok_count++`/실패 `ng_count++`·`last_result` 기록·예외 격리·수동 실행(행 ▶ cell-action).
- **화면** — `seedScreen` 메뉴+컬럼 메타(신규 커스텀 화면 0). `schedule_type`=commonCode 코드콤보·`is_active`=switch·▶=cell-action·검색 3칸.

### 제외(YAGNI)
- 잡 정의 가져오기/내보내기(import/export) — ANYWARE 엔 있으나 미요청.
- 실행 이력 테이블(잡당 N행 로그) — `last_result`/카운터 요약으로 충분. 필요해지면 별도 결정.
- 다중 인스턴스 분산 락 — §6 리스크 참조(우선 단일 인스턴스 가정 + 주의 명시).
- 메서드 인자 다형(JSON·다중 인자) — `method_param` 단일 문자열만. 복합 인자는 호출 메서드가 파싱.
- E2E 자동화 — 데모 시각 검증은 사용자 몫(§5.2).

## 3. keystone 결정 (실측 후 고정)

### K1 — 화면을 "메뉴메타 기본 폼"으로 최대 재사용 → **(A) 시스템 엔티티 adopt + 표준 그리드 채택**

실측 사실:
- `/data/:entity` 제네릭 REST(`data.controller.ts`)는 **`entity_columns` 메타 화이트리스트로 동작**한다 — 실제 DB 스키마 introspection 이 아니라 메타 행이 곧 컬럼 목록이다. 즉 **DDL 게이트로 생성된 동적 테이블이 아니어도, `entity_defs`+`entity_columns` 메타 행만 등록하면 코드 소유(StandardOrmEntity 상속) 테이블도 `/data` 경로를 탄다.**
- `seedDynamicEntities` 는 이미 **DDL 0 으로 기존 테이블을 제네릭 엔진에 편입(adopt)** 하는 선례다(terminologies). 반면 `seedEntities` 는 DDL 게이트로 **테이블을 만든다** — 코드 소유 `jobs` 에는 부적합(테이블은 TypeORM synchronize 가 소유).

**결정**: `jobs` 를 **코드 소유 테이블(JobOrmEntity·synchronize 생성) + 메타 adopt(DDL 0)** 로 등록해 기존 표준 그리드 화면 경로를 그대로 탄다(신규 커스텀 화면 0). adopt 는 `seedDynamicEntities` 의 일반화 또는 `seedEntities` 에 `adopt`(=DDL 건너뜀) 옵션을 더하는 **작은 시드 경로**로 구현한다(s1 스파이크로 확정).

**s1 스파이크 통과 기준**(이게 깨지면 (B)로): 코드 소유 `jobs` 테이블에 대해 `/data/jobs` 의 (ㄱ) 그리드 조회 (ㄴ) bulk insert 가 **id(uuid)·domain_id·creator/updater 표준 컬럼을 제네릭 insert 경로가 채우는가**를 it 로 실측. 채우면 (A) 확정. 못 채우면 **(B) 전용 `/jobs` grid-계약 컨트롤러 + seedScreen** 으로 폴백(같은 와이어 형상·화면 메타는 동일). 어느 쪽이든 화면은 `schedule_type` 코드콤보·`is_active` switch·▶ cell-action·검색 3칸으로 동일하다.

### K2 — FIXED_DELAY 구현

`@nestjs/schedule` 네이티브엔 FIXED_DELAY(Spring 개념)가 없다. **이전 실행 완료 후 `sched_value`(ms) 만큼 대기하는 자기 재예약 타임아웃**으로 구현한다(`addTimeout` → 실행 종료 콜백에서 다음 `addTimeout` 재등록). 나머지 매핑:
| schedule_type | sched_value | SchedulerRegistry API |
|---|---|---|
| `CRON` | cron 식 | `addCronJob(name, new CronJob(expr, fn))` + `job.start()` |
| `FIXED_RATE` | ms(고정 간격) | `addInterval(name, setInterval ref)` |
| `FIXED_DELAY` | ms(완료 후 지연) | `addTimeout` 자기 재예약(엔진 소유 루프) |
| `INITIAL_DELAY` | ms(1회 지연 후 1회 실행) | `addTimeout(name, setTimeout ref)` |

`schedule_type → 등록`은 **분기(if/switch)가 아니라 전략 레지스트리**(§3.2): `ScheduleType` 키 → `ScheduleStrategy`(register/unregister) 구현체 룩업. 새 스케줄 종류는 분기 추가가 아니라 전략 구현체 등록으로 늘린다(§3.10).

### K3 — 다중 인스턴스 중복 실행

스케줄러는 **프로세스 전역 실행**(요청 테넌트 컨텍스트 없음 — 잡 행의 `domain_id` 가 스코프). 우선 **단일 스케줄러 인스턴스 가정 + 주의 명시**(ADR·운영 주석). PG advisory lock 분산 가드는 **YAGNI 보류**(다중 인스턴스 운영이 실제 요구로 올 때 별도 결정). 잡 실행 시 `domain_id` 를 `RequestTenantContext` 에 바인딩해 테넌트 스코프 데이터 접근이 깨지지 않게 한다(ALS run).

## 4. 모듈 / 도메인 모델

신규 **opt-in `JobModule`**(올린 호스트만 활성 — AuthModule·FileModule 선례). 헥사고날 3층(dynamic-entity 폴더 패턴 동형):

```
packages/backend/src/job/
├── domain/
│   ├── model/
│   │   ├── job.ts                 잡 도메인 모델(순수·schedule_type=ScheduleType·실행 결과 집계 규칙)
│   │   └── schedule-type.ts       ScheduleType 열거 + 전략 키(공개 표면)
│   └── port/out/
│       ├── job-repository.port.ts SSOT 저장소 포트(load/save/find by id)
│       └── scheduler.port.ts      동적 스케줄러 포트(register/unregister/list) — SchedulerRegistry 추상
├── application/
│   ├── port/in/
│   │   ├── sync-jobs.use-case.ts        부팅·CRUD 후 jobs→레지스트리 재동기화
│   │   └── run-job.use-case.ts          단건 실행(수동/스케줄 공용·결과 기록·예외 격리)
│   ├── schedulable-registry.ts         @Schedulable 화이트리스트(부팅 수집·{service,method}→핸들)
│   └── schedule-strategy.ts            ScheduleType→register/unregister 전략 레지스트리(분기 0)
├── adapter/
│   ├── in/web/
│   │   └── (K1=A 면 컨트롤러 0·메타 adopt / K1=B 면 jobs.controller.ts grid-계약)
│   └── out/
│       ├── persistence/job.orm-entity.ts   jobs 테이블(StandardOrmEntity 상속)
│       ├── persistence/typeorm-job-repository.ts
│       └── scheduler/nest-scheduler.adapter.ts  SchedulerRegistry 래퍼(도메인 순수성 보존)
├── decorator/schedulable.decorator.ts  @Schedulable()(공개 표면·SetMetadata)
└── job.module.ts                       ScheduleModule.forRoot() import·OnApplicationBootstrap sync
```

- **도메인 순수성**: `SchedulerRegistry`(@nestjs/schedule)·`cron`·`DiscoveryService` 는 전부 **adapter/application 에 가둔다**. `domain/` 은 프레임워크를 모른다 — `scheduler.port.ts` 가 등록/해제를 추상화하고 `nest-scheduler.adapter.ts` 가 구현.
- **부팅 흐름**: `OnApplicationBootstrap` → `SchedulableRegistry` 가 `DiscoveryService`+`MetadataScanner` 로 `@Schedulable` 수집 → `SyncJobsUseCase` 가 `jobs` 전부 로드 → `is_active=true` & 화이트리스트 통과 행만 `ScheduleStrategy` 로 등록. 화이트리스트 밖이면 등록 스킵 + `last_result` 에 거부 사유 기록.
- **CRUD 재동기화**: jobs 저장/토글이 일어나면(저장 use case 또는 액션) 해당 잡 이름으로 `scheduler.port.unregister` 후 현재 행 기준 재등록(jobs 가 SSOT — 레지스트리는 파생). 잡 이름 = `id`(uuid·전역 유일·domain 충돌 0).

## 5. 포트와 어댑터

| 포트(추상) | in/out | 어댑터(구현) | 책임 |
|---|---|---|---|
| `JobRepositoryPort` | out | `TypeormJobRepository` | jobs CRUD·load-all·find by id (DB 단일화 §3.7) |
| `SchedulerPort` | out | `NestSchedulerAdapter` | `SchedulerRegistry` add/delete(cron/interval/timeout) 래핑 |
| `SyncJobsUseCase` | in | `SyncJobsService` | jobs→레지스트리 재동기화(부팅·CRUD 후) |
| `RunJobUseCase` | in | `RunJobService` | 단건 실행(`ModuleRef` 로 provider 찾아 method(param) 호출·결과 기록·예외 격리) |
| `SchedulableRegistry` | (앱 서비스) | 자체 | `@Schedulable` 부팅 수집·{service,method}→{instance,handle} 룩업·화이트리스트 질의 |
| `ScheduleStrategy` | (레지스트리) | type별 구현체 | register/unregister(분기 0·§3.2) |

- **`@Schedulable(opts?)`**: `SetMetadata` 기반. `service`(provider 키·기본=클래스명) / `method`(메서드명) 키를 메타로. `MetadataScanner` 로 인스턴스 메서드 순회 수집. **화이트리스트 밖 임의 `jobs.service/method` 호출 불가가 비협상**(RCE 방지) — 등록 시 거부(스킵+사유), 수동 실행 시 400.
- **실행**: `RunJobService` 가 `SchedulableRegistry` 에서 핸들을 찾아 `instance[method](method_param)` 호출. 성공→`ok_count++`·`last_result`="OK …(UTC ISO)", 실패→`ng_count++`·`last_result`=사유(+UTC). 한 잡 실패가 엔진/다른 잡을 흔들지 않게 try/catch 격리(§3.12). 시각 UTC(§3.18).

## 6. 데이터 — `jobs` 엔티티

`StandardOrmEntity` 가 주는 공통 컬럼은 **재선언 0**(id uuid PK·domain_id bigint NOT NULL·creator_id/updater_id uuid nullable + created_at/updated_at). 잡 고유 컬럼:

| 컬럼 | 타입 | 제약 | 운영 의미 |
|---|---|---|---|
| `service` | varchar(255) | NOT NULL | 호출 대상 provider 토큰(@Schedulable service 키) |
| `method` | varchar(255) | NOT NULL | 호출 메서드명(@Schedulable method 키) |
| `method_param` | varchar(255) | nullable | 메서드 단일 문자열 인자(없으면 null) |
| `description` | varchar(255) | nullable | 사람이 읽는 설명 |
| `ok_count` | bigint | NOT NULL default 0 | 성공 누적(`bigintNumberTransformer`→number) |
| `ng_count` | bigint | NOT NULL default 0 | 실패 누적(`bigintNumberTransformer`→number) |
| `is_active` | boolean | NOT NULL default false | true 만 스케줄 등록(기본 false=등록 안전) |
| `schedule_type` | varchar(255) | NOT NULL | commonCode 코드콤보(CRON/FIXED_RATE/FIXED_DELAY/INITIAL_DELAY) |
| `sched_value` | varchar(255) | NOT NULL | CRON=식, 나머지=ms |
| `last_result` | varchar(255) | nullable | 최근 실행 결과(성공 요약/실패 사유·UTC 시각) |

- **유니크**: `unique(domain_id, service, method)` — ANYWARE 의 전역 `unique(service, method)` 와 달리 **멀티테넌트 스코프**(도메인별 같은 service.method 잡 허용). s1 스파이크에서 최종 확정.
- **스키마 변경 절차**(§3.19): 마이그레이션 안 만듦 — `JobOrmEntity` 선언 + dev synchronize + 멱등 시드. test:it `_test` DB 가 자동 생성·동기화.
- **commonCode 그룹 시드**: `SCHEDULE_TYPE`(CRON/FIXED_RATE/FIXED_DELAY/INITIAL_DELAY) — `seedCommonCodes` 로. 화면 코드콤보가 이 그룹을 DB 열거(하드코딩 0).
- **데모 잡 1건(중립)**: 무해한 `@Schedulable` 샘플(예: 카운터 증가/echo) 메서드를 `is_active=false`·`FIXED_RATE` 로 시드 — 死메타0 실증(토글→등록·▶→실행·저장→재등록). 도메인 색 0(§8.1).

## 7. 메타 / 계약 (§8.3) — **전부 additive**

신규 공개 표면(ADR 0109 에 명시·전부 순수 추가·기존 깨짐 0):
1. **`@Schedulable` 데코레이터** + **`ScheduleType`** — `@metaframe/backend` exports.
2. **`jobs` 메타 타입** + HTTP 형상 — K1=A 면 `/data/jobs`(기존 계약 재사용), K1=B 면 신규 `/jobs` grid-계약.
3. **jobs 시드**(멱등) + **`SCHEDULE_TYPE` 공통코드 그룹**.
4. **`JobModule`**(opt-in — 올린 호스트만 활성) + 새 의존성 **`@nestjs/schedule`(+`cron`)**.
5. seedScreen 메뉴/컬럼 메타(스케줄러 메뉴).

**새 의존성 정당화(§3.20)**: `@nestjs/schedule` 은 표준 NestJS 동적 스케줄러로, 런타임 add/remove(이 기능의 핵심)를 직접 제공한다 — 자체 setInterval 관리로 재발명하면 cron 식 파싱·중복 이름·라이프사이클을 직접 떠안는다. `cron` 은 그 peer. `DiscoveryService`/`MetadataScanner`/`ModuleRef`/`Reflector` 는 `@nestjs/core` 기존 = **신규 의존성 0**. L2 전체로 전파되므로 보수적으로 판단했고, opt-in 모듈이라 **올리지 않은 호스트엔 영향 0**.

**L2 후속(이번 범위 밖·통보만)**: L2 의 기존 `@Cron` 스케줄러를 이 jobs 레지스트리로 이전 가능 — `@Schedulable`+jobs 등록 표면을 계약으로 명시(ADR 0109 에 이전 가이드 한 줄). 발송은 사용자 지시 후(L2 통보 묶음 합류).

## 8. 화면 (메뉴메타 기본 폼·신규 커스텀 0)

`seedScreen` 으로 메뉴 + 컬럼 메타 시드(참조 UI=ANYWARE WCS Job 화면 실측):
- **컬럼**: Description·OK(ok_count 읽기)·NG(ng_count 읽기)·최근실행결과(last_result 읽기)·Service·Method·Parameter(method_param)·Schedule Type(코드콤보 `SCHEDULE_TYPE`)·Schedule Value(sched_value)·is_active(switch 편집).
- **행 ▶ 수동 실행**: cell-action(기존 `registerCellAction` 재사용) → 실행 엔드포인트(잡 id). 실행 결과 토스트(성공/실패 §7.6).
- **검색 3칸**: Description / Service / Method(like).
- **하단**: 추가 / 삭제 / 저장(표준 grid 버튼 — 저장이 jobs upsert + 레지스트리 재동기화 트리거). 가져오기/내보내기 없음(YAGNI).
- **死메타0(§2)**: 토글(is_active)·실행(▶)·재등록(저장)이 전부 **런타임 실동작**이어야 합격 — 설정 칸만 있고 안 먹는 메타 금지.

## 9. 성공 기준 (테스트)

- **단위(`npm test`)**: `ScheduleStrategy` 룩업(type→register 호출·분기 0)·실행 결과 집계 규칙(ok/ng/last_result 합성·순수)·`SchedulableRegistry` 화이트리스트 판정(안/밖)·도메인 모델 순수.
- **통합(`npm run test:it`)**: jobs CRUD(저장→레지스트리 재등록·토글→등록/해제)·`@Schedulable` 부팅 수집·화이트리스트 밖 service/method **등록 거부 + 수동 실행 400**(RCE 가드 실증)·실행 성공/실패→카운터·last_result 기록·예외 격리(한 잡 실패가 다른 잡 안 흔듦)·K1 스파이크(코드 소유 jobs 가 /data insert 로 id/domain_id/audit 채워지는가).
- **화면(데모·§5.2)**: `npm run demo:seed`→스케줄러 메뉴에서 토글·▶ 실행·저장 재등록 시각 확인(사용자 몫). `demo:check`(next build) 경계 게이트 통과.
- **완료 게이트(§2)**: build·test·test:it·depcruise(L2 참조 0)·dist 실재·git clean.

## 10. 리스크 / 미결정

- **다중 인스턴스 중복 실행**(K3): 우선 단일 인스턴스 가정. 분산 락은 YAGNI 보류 — 다중 운영 요구 시 PG advisory lock 별도 결정.
- **K1 (A) adopt 경로 friction**: 코드 소유 테이블에 제네릭 insert 가 표준 컬럼을 못 채우면 (B) 전용 컨트롤러로 폴백(s1 스파이크가 결정·design-verify-spike).
- **장기 실행 잡 겹침**(FIXED_RATE): interval 이 이전 실행 미완료 중에 또 발화할 수 있음 — FIXED_DELAY(완료 후 지연)가 겹침 0 대안. 잡 내부 재진입 가드는 호출 메서드 책임(문서화).
- **부팅 시 화이트리스트 미스**: 데코레이터 누락/오타 service.method 는 등록 스킵 + last_result 사유로 가시화(침묵 금지).
- **화면 검증 한계(§5.2)**: 라이브러리라 화면은 데모 호스트에서만 — 시각 검증은 사용자.

## 11. 다음 단계 (구현 슬라이스 — `/next`)

- **s1** `jobs` 엔티티(JobOrmEntity·StandardOrmEntity·bigint transformer) + 멱등 시드(데모 잡 1건·`SCHEDULE_TYPE` 그룹) + **K1 adopt 스파이크**(A 확정 or B 폴백).
- **s2** `@Schedulable` 데코레이터 + `SchedulableRegistry` 부팅 화이트리스트 수집(DiscoveryService/MetadataScanner).
- **s3** 동적 엔진(`JobModule`·ScheduleModule.forRoot·`SchedulerPort`/`NestSchedulerAdapter`·`ScheduleStrategy` 전략 레지스트리) + 부팅·CRUD 재동기화.
- **s4** 실행 결과(ok/ng/last_result·예외 격리·UTC) + 수동 실행(행 ▶ cell-action→실행 엔드포인트) + 화이트리스트 거부(400).
- **s5** 화면 메타 시드(코드콤보/switch/cell-action·검색 3칸) + 데모 시각 검증(사용자).
