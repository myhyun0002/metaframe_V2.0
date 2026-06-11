import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, LessThan, Repository } from 'typeorm';
import { FileRecord } from '../../../domain/model/file-record';
import { FileStore } from '../../../application/port/out/file-store';
import { FileOrmEntity } from './file.orm-entity';

/** files 행 → 도메인 FileRecord(영속 형상을 도메인 값으로 복원). */
function toRecord(entity: FileOrmEntity): FileRecord {
  return {
    id: entity.id,
    domainId: entity.domainId,
    originalName: entity.originalName,
    mime: entity.mime,
    sizeBytes: entity.sizeBytes,
    storageKey: entity.storageKey,
    status: entity.status,
  };
}

/**
 * FileStore 포트의 TypeORM(Postgres) 아웃바운드 어댑터 — files 원장의 모든 DB 접근이 도는 유일한 통로.
 *
 * 역할: 업로드 insert(temp)·테넌트 스코프 조회/삭제·참조 커밋(트랜잭션 합류)·고아 조회/삭제를 담당한다.
 * 운영: commit 은 행 저장 트랜잭션의 외부 manager 로 raw UPDATE 를 돌린다 — 동적 엔티티 저장소의 전용
 *       DataSource(files 미등록)에서도 같은 커넥션·트랜잭션으로 합류하기 위해서다(같은 PG DB).
 */
@Injectable()
export class TypeOrmFileStore implements FileStore {
  constructor(
    @InjectRepository(FileOrmEntity)
    private readonly repository: Repository<FileOrmEntity>,
  ) {}

  async insertTemp(record: FileRecord & { creatorId: string | null }): Promise<void> {
    await this.repository.insert({
      id: record.id,
      domainId: record.domainId,
      creatorId: record.creatorId,
      updaterId: record.creatorId,
      originalName: record.originalName,
      mime: record.mime,
      sizeBytes: record.sizeBytes,
      storageKey: record.storageKey,
      status: record.status,
    });
  }

  async findInDomain(id: string, domainId: number): Promise<FileRecord | null> {
    const entity = await this.repository.findOne({ where: { id, domainId } });
    return entity ? toRecord(entity) : null;
  }

  async deleteInDomain(id: string, domainId: number): Promise<void> {
    await this.repository.delete({ id, domainId });
  }

  async commit(fileIds: string[], domainId: number, manager: EntityManager): Promise<void> {
    if (fileIds.length === 0) return;
    // raw UPDATE — 전달된 manager 의 DataSource 에 files 엔티티가 없을 수 있어(동적 전용 풀) 테이블을
    // 직접 친다. 같은 커넥션·트랜잭션이라 롤백 시 함께 되돌아간다. 멱등(committed 재커밋=같은 결과).
    await manager.query(
      `UPDATE "files" SET status = 'committed', updated_at = now()
        WHERE id = ANY($1::uuid[]) AND domain_id = $2`,
      [fileIds, domainId],
    );
  }

  async findOrphans(ttlSeconds: number): Promise<FileRecord[]> {
    // 업로드 후 TTL 이 지난 temp 만 — committed 는 절대 포함하지 않는다(전 테넌트 대상·도메인 무관).
    const cutoff = new Date(Date.now() - ttlSeconds * 1000);
    const entities = await this.repository.find({
      where: { status: 'temp', createdAt: LessThan(cutoff) },
    });
    return entities.map(toRecord);
  }

  async deleteById(id: string): Promise<void> {
    await this.repository.delete({ id });
  }
}
