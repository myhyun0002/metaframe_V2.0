import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseOrmEntity } from '../../../../shared/persistence/base-orm-entity';
import { bigintNumberTransformer } from '../../../../shared/persistence/bigint-number.transformer';

/**
 * terminologies 테이블에 매핑되는 TypeORM 엔티티 — 용어 레지스트리 1행의 DB 표현.
 *
 * 무엇: (domain_id, category, name, locale) 자연키로 식별되는 표시 라벨 한 건. 메뉴·컬럼·버튼의 inline
 *       라벨을 떼어내 한 곳에서 관리하는 단위(예: label.brandName/ko-KR → '브랜드').
 * 운영: 메타 엔드포인트가 캐시 미스 때 한 locale 전체를 읽어 라벨 해석 맵을 만든다. 빌더가 라벨을 입력하면
 *       자연키 기준 upsert 로 저장된다. PK 는 surrogate id(uuid) — 제네릭 엔진(/data)의 단일 id_field
 *       전제를 맞추기 위한 것으로, 자연키 유일성은 unique 인덱스가 그대로 보장한다.
 */
@Entity('terminologies')
@Index(['domainId', 'category', 'name', 'locale'], { unique: true })
export class TerminologyOrmEntity extends BaseOrmEntity {
  // 행 식별자(uuid PK). 앱이 생성해 넣는다 — 제네릭 단건/bulk 가 이 값으로 행을 찾는다.
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;

  // 소속 테넌트(domains.id) ID 참조. 자연키 일부 — 같은 용어 키도 테넌트별로 다른 행.
  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  // 키 앞부분 — 무엇의 라벨인지('menu'|'label'|'button', 향후 확장). 자연키 일부.
  @Column({ name: 'category', type: 'varchar' })
  category!: string;

  // 키 뒷부분 — 메뉴/버튼 name 또는 컬럼 필드명. 자연키 일부.
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 표시 언어(기본 ko-KR). 자연키 일부 — 같은 키라도 언어별로 다른 행.
  @Column({ name: 'locale', type: 'varchar' })
  locale!: string;

  // 사람이 보는 표시 라벨.
  @Column({ name: 'value', type: 'varchar' })
  value!: string;
}
