import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DomainRecord, DomainRegistry } from '../../../domain/port/out/domain-registry';
import { DomainOrmEntity } from './domain.orm-entity';

/** domains 행 → 레코드 — 표시·전환에 필요한 필드만. */
function toRecord(orm: DomainOrmEntity): DomainRecord {
  return { id: orm.id, name: orm.name, description: orm.description };
}

/**
 * 도메인 레지스트리 포트의 TypeORM(Postgres) 구현 — domains 테이블 접근의 유일 지점.
 *
 * 역할: 테넌트 레지스트리(domains)를 cross-domain 으로 열거/조회/추가한다(이 테이블만 테넌트 스코프가 아니다).
 * 운영: super 영역 유스케이스가 부른다. id 는 DB 자동증가(bigint)가 채운다.
 */
@Injectable()
export class TypeOrmDomainRepository implements DomainRegistry {
  constructor(
    @InjectRepository(DomainOrmEntity) private readonly domains: Repository<DomainOrmEntity>,
  ) {}

  async listAll(): Promise<DomainRecord[]> {
    const rows = await this.domains.find({ order: { id: 'ASC' } });
    return rows.map(toRecord);
  }

  async findByName(name: string): Promise<DomainRecord | null> {
    const row = await this.domains.findOne({ where: { name } });
    return row ? toRecord(row) : null;
  }

  async insert(name: string, description: string | null): Promise<DomainRecord> {
    const saved = await this.domains.save({ name, description });
    return toRecord(saved);
  }

  async update(id: number, name: string, description: string | null): Promise<DomainRecord | null> {
    // 지정 컬럼만 UPDATE(없는 id 면 affected 0) — save({id}) 의 우발 upsert insert 를 피한다.
    await this.domains.update({ id }, { name, description });
    const row = await this.domains.findOne({ where: { id } });
    return row ? toRecord(row) : null;
  }

  async delete(id: number): Promise<void> {
    await this.domains.delete({ id });
  }

  async existsById(id: number): Promise<boolean> {
    return (await this.domains.count({ where: { id } })) > 0;
  }
}
