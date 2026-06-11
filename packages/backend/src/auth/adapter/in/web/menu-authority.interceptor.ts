import { CallHandler, ExecutionContext, Inject, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { CURRENT_PRINCIPAL, CurrentPrincipal } from '../../../../shared/auth/current-principal';
import { filterTreeByAuthority } from '../../../domain/model/grants';
import { AUTHORIZATION, Authorization } from '../../../application/port/in/authorization.use-case';
import { AuthRequest } from './auth-session';

/** 거름에 필요한 최소 형상 — 메뉴 트리 노드를 구조 타입으로만 본다(platform 내부 비결합). */
interface AuthorityNode {
  authority: string[] | null;
  children: AuthorityNode[];
}

/**
 * 메뉴 권한 인터셉터 — 메뉴 트리 응답(GET /menus)을 요청자의 역할로 걸러 권한 밖 메뉴를 숨긴다(계층 ①).
 *
 * 역할: 트리 캐시는 역할 무관 전체본을 유지하고(역할별 캐시 키 폭발 방지), 응답 직전에만 거른다 —
 *       menus.authority(역할 이름 목록·null=무제한)가 곧 노출 권위다. 거름 규칙은 도메인 순수 함수.
 * 운영: AuthModule 을 켠 호스트에서만 동작한다(전역 인터셉터·opt-in). 빌더의 전체 트리(all=1)도 같은
 *       규칙으로 걸러진다 — 권한 밖 메뉴는 빌더에서도 안 보인다.
 */
@Injectable()
export class MenuAuthorityInterceptor implements NestInterceptor {
  constructor(
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const path = (request.originalUrl ?? request.url).split('?')[0];
    const principal = this.principals.get();
    // 메뉴 트리 응답이 아니거나 익명(공개 라우트 흐름)이면 손대지 않는다.
    if (request.method !== 'GET' || path !== '/menus' || !principal) return next.handle();

    return next.handle().pipe(
      mergeMap(async (tree) => {
        const grants = await this.authorization.grantsOf(principal);
        return filterTreeByAuthority(tree as AuthorityNode[], grants, principal);
      }),
    );
  }
}
