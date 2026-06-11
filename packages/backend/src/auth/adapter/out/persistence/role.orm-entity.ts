import { Column, Entity, Index } from 'typeorm';
import { StandardOrmEntity } from '../../../../shared/persistence/standard-orm-entity';

/**
 * roles 테이블에 매핑되는 TypeORM 엔티티 — 역할(권한 묶음) 1건의 DB 표현.
 *
 * 무엇: 사용자에게 부여하는 역할 하나(예 'admin'). 메뉴/화면 접근(menus.authority)은 역할 이름으로,
 *       세부 동작(permissions)은 role_permissions 연결로 가른다.
 * 운영: 시드(seedAuthAdmin)가 'admin' 역할을 보장하고, 운영자는 역할을 추가해 user_roles 로 사용자에게
 *       단다. 역할이 없으면 그 사용자는 아무 메뉴도 못 본다(authority 지정 메뉴 기준).
 *       (domain_id, name) 유일 — 테넌트 안에서 역할 이름이 겹치지 않는다.
 */
@Entity('roles')
@Index(['domainId', 'name'], { unique: true })
export class RoleOrmEntity extends StandardOrmEntity {
  // 역할 이름(테넌트 내 유일) — menus.authority 배열이 이 이름을 가리킨다.
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 역할 설명(관리 화면 표시용). 없으면 null.
  @Column({ name: 'description', type: 'varchar', nullable: true })
  description!: string | null;
}
