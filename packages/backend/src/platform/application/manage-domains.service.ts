import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { DOMAIN_REGISTRY, DomainRegistry } from '../domain/port/out/domain-registry';
import {
  DomainView,
  ManageDomainsUseCase,
  NewDomain,
} from './port/in/manage-domains.use-case';

/**
 * 도메인(테넌트) 관리 유스케이스 — domains 레지스트리(테넌트 레지스트리) 열거·생성의 유일 지점.
 *
 * 역할: 멀티테넌트 루트인 domains 는 테넌트 스코프가 아니라 cross-domain 으로 다룬다 — super 만 호출한다.
 *       응용은 ORM 을 모르고 DomainRegistry 포트로만 영속에 닿는다(헥사고날).
 * 운영: 저빈도 쓰기(도메인 추가)·super 콘솔/활성 선택기 읽기. 이름 유일 제약 위반은 미리 친절히 안내한다.
 */
@Injectable()
export class ManageDomainsService implements ManageDomainsUseCase {
  private readonly logger = new Logger(ManageDomainsService.name);

  constructor(@Inject(DOMAIN_REGISTRY) private readonly domains: DomainRegistry) {}

  list(): Promise<DomainView[]> {
    return this.domains.listAll();
  }

  async create(input: NewDomain): Promise<DomainView> {
    const name = input.name?.trim();
    if (!name) {
      throw new BadRequestException('도메인 이름을 입력해 주세요.');
    }
    // unique 제약이 최종 방어지만, 친절한 안내를 위해 중복을 미리 확인한다.
    if (await this.domains.findByName(name)) {
      throw new BadRequestException(`'${name}' 이름의 도메인이 이미 있어요. 다른 이름을 써 주세요.`);
    }
    const created = await this.domains.insert(name, input.description ?? null);
    this.logger.log(`도메인 생성 (name=${name}, id=${created.id})`);
    return created;
  }

  exists(id: number): Promise<boolean> {
    return this.domains.existsById(id);
  }
}
