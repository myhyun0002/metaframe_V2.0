import { SetMetadata } from '@nestjs/common';

// @Public 마킹의 메타데이터 키 — 가드들이 Reflector 로 같은 키를 읽는다.
export const IS_PUBLIC_KEY = 'mf:isPublic';

/**
 * 인증 없이 접근을 허용하는 라우트 마킹 데코레이터 — AuthModule 의 전역 가드(인증·CSRF·권한)가
 * 이 마킹이 붙은 핸들러/컨트롤러를 전부 건너뛴다.
 *
 * 운영: L1 은 /auth/login·/auth/logout 에 붙인다. 소비 서비스(L2)도 자기 공개 라우트(헬스체크·웹훅 등)에
 *       붙여 점진 전환한다 — 가드 수정 없이 데코레이터 한 줄로 예외를 늘린다.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
