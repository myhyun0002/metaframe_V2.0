import { Column, Entity, Index } from 'typeorm';
import { StandardOrmEntity } from '../../../../shared/persistence/standard-orm-entity';

/**
 * user_roles 테이블에 매핑되는 TypeORM 엔티티 — 사용자↔역할 연결 1건의 DB 표현.
 *
 * 무엇: "이 사용자는 이 역할을 가진다"는 다대다 연결 한 줄(FK 없는 ID 참조).
 * 운영: 시드(초기 관리자→admin)나 관리 화면이 채우고, grants 로딩이 사용자의 역할 목록을 이 테이블로
 *       푼다. 행을 더하고 지우는 즉시 grants 캐시가 무효화돼 다음 요청부터 반영된다.
 *       (user_id, role_id) 유일 — 같은 연결이 중복으로 쌓이지 않는다.
 */
@Entity('user_roles')
@Index(['userId', 'roleId'], { unique: true })
export class UserRoleOrmEntity extends StandardOrmEntity {
  // 사용자(users.id) ID 참조.
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  // 역할(roles.id) ID 참조.
  @Column({ name: 'role_id', type: 'uuid' })
  roleId!: string;
}
