/**
 * 인증 도메인의 계정·역할·권한 순수 표현 — 영속/프레임워크 무지의 평문 타입.
 *
 * 무엇: users/roles/permissions 행을 도메인 코드(로그인 전략·권한 서비스·시드)가 다루는 형태로 나타낸다.
 * 운영: 어댑터(TypeORM 저장소)가 ORM 행을 이 타입으로 복원해 돌려준다. 테넌트(domainId)·감사 컬럼은
 *       영속 전용이라 여기 없다 — 도메인은 "현재 테넌트 안"을 전제로 동작한다.
 */

/** 로그인 계정 한 명 — 자격(해시)·상태·잠금 카운터까지 로그인 판정에 필요한 전부. */
export interface UserAccount {
  // 행 식별자(users.id) — 세션·creator_id 가 가리키는 값.
  id: string;
  // 로그인 아이디(테넌트 내 유일).
  loginId: string;
  // 표시 이름.
  name: string;
  // 플랫폼 운영자(super) 여부 — 도메인 cross-domain 관리·활성 도메인 전환 허용(데이터 격리는 그대로).
  isSuper: boolean;
  // 도메인 운영자(admin) 여부 — 자기 도메인 계정/역할/권한 관리 영역 진입(위임 경계 안).
  isAdmin: boolean;
  // argon2id 해시. null = 외부 전략(SSO) 전용 계정(로컬 비밀번호 로그인 불가).
  passwordHash: string | null;
  // 'active' | 'disabled' — disabled 는 로그인 거부.
  status: string;
  // 연속 로그인 실패 횟수.
  failedLoginCount: number;
  // 잠금 해제 시각(UTC). null = 잠금 없음.
  lockedUntil: Date | null;
  // 최근 로그인 성공 시각(UTC). null = 기록 없음.
  lastLoginAt: Date | null;
}

/** 역할 한 건 — menus.authority 가 name 을 가리킨다. */
export interface Role {
  id: string;
  name: string;
  description: string | null;
}

/** 권한 한 건 — 버튼 auth·액션 requiredPermission 이 key 를 가리키고, rowScope 가 행 수준 제한을 가른다. */
export interface Permission {
  id: string;
  key: string;
  name: string;
  // 행 수준 제한 키 — null=전체 행, 'own'=내 행만, 그 외=RowScopeContributor 레지스트리 룩업.
  rowScope: string | null;
  description: string | null;
}
