import { AccountLevel } from '../../../domain/model/account-level';

export const MANAGE_SUPER_ACCOUNTS_USE_CASE = Symbol('MANAGE_SUPER_ACCOUNTS_USE_CASE');

/** super 전역 계정 목록의 한 행 — 어느 도메인 소속인지(domainId)와 권한레벨을 함께 본다(자격 해시 비노출). */
export interface SuperAccountView {
  id: string;
  loginId: string;
  name: string;
  status: string;
  domainId: number;
  level: AccountLevel;
}

/**
 * 플랫폼 운영자(super) 영역의 계정 운영 입력 포트 — super 영역 HTTP(SuperController)가 호출한다.
 *
 * 역할: super 만 할 수 있는 cross-domain·escalation 작업을 담는다 — ① 전 도메인 계정을 한눈에 보기
 *       ② 계정의 권한레벨(플래그) 변경 ③ 계정의 소속 도메인 이동. 모두 super 독점(접근 계층 토큰이라 위임 불가)이고,
 *       현재 활성 도메인 안에서만 적용된다(타 도메인 계정은 전환 후에야 바꾼다 — 격리 단일 경로).
 * 운영: 클래스 진입은 @RequireSuper 가 막는다(컨트롤러). 자기 자신 강등·자기 이동은 막혀 super 가 스스로 잠기지 않는다.
 */
export interface ManageSuperAccountsUseCase {
  /** 전 도메인 계정 목록(domainFilter 주면 그 도메인만) — id/loginId 순. */
  listAllAccounts(domainFilter?: number): Promise<SuperAccountView[]>;
  /** 계정 권한레벨 변경 — 활성 도메인의 계정만(없으면 404)·자기 자신 강등 금지(400). */
  setAccountLevel(targetUserId: string, level: AccountLevel): Promise<void>;
  /**
   * 계정 소속 도메인 이동 — 활성 도메인의 계정만(없으면 404)·자기 자신 이동 금지(400)·대상 도메인에 같은
   * 아이디가 있으면 거부(409). 옮기면 이전 도메인의 역할 배정은 모두 끊긴다(역할은 도메인 종속).
   */
  moveAccountToDomain(targetUserId: string, targetDomainId: number): Promise<void>;
}
