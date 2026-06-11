import { SetMetadata } from '@nestjs/common';

// super/admin 계정 플래그를 요구하는 라우트 마킹의 메타데이터 키 — AuthorizationGuard 가 Reflector 로 읽는다.
export const REQUIRE_SUPER_KEY = 'mf:requireSuper';
export const REQUIRE_ADMIN_KEY = 'mf:requireAdmin';

/**
 * 플랫폼 운영자(is_super) 전용 라우트 마킹 — super 영역(도메인 CRUD·admin 지정·활성 전환)에 붙인다.
 * AuthorizationGuard 가 principal.isSuper 를 검사해 아니면 403 으로 막는다(분기 0 — @Public 과 동형 메타 주도).
 */
export const RequireSuper = () => SetMetadata(REQUIRE_SUPER_KEY, true);

/**
 * 도메인 운영자(is_admin) 전용 라우트 마킹 — admin 영역(자기 도메인 계정/역할/권한 관리)에 붙인다.
 * AuthorizationGuard 가 principal.isAdmin 을 검사해 아니면 403 으로 막는다.
 */
export const RequireAdmin = () => SetMetadata(REQUIRE_ADMIN_KEY, true);
