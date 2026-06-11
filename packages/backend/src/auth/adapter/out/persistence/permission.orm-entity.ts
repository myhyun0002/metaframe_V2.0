import { Column, Entity, Index } from 'typeorm';
import { StandardOrmEntity } from '../../../../shared/persistence/standard-orm-entity';

/**
 * permissions 테이블에 매핑되는 TypeORM 엔티티 — 세부 권한 1건의 DB 표현.
 *
 * 무엇: 버튼/액션 단위 허용을 가르는 권한 키 하나(관례 '자원:동작' — 예 'entity:manage'). 키 형식은
 *       강제하지 않는다(자유 키 — 메타 주도). row_scope 가 있으면 행 수준 제한까지 가진다.
 * 운영: 시드나 관리 화면이 등록하고, role_permissions 로 역할에 묶여 grants 로 로드된다.
 *       menu_buttons.auth·ActionHandler.requiredPermission 이 이 키를 가리킨다 — 행이 없으면
 *       그 키를 요구하는 버튼/액션은 누구도 통과하지 못한다(admin 시드는 전 권한 부여).
 *       (domain_id, key) 유일.
 */
@Entity('permissions')
@Index(['domainId', 'key'], { unique: true })
export class PermissionOrmEntity extends StandardOrmEntity {
  // 권한 키(테넌트 내 유일) — 버튼 auth·액션 requiredPermission 이 가리키는 값.
  @Column({ name: 'key', type: 'varchar' })
  key!: string;

  // 권한 표시 이름(관리 화면용).
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 행 수준 제한 키 — null=전체 행, 'own'=내가 만든 행만, 그 외=RowScopeContributor 레지스트리 룩업.
  @Column({ name: 'row_scope', type: 'varchar', nullable: true })
  rowScope!: string | null;

  // 권한 설명(관리 화면 표시용). 없으면 null.
  @Column({ name: 'description', type: 'varchar', nullable: true })
  description!: string | null;
}
