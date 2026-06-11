import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantContext } from '../../../../shared/tenant/tenant-context';
import { DomainOrmEntity } from '../persistence/domain.orm-entity';

// 기본 테넌트의 domains.name — 프로젝트 고정 식별자라 환경변수가 아닌 이름 붙은 상수로 둔다.
export const DEFAULT_DOMAIN_NAME = 'default';

/**
 * TenantContext 포트의 정적 구현 — 부팅 시 기본 도메인 1행을 보장·해석해 그 id 를 고정 반환한다.
 *
 * 역할: 단일 테넌트로 운영하는 동안 모든 platform 쿼리 필터·캐시 키에 들어갈 domainId 의 공급원.
 * 운영: onModuleInit 에서 기본 도메인을 찾고 없으면 만든다(멱등 — seed:platform 도 앱 컨텍스트를
 *       띄우므로 같은 경로로 가장 먼저 보장된다). id 는 DB 가 생성한다(bigint 자동증가).
 *       해석이 부팅 1회라 요청 스코프 비용이 0이다.
 *       요청별 실해석(서브도메인/헤더)이 필요해지면 이 어댑터를 교체한다.
 */
@Injectable()
export class StaticTenantContext implements TenantContext, OnModuleInit {
  private readonly logger = new Logger(StaticTenantContext.name);
  private resolvedId: number | null = null;

  constructor(
    @InjectRepository(DomainOrmEntity)
    private readonly domains: Repository<DomainOrmEntity>,
  ) {}

  async onModuleInit(): Promise<void> {
    // 기본 도메인을 찾고 없으면 생성한다 — 빈 DB 첫 부팅(synchronize 직후)도 스스로 선다.
    const existing = await this.domains.findOne({ where: { name: DEFAULT_DOMAIN_NAME } });
    if (existing) {
      this.resolvedId = existing.id;
      return;
    }
    // id 는 DB 자동증가가 채운다. insert 반환값은 드라이버가 string 으로 줄 수 있어 number 로 정규화한다.
    const created = await this.domains.save({ name: DEFAULT_DOMAIN_NAME, description: null });
    this.resolvedId = Number(created.id);
    this.logger.log(`기본 도메인 생성 (name=${DEFAULT_DOMAIN_NAME})`);
  }

  domainId(): number {
    // 부팅(onModuleInit) 전 호출은 코드 결함 — 어디를 고쳐야 하는지 바로 알 수 있게 명시적으로 던진다.
    if (this.resolvedId == null) {
      throw new Error('TenantContext 미초기화 — 앱 부팅(onModuleInit) 이후에만 호출할 수 있습니다.');
    }
    return this.resolvedId;
  }
}
