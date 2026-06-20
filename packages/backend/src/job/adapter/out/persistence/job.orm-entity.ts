import { Column, Entity, Unique } from 'typeorm';
import { StandardOrmEntity } from '../../../../shared/persistence/standard-orm-entity';
import { bigintNumberTransformer } from '../../../../shared/persistence/bigint-number.transformer';

/**
 * jobs 테이블에 매핑되는 TypeORM 엔티티 — 주기 작업 1건의 DB 표현(스케줄의 단일 원천 SSOT).
 *
 * 무엇: 어느 service 의 어떤 method 를 어느 주기(schedule_type·sched_value)로 실행할지, 켜져 있는지
 *       (is_active), 지금까지 몇 번 성공/실패했는지(ok_count/ng_count), 최근 결과(last_result)를 담는다.
 *       표준 컬럼(id uuid·domain_id·creator/updater·타임스탬프)은 StandardOrmEntity 가 준다.
 * 운영: 부팅 시 엔진이 is_active=true 행을 읽어 스케줄러에 등록하고, 화면에서 행을 저장/토글하면
 *       엔진이 레지스트리를 재동기화한다(jobs 가 SSOT·레지스트리는 파생). 코드 소유 테이블이라
 *       dev synchronize 가 생성하고, 메타 adopt(DDL 0)로 /data/jobs 표준 그리드 경로를 그대로 탄다.
 *       단일 스케줄러 인스턴스를 가정한다 — 다중 인스턴스면 같은 잡이 중복 실행될 수 있다(분산 락 미도입).
 */
@Entity('jobs')
@Unique('uq_jobs_domain_service_method', ['domainId', 'service', 'method'])
export class JobOrmEntity extends StandardOrmEntity {
  // 호출 대상 provider 키(@Schedulable service 키). 화이트리스트 판정·실행 대상 식별에 쓴다.
  @Column({ name: 'service', type: 'varchar', length: 255 })
  service!: string;

  // 호출 메서드명(@Schedulable method 키).
  @Column({ name: 'method', type: 'varchar', length: 255 })
  method!: string;

  // 메서드 단일 문자열 인자(없으면 null) — 호출 메서드가 해석한다.
  @Column({ name: 'method_param', type: 'varchar', length: 255, nullable: true })
  methodParam!: string | null;

  // 사람이 읽는 설명(없으면 null) — 화면 목록·검색 대상.
  @Column({ name: 'description', type: 'varchar', length: 255, nullable: true })
  description!: string | null;

  // 성공 누적 횟수. bigint 라 드라이버 string 을 number 로 정규화한다.
  @Column({ name: 'ok_count', type: 'bigint', default: 0, transformer: bigintNumberTransformer })
  okCount!: number;

  // 실패 누적 횟수.
  @Column({ name: 'ng_count', type: 'bigint', default: 0, transformer: bigintNumberTransformer })
  ngCount!: number;

  // true 인 잡만 스케줄러에 등록된다(기본 false — 새 잡은 명시적으로 켤 때까지 안 돈다).
  @Column({ name: 'is_active', type: 'boolean', default: false })
  isActive!: boolean;

  // 주기 종류(ScheduleType 문자열) — 등록 전략을 고르는 키(공통코드 SCHEDULE_TYPE 코드값).
  @Column({ name: 'schedule_type', type: 'varchar', length: 255 })
  scheduleType!: string;

  // 주기 값 — CRON 이면 cron 식, 나머지는 ms.
  @Column({ name: 'sched_value', type: 'varchar', length: 255 })
  schedValue!: string;

  // 최근 실행 결과 요약(성공/실패/스킵 + UTC 시각). 없으면 null(아직 안 돈 잡).
  @Column({ name: 'last_result', type: 'varchar', length: 255, nullable: true })
  lastResult!: string | null;
}
