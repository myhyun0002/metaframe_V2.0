import { Inject, Injectable, Logger } from '@nestjs/common';
import { TENANT_CONTEXT, TenantContext } from '../../../shared/tenant/tenant-context';
import { Scope } from '../../../shared/query/query-spec';
import { ExposedQueryPage, exposedRawToJoinSpec } from '../domain/model/exposed-query';
import { ExposedQueryRegistry } from '../exposed-query-registry';
import { RunExposedQueryUseCase } from './port/in/run-exposed-query.use-case';

/**
 * 노출 쿼리 실행 유스케이스 — 등록된 (조인) 쿼리에 사용자 입력(검색·정렬·페이징)을 얹어 한 페이지를 조회한다.
 *
 * 역할: 레지스트리에서 이름으로 디스크립터를 찾고(미등록=null→404), 현재 테넌트 스코프로 factory 가
 *       타입드 join 쿼리(구조)를 만들게 한 뒤, raw 파라미터를 디스크립터 화이트리스트로 alias 한정
 *       JoinQuerySpec 으로 바꿔(분기 0·순수 변환) 빌더의 pageWith 로 실행기에 위임한다. 새 엔진 0 —
 *       기존 queryJoinPage 실행기·grid-to-spec 검색/정렬/페이징을 그대로 재사용한다.
 * 운영: 읽기 전용. 테넌트 격리는 스코프(domain_id)를 본 테이블 where 와 각 join ON 에 병합해 같은
 *       테넌트 행만 매칭한다 — 스코프 키는 join 하는 모든 테이블의 컬럼이어야 한다(domain_id 전제).
 */
@Injectable()
export class RunExposedQueryService implements RunExposedQueryUseCase {
  private readonly logger = new Logger(RunExposedQueryService.name);

  constructor(
    private readonly registry: ExposedQueryRegistry,
    @Inject(TENANT_CONTEXT) private readonly tenant: TenantContext,
  ) {}

  async run(name: string, raw: Record<string, string>): Promise<ExposedQueryPage | null> {
    const exposed = this.registry.find(name);
    if (!exposed) return null;
    // 테넌트 격리 스코프 — 본 테이블과 조인 대상이 공유하는 domain_id 로 같은 테넌트만 매칭한다.
    const scope: Scope = { domain_id: this.tenant.domainId() };
    const query = exposed.factory(scope);
    // 사용자 입력은 디스크립터에 선언된 컬럼만 검색·정렬할 수 있다(임의 컬럼 차단).
    const spec = exposedRawToJoinSpec(raw, exposed.columns);
    const page = await query.pageWith(spec);
    this.logger.log(`노출 쿼리 '${name}' 조회 (page=${spec.page ?? 1}, total=${page.total})`);
    // 행은 런타임에 평면 객체(엔티티+select 별칭)다 — 응답 형상(/data 동형)으로 경계에서 좁힌다.
    return { items: page.items as Record<string, unknown>[], total: page.total };
  }
}
