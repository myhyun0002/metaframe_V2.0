import { Column, Entity, PrimaryColumn } from 'typeorm';
import { BaseOrmEntity } from '../../../../shared/persistence/base-orm-entity';
import { bigintNumberTransformer } from '../../../../shared/persistence/bigint-number.transformer';

/**
 * domains 테이블에 매핑되는 TypeORM 엔티티 — 테넌트(사이트) 1건의 DB 표현.
 *
 * 무엇: 멀티테넌트의 루트 행. 모든 platform 메타 행이 domain_id 로 이 행을 ID 참조한다(FK 없음).
 * 운영: 부팅 시 기본 테넌트 1행이 보장되고(없으면 생성 — StaticTenantContext), 지금은 그 1행만 쓰인다.
 *       새 사이트(테넌트)를 올릴 때 행을 추가한다.
 */
@Entity('domains')
export class DomainOrmEntity extends BaseOrmEntity {
  // 행 식별자(bigint 자동증가 PK, DB 생성). 전 메타 테이블의 domain_id 가 가리키는 값.
  @PrimaryColumn({ name: 'id', type: 'bigint', generated: 'increment', transformer: bigintNumberTransformer })
  id!: number;

  // 테넌트 식별 이름(유일). 기본 테넌트는 DEFAULT_DOMAIN_NAME 으로 식별한다.
  @Column({ name: 'name', type: 'varchar', unique: true })
  name!: string;

  // 설명(관리용 메모). 없으면 null.
  @Column({ name: 'description', type: 'varchar', nullable: true })
  description!: string | null;
}
