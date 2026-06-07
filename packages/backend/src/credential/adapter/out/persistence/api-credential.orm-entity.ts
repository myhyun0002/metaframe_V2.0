import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { CredentialMeta } from '../../../domain/model/credential';
import { BaseOrmEntity } from '../../../../shared/persistence/base-orm-entity';

/**
 * api_credential 테이블에 매핑되는 TypeORM 엔티티 — API 키 자격증명 1건의 DB 표현.
 *
 * 역할: 외부 서비스(네이버 검색광고 등) 인증값을 DB 행으로 저장/복원한다.
 * 키: PK 는 surrogate id(uuid·DB default) — 자연키 (provider, name) 유일성은 unique 인덱스가 보장한다.
 *     제공자별 키 종류 하나당 한 행이라는 의미는 그대로다.
 * value 는 평문 저장(로컬 dev). 사용자가 직접 INSERT 로 키를 넣고(id 는 생략 — DB 가 채운다)
 * 앱은 읽기만 한다.
 */
@Entity('api_credential')
@Index(['provider', 'name'], { unique: true })
export class ApiCredentialOrmEntity extends BaseOrmEntity {
  // 행 식별자(uuid PK). 쓰기 경로가 사용자 수동 INSERT 뿐이라 DB default(gen_random_uuid)가 채운다.
  @PrimaryColumn({ name: 'id', type: 'uuid', default: () => 'gen_random_uuid()' })
  id!: string;

  // 외부 서비스 식별자(예: naver_searchad). name 과 함께 자연키(unique).
  @Column({ name: 'provider', type: 'varchar' })
  provider!: string;

  // 같은 제공자 안에서 키 종류 구분(예: access_license·secret_key·customer_id). provider 와 함께 자연키.
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 실제 키 값(민감정보). 앱이 런타임에만 읽고 로그·출력에 절대 노출하지 않는다.
  @Column({ name: 'value', type: 'varchar' })
  value!: string;

  // 키에 딸린 부가정보(만료·메모 등). 없으면 null.
  @Column({ name: 'meta', type: 'jsonb', nullable: true })
  meta!: CredentialMeta | null;

  // 사용 가능 여부. false 면 조회 시 없는 것으로 취급해 키를 폐기/교체할 때 끈다.
  @Column({ name: 'active', type: 'boolean', default: true })
  active!: boolean;
}
