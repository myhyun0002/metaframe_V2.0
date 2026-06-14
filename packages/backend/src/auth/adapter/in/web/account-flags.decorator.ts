import { SetMetadata } from '@nestjs/common';
import { CrudAction } from '../../../domain/model/crud-permission';

// super 계정 플래그를 요구하는 라우트 마킹의 메타데이터 키 — AuthorizationGuard 가 Reflector 로 읽는다.
export const REQUIRE_SUPER_KEY = 'mf:requireSuper';
// 엔드포인트별 CRUD 권한 키를 요구하는 라우트 마킹의 메타데이터 키 — 운영 라우트 게이트.
export const REQUIRE_PERMISSION_KEY = 'mf:requirePermission';

/** @RequirePermission 이 라우트에 심는 메타 — base(화면 권한 베이스)·action(CRUD 동작). */
export interface RequirePermissionMeta {
  base: string;
  action: CrudAction;
}

/**
 * 플랫폼 운영자(is_super) 전용 라우트 마킹 — super 영역(도메인 CRUD·admin 지정·활성 전환)에 붙인다.
 * AuthorizationGuard 가 principal.isSuper 를 검사해 아니면 403 으로 막는다(분기 0 — @Public 과 동형 메타 주도).
 */
export const RequireSuper = () => SetMetadata(REQUIRE_SUPER_KEY, true);

/**
 * 운영 라우트에 그 엔드포인트가 요구하는 CRUD 권한 키(`{base}:{action}`)를 마킹한다 — 메서드 또는 클래스 레벨.
 * AuthorizationGuard 가 그 키를 grants 로 검사해(super 는 단락 통과) 없으면 403 으로 막는다. always-enforce —
 * 마킹된 라우트는 키 보유자(또는 super)만 통과하므로, 데코를 빠뜨린 운영 메서드는 인증만으로 열리는 구멍이 된다.
 */
export const RequirePermission = (base: string, action: CrudAction) =>
  SetMetadata(REQUIRE_PERMISSION_KEY, { base, action } satisfies RequirePermissionMeta);
