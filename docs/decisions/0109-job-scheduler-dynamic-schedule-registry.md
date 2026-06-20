# 0109 — 범용 Job 스케줄러: jobs 테이블 SSOT + 동적 SchedulerRegistry + @Schedulable 화이트리스트

- 상태: 구현 완료(2026-06-21·s1~s5 한 묶음)
- 날짜: 2026-06-21
- 관련 스펙: [docs/specs/2026-06-21-job-scheduler.md](../specs/2026-06-21-job-scheduler.md)
- 참조: [ADR 0048](0048-action-framework-and-reserved-meta.md)(ActionRegistry)·[ADR 0072](0072-seed-entities-helper.md)(seedEntities)·[ADR 0039](0039-standard-orm-entity-base.md)(StandardOrmEntity)

## 맥락

어드민 운영에는 주기 작업(배치·정리·동기화 등)이 늘 필요하다. 지금 metaframe 엔 스케줄러가 0이고, 소비자(L2)는 코드에 `@Cron(...)` 을 하드코딩하게 된다 — 부팅 시 고정되어 운영 중 추가/중지/주기 변경이 불가능하고, "어떤 잡이 어떤 주기로 도는지"가 코드에 흩어진다. 이는 메타 주도 프레임워크의 정체성(화면 추가 = 메타 행 insert)과 어긋난다.

스케줄러는 **모든 어드민이 갖는 운영 기능**이고 특정 비즈니스 개념이 0이다 — "어떤 사이트든 위에 올릴 수 있는가"(§0) 통과. **도메인 중립 L1 범용 자산**으로 둔다(§8.1). 소비자는 자기 메서드에 `@Schedulable()` 만 달고 `jobs` 행을 넣으면 스케줄된다(L1 수정 0·확장 지점 §8.2).

## 결정

### 1. jobs 테이블을 스케줄의 단일 원천(SSOT)으로 둔다
`@Cron` 하드코딩 대신 **DB 행이 스케줄을 구동**한다. `jobs` 는 `StandardOrmEntity` 상속(id uuid·domain_id bigint·creator/updater·created/updated 재선언 0) + 잡 고유 컬럼(service·method·method_param·description·ok_count·ng_count·is_active·schedule_type·sched_value·last_result). 유니크 `unique(domain_id, service, method)`(멀티테넌트 스코프). 레지스트리는 jobs 의 파생일 뿐 — CRUD(저장/토글) 시 해당 잡을 remove 후 현재 행 기준 재등록한다.

### 2. 런타임 동적 스케줄(SchedulerRegistry) — @Cron 부팅 고정 탈피
`@nestjs/schedule` 의 `SchedulerRegistry` 동적 API(`addCronJob`/`deleteCronJob`·`addInterval`/`deleteInterval`·`addTimeout`/`deleteTimeout`)로 **런타임 add/remove** 한다(`ScheduleModule.forRoot()` 필수). 부팅 시 `jobs` 로드 → `is_active=true` 행만 등록.

`schedule_type → 등록`은 **분기(if/switch)가 아니라 전략 레지스트리**(§3.2·§3.10): `ScheduleType` 키 → `ScheduleStrategy`(register/unregister) 구현체 룩업. 매핑:
- `CRON` → `addCronJob(new CronJob(expr, fn))`
- `FIXED_RATE` → `addInterval`(고정 간격 ms)
- `FIXED_DELAY` → **자기 재예약 타임아웃**(Spring 개념·네이티브 부재 — 실행 완료 콜백에서 `addTimeout` 재등록·겹침 0)
- `INITIAL_DELAY` → `addTimeout`(1회 지연 후 1회)

새 스케줄 종류는 분기 추가가 아니라 전략 구현체 등록으로 늘린다.

### 3. @Schedulable 화이트리스트 — RCE 차단(비협상)
`jobs.service/method` 는 사용자 입력에 가까운 문자열이다 — 임의 provider·메서드를 호출하게 두면 **원격 코드 실행**이다. 따라서 **`@Schedulable()` 데코레이터가 달린 메서드만 화이트리스트**로 두고, `DiscoveryService`+`MetadataScanner` 로 부팅 시 `{service, method}→{instance, handle}` 를 수집한다. `jobs.service/method` 가 화이트리스트 안일 때만 등록·실행하고, 밖이면 거부한다(등록 스킵 + `last_result` 사유 / 수동 실행 400). `ModuleRef` 로 provider 를 찾아 `method(param)` 호출. **화이트리스트 밖 임의 호출 불가가 비협상.**

### 4. 화면 = 메뉴메타 기본 폼(신규 커스텀 화면 0) — (A) 시스템 엔티티 adopt
실측: `/data/:entity` 는 `entity_columns` 메타 화이트리스트로 동작(DB introspection 아님)하고, `seedDynamicEntities` 는 DDL 0 으로 기존 테이블을 제네릭 엔진에 편입(adopt)하는 선례다. 따라서 **코드 소유 `jobs` 테이블(TypeORM synchronize 생성) + 메타 adopt(DDL 0)** 로 기존 표준 그리드 화면 경로를 그대로 탄다.

- **(A) 채택**: jobs 를 시스템 엔티티로 adopt(entity_defs+entity_columns 메타·DDL 0) + `seedScreen` 메뉴/컬럼 메타. 신규 커스텀 화면 0·신규 컨트롤러 0.
- **(B) 폴백**: s1 스파이크에서 코드 소유 테이블에 제네릭 insert 가 표준 컬럼(id/domain_id/audit)을 못 채우면 전용 `/jobs` grid-계약 컨트롤러 + seedScreen. 화면 메타·와이어 형상은 (A)와 동일.

어느 쪽이든 `schedule_type`=commonCode 코드콤보(`SCHEDULE_TYPE` 그룹)·`is_active`=switch·▶=cell-action(수동 실행)·검색 3칸(Description/Service/Method). adopt 는 `seedDynamicEntities` 일반화 또는 `seedEntities` 에 `adopt`(DDL 건너뜀) 옵션을 더하는 작은 시드 경로(s1 확정).

### 5. opt-in JobModule·헥사고날
신규 `JobModule`(올린 호스트만 활성 — AuthModule·FileModule 선례). domain(순수·`scheduler.port`/`job-repository.port`)·application(use case·strategy·schedulable registry)·adapter(JobOrmEntity·TypeormJobRepository·`NestSchedulerAdapter`)로 3층. `SchedulerRegistry`·`cron`·`DiscoveryService` 는 adapter/application 에 가두고 `domain/` 은 프레임워크를 모른다.

### 6. 단일 인스턴스 가정(다중 인스턴스 락 보류)
스케줄러는 프로세스 전역 실행(요청 테넌트 없음 — 잡 행 `domain_id` 가 스코프). 우선 **단일 스케줄러 인스턴스 가정 + 운영 주석 명시**. PG advisory lock 분산 가드는 YAGNI 보류(다중 운영 요구 시 별도 결정). 잡 실행 시 `domain_id` 를 `RequestTenantContext` 에 바인딩(ALS run)해 테넌트 스코프 접근 보존.

## 대안과 기각 이유

- **코드 @Cron 하드코딩 유지**: 런타임 변경 불가·잡 가시성 0·메타 주도 정체성 위배. 이 기능의 동기 그 자체.
- **자체 setInterval 관리(의존성 0)**: cron 식 파싱·이름 충돌·라이프사이클을 직접 떠안음. `@nestjs/schedule` 이 표준으로 제공 — 재발명 거부(§3.20).
- **jobs.service/method 화이트리스트 없이 ModuleRef 직접 호출**: RCE. 비협상 거부.
- **schedule_type 분기(switch)**: §3.2 위반. 전략 레지스트리로.
- **전용 커스텀 화면 우선(B)**: 표준 그리드 재사용(A)이 가능하면 커스텀은 死코드·중복(§3.5). (A) 우선, (B)는 스파이크 폴백.
- **실행 이력 테이블**: 잡당 N행 로그는 과설계 — `last_result`+카운터 요약으로 충분(YAGNI). 필요 시 별도.
- **method 다형 인자(JSON)**: 단일 문자열 `method_param` 로 시작(YAGNI). 복합은 호출 메서드가 파싱.

## 계약 영향 (§8.3) — 전부 additive

신규 공개 표면(전부 순수 추가·기존 깨짐 0):
1. `@Schedulable` 데코레이터 + `ScheduleType`(exports).
2. `jobs` 메타 타입 + HTTP 형상(K1=A `/data/jobs` 재사용 / K1=B 신규 `/jobs`).
3. jobs 멱등 시드 + `SCHEDULE_TYPE` 공통코드 그룹.
4. `JobModule`(opt-in) + 새 의존성 `@nestjs/schedule`(+`cron`). `@nestjs/core`(DiscoveryService 등)는 기존 = 신규 의존성 0.
5. `seedScreen` 스케줄러 메뉴/컬럼 메타.

**비호환 변경 0** — opt-in 모듈이라 올리지 않은 호스트엔 영향 0. 기존 시드 헬퍼 5종·exports 맵·web 공개 컴포넌트·필드타입 레지스트리·기존 메타 타입 전부 불변.

**L2 후속(이번 범위 밖·통보만)**: L2 의 기존 `@Cron` 스케줄러를 이 jobs 레지스트리로 이전 가능 — 메서드에 `@Schedulable()` 를 달고 `jobs` 행을 등록하면 동작 동등. **이전 가이드**: ① `JobModule` 을 호스트에 import + `ScheduleModule.forRoot()` ② 기존 `@Cron` 메서드에서 `@Cron` 제거 후 `@Schedulable()` 부착 ③ `jobs` 시드로 service·method·schedule_type·sched_value·is_active 등록. L2 통보 발송은 사용자 지시 후(미발송 통보 묶음 합류).

## 의존성 추가(§3.20)
- **`@nestjs/schedule`(+`cron`)**: 표준 NestJS 동적 스케줄러. 런타임 add/remove(`SchedulerRegistry`)가 이 기능의 핵심이라 정당. L2 전체로 전파되나 opt-in 모듈이라 올린 호스트만 영향. `cron` 은 그 peer(`CronJob`).

## 구현 노트 (2026-06-21 — 설계 대비 정합·소소한 정제)

설계대로 구현했고, 다음 셋은 설계 의도 안에서 더 단순·안전한 길을 택한 정제다(전부 additive·계약 깨짐 0):

1. **호출 = ModuleRef 대신 DiscoveryService 수집 인스턴스 핸들 직접 호출.** `SchedulableRegistry` 가 부팅 시 이미 `{service,method}→{instance, methodName}` 를 들고 있으므로, 실행은 그 핸들을 직접 부른다(`instance[method](param)`). 화이트리스트(=@Schedulable 수집분)만 호출 가능하다는 RCE 경계는 그대로다 — ModuleRef 재조회가 불필요해 더 단순.
2. **저장→재동기화 후크 = 신규 `EntityWriteNotifier`(shared·PlatformModule 제공·export).** `/data/jobs` 저장은 `GenericDataService` 를 타는데, 거기 도메인별 후속 동작을 붙일 지점이 없었다. ActionRegistry 와 동형의 순수 등록형 알림기를 shared 에 두고(경계 규칙: 다른 모듈은 dynamic-entity 내부를 import 못 함), `GenericDataService` 가 쓰기 후 `notify(엔티티명)` 하면 JobBootstrap 이 'jobs' 리스너로 `SyncJobsUseCase.resync()` 한다. 리스너 없으면 무동작(타 엔티티 영향 0).
3. **adopt = 제네릭 `seedAdoptEntity(app, {entity, columns})` 헬퍼(platform-seed·공개 export).** `seedDynamicEntities`(terminology)의 편입 부분을 일반화 — 코드 소유 StandardOrmEntity 테이블을 DDL 0 으로 `/data` 경로에 올린다. `seedJobs` 가 이걸로 adopt + `seedScreen` 으로 화면을 시드한다. JobModule 은 dynamic-entity 내부를 import 하지 않는다(경계 보존).
4. **▶ 수동 실행 = web 내장 cell-action `job.run`(buttons.ts).** screen 레벨 `menu_buttons` 엔 `logic` 컬럼이 없어(detail 만 있음) custom 버튼으로 서버 액션을 못 가리킨다. 그래서 button 필드타입 컬럼(`gridEditor='button'`·`gridFormat='job.run:실행'`)이 행 식별자(잡 id)로 cell-action 을 부르고, 그 핸들러가 `POST /actions/job.run` 을 디스패치한다. 화이트리스트 밖/잡 없음은 서버가 400 으로 거부(가드 실증).

검증: build·단위 302(신규 schedule-strategy·job 패치 spec)·통합 279(신규 job.int-spec 11 — K1 adopt·등록/토글·화이트리스트 거부·수동 400·예외격리·FIXED_RATE 실주기)·depcruise(L2 0·dynamic-entity 경계 0)·dist 실재·demo:check(next build). 화면 시각 검증은 사용자(데모 fresh seed).

## 구현 노트 (2026-06-21 — 상태 컬럼 토글 버튼화 + cell-action 후 그리드 자동 갱신, I-60 해결)

데모 시각 검증에서 두 UX 결함이 드러나 후속 처리했다(전부 additive·계약 깨짐 0):

1. **상태 컬럼 = 맨 앞 [실행/중지] 토글 버튼.** is_active 를 체크박스(`gridEditor='boolean'`) 대신 새 내장 field type `toggle-action`(defs.tsx)으로 렌더한다 — 셀 값(boolean=is_active)이 곧 상태라 버튼 모양을 데이터 주도로 정한다(false→▶실행·true→■중지·분기 하드코딩 0). 동작 키는 `gridFormat`(액션키만 `job.toggle`), 대상은 행 식별자(`ctx.rowId`). 표시 전용(lock always)이라 인라인 편집·저장 대상이 아니고, 토글 효과는 서버 cell-action 이 만든다. 라벨은 messages 단일 출처(`grid.toggleAction`), 아이콘은 lucide(Play/Square), 색은 토큰(실행=text-primary·중지=text-destructive·작은 아이콘 버튼이라 §7.3 큰 솔리드 채움 금지 위반 아님). 클릭=서버액션 `job.toggle`(`ToggleJobUseCase`/`ToggleJobService`+`JobRepository.setActive` — id 로 읽어 is_active 반전 저장 → `SyncJobsUseCase.resync()` 로 등록/해제 즉시 반영·도메인 중립 메시지 "활성화됨"/"중지됨"·잡 없음 400). 실행 메서드를 부르지 않으므로 RunJobService 와 달리 테넌트 컨텍스트를 감지 않는다(jobs 는 엔진 전역 테이블). 기존 ▶ 수동실행 button 컬럼은 제거(토글이 활성 시작/정지를 겸함)했으나 백엔드 `job.run` 서버액션·RunJobService 는 유지(스케줄 발화가 사용·it 화이트리스트 거부 테스트 보존).
2. **cell-action 후 그리드 자동 갱신(I-60).** cell-action 핸들러는 전역(그리드 밖)이라 성공 후 재조회를 못 불렀다(▶실행·토글이 새로고침 전까지 화면 미반영). cell-actions.ts 에 모듈 스코프 refresh 브리지(`setCellGridRefresh`/`requestCellGridRefresh`)를 두고, 읽기 그리드 크롬(server-grid-controls.tsx)이 마운트 시 자기 `router.refresh` 를 등록·언마운트 시 해제한다(단일 읽기 그리드 가정·마스터 1개). `job.run`·`job.toggle` 둘 다 서버 액션 성공 후 `requestCellGridRefresh()` → 버튼(▶↔■)·ok_count·last_result 즉시 반영. ActionRegistry·EntityWriteNotifier 와 동형의 순수 등록형.

검증: build·단위 302·통합 281(job +2 — 토글 use-case is_active 반전+스케줄러 등록/해제 실증·토글 HTTP 200/없는 id 400)·depcruise·dist 실재·demo:check(next build). 토글 버튼+자동 갱신 시각 검증은 코디네이터 후속(§5.2).

## 결과
- 코드 `@Cron` 하드코딩 → DB 주도 동적 스케줄(SSOT=jobs). 운영 중 추가/중지/주기 변경이 행 편집으로.
- 화면은 표준 그리드 재사용(신규 커스텀 0·(A))·RCE 가드(@Schedulable 화이트리스트)·分기 0(전략 레지스트리).
- 死메타0: 토글·실행·재등록이 전부 런타임 실동작이어야 합격(§2).
- 구현은 `/next` s1~s5(스펙 §11).
