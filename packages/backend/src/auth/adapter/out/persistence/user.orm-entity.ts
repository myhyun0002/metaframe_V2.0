import { Column, Entity, Index } from 'typeorm';
import { StandardOrmEntity } from '../../../../shared/persistence/standard-orm-entity';

/**
 * users 테이블에 매핑되는 TypeORM 엔티티 — 로그인 계정 1건의 DB 표현.
 *
 * 무엇: 이 사이트에 로그인할 수 있는 사용자 계정 한 명의 정의(자격·상태·잠금 카운터).
 * 운영: 시드(seedAuthAdmin)나 계정 관리 화면이 채우고, 로그인 전략이 (domain_id, login_id)로 찾아
 *       비밀번호를 검증한다. 연속 실패·잠금 상태가 이 행에 쌓이고 성공 시 리셋된다.
 *       행이 없으면 그 아이디는 로그인 불가다. (domain_id, login_id) 유일 — 테넌트 안에서 아이디가 겹치지 않는다.
 */
@Entity('users')
@Index(['domainId', 'loginId'], { unique: true })
export class UserOrmEntity extends StandardOrmEntity {
  // 로그인 식별자(테넌트 내 유일) — 사용자가 로그인 폼에 입력하는 아이디.
  @Column({ name: 'login_id', type: 'varchar' })
  loginId!: string;

  // 표시 이름 — 셸 계정 메뉴·감사 표기에 보이는 이름.
  @Column({ name: 'name', type: 'varchar' })
  name!: string;

  // 플랫폼 운영자(super) 여부 — true 면 도메인 cross-domain 관리와 활성 도메인 전환이 허용된다.
  // ★super 도 데이터는 활성 도메인으로 스코프된다(격리 우회 아님) — 전환만 할 뿐 단일 경로는 그대로다.
  @Column({ name: 'is_super', type: 'boolean', default: false })
  isSuper!: boolean;

  // 도메인 운영자(admin) 여부 — true 면 자기 도메인의 계정/역할/권한 관리 영역에 진입한다(위임 경계 안).
  @Column({ name: 'is_admin', type: 'boolean', default: false })
  isAdmin!: boolean;

  // argon2id 비밀번호 해시. null = 외부 전략(SSO) 전용 계정 — 로컬 비밀번호 로그인이 불가하다.
  @Column({ name: 'password_hash', type: 'text', nullable: true })
  passwordHash!: string | null;

  // 계정 상태 — 'active'(정상)·'disabled'(로그인 거부). 운영자가 계정을 끄는 스위치.
  @Column({ name: 'status', type: 'varchar', default: 'active' })
  status!: string;

  // 연속 로그인 실패 횟수 — 임계 도달 시 잠금이 걸리고, 성공하면 0 으로 리셋된다.
  @Column({ name: 'failed_login_count', type: 'int', default: 0 })
  failedLoginCount!: number;

  // 잠금 해제 시각(UTC) — 이 시각 전 로그인은 423 거부, 지나면 자동 해제. null = 잠금 없음.
  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil!: Date | null;

  // 최근 로그인 성공 시각(UTC) — 운영 가시성(휴면 계정 파악)용. null = 한 번도 로그인 안 함.
  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;
}
