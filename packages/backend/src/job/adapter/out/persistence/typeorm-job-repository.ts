import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job, JobResultPatch } from '../../../domain/model/job';
import { JobRepository } from '../../../domain/port/out/job-repository.port';
import { JobOrmEntity } from './job.orm-entity';

/** ORM 행 → 도메인 Job — 어댑터 경계에서 형상을 도메인 모델로 옮긴다(도메인은 ORM 을 모른다). */
function toDomain(row: JobOrmEntity): Job {
  return {
    id: row.id,
    domainId: row.domainId,
    service: row.service,
    method: row.method,
    methodParam: row.methodParam,
    description: row.description,
    okCount: row.okCount,
    ngCount: row.ngCount,
    isActive: row.isActive,
    scheduleType: row.scheduleType,
    schedValue: row.schedValue,
    lastResult: row.lastResult,
  };
}

/**
 * 잡 저장소 포트의 TypeORM 구현 — jobs 테이블 접근을 한 곳에 가둔다(DB 단일화 §3.7).
 *
 * 역할: 스케줄러 엔진이 전 잡을 읽고(findAll — 프로세스 전역이라 테넌트로 좁히지 않는다), 실행이 단건을
 *       찾아(findById) 결과 패치만 부분 갱신한다(recordResult). 메인 DataSource 의 jobs 행을 다룬다.
 * 운영: jobs 는 코드 소유 테이블(dev synchronize 생성)이고, 화면 CRUD 는 /data/jobs(동적 store·테넌트
 *       스코프)로 따로 들어온다 — 이 저장소는 엔진 전용(전역 로드·결과 기록)이라 스코프하지 않는다.
 */
@Injectable()
export class TypeormJobRepository implements JobRepository {
  constructor(@InjectRepository(JobOrmEntity) private readonly repo: Repository<JobOrmEntity>) {}

  async findAll(): Promise<Job[]> {
    const rows = await this.repo.find();
    return rows.map(toDomain);
  }

  async findById(id: string): Promise<Job | null> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async setActive(id: string, isActive: boolean): Promise<void> {
    // 활성 컬럼만 부분 갱신한다 — 토글은 상태 변경이라 카운터·결과를 건드리지 않는다(updated_at 자동).
    await this.repo.update({ id }, { isActive });
  }

  async recordResult(id: string, patch: JobResultPatch): Promise<void> {
    // 변한 컬럼만 부분 갱신한다 — 카운터는 성공/실패일 때만, last_result 는 항상(updated_at 자동).
    await this.repo.update(
      { id },
      {
        ...(patch.okCount !== undefined ? { okCount: patch.okCount } : {}),
        ...(patch.ngCount !== undefined ? { ngCount: patch.ngCount } : {}),
        lastResult: patch.lastResult,
      },
    );
  }
}
