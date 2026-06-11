import { Column, Entity, Index } from 'typeorm';
import { StandardOrmEntity } from '../../../../shared/persistence/standard-orm-entity';

/**
 * role_permissions 테이블에 매핑되는 TypeORM 엔티티 — 역할↔권한 연결 1건의 DB 표현.
 *
 * 무엇: "이 역할은 이 권한을 가진다"는 다대다 연결 한 줄(FK 없는 ID 참조).
 * 운영: 시드(admin 전 권한)나 관리 화면이 채우고, grants 로딩이 역할의 권한 목록을 이 테이블로 푼다.
 *       행을 더하고 지우는 즉시 grants 캐시가 무효화돼 다음 요청부터 반영된다.
 *       (role_id, permission_id) 유일 — 같은 연결이 중복으로 쌓이지 않는다.
 */
@Entity('role_permissions')
@Index(['roleId', 'permissionId'], { unique: true })
export class RolePermissionOrmEntity extends StandardOrmEntity {
  // 역할(roles.id) ID 참조.
  @Column({ name: 'role_id', type: 'uuid' })
  roleId!: string;

  // 권한(permissions.id) ID 참조.
  @Column({ name: 'permission_id', type: 'uuid' })
  permissionId!: string;
}
