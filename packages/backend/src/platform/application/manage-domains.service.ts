import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  applyGridQuery,
  GridPage,
  GridQuery,
  GridQueryOptions,
  parseGridFilters,
  parsePositiveInt,
} from '../../shared/query/grid-query';
import { DOMAIN_REGISTRY, DomainRegistry } from '../domain/port/out/domain-registry';
import {
  DomainView,
  ManageDomainsUseCase,
  NewDomain,
} from './port/in/manage-domains.use-case';

/** 도메인 그리드의 검색·정렬 화이트리스트 — 클라가 보낸 필드/op 를 신뢰하지 않는 단일 출처. */
const DOMAIN_GRID_OPTIONS: GridQueryOptions<DomainView> = {
  filterable: {
    name: { op: 'like', extract: (r) => r.name },
    description: { op: 'like', extract: (r) => r.description ?? '' },
  },
  sortKeys: {
    name: (r) => r.name,
    description: (r) => r.description ?? '',
  },
  defaultSort: 'name',
  defaultDir: 'asc',
  defaultSize: 20,
};

/** URL 쿼리스트링(컬럼별 키 + sort/dir/page/size)을 도메인 그리드 쿼리로 — 화이트리스트로 필터를 거른다. */
function toDomainGridQuery(raw: Record<string, string | undefined>): GridQuery {
  return {
    filters: parseGridFilters(raw, DOMAIN_GRID_OPTIONS.filterable),
    sort: raw.sort,
    dir: raw.dir === 'asc' || raw.dir === 'desc' ? raw.dir : undefined,
    page: parsePositiveInt(raw.page),
    size: parsePositiveInt(raw.size),
  };
}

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

  async grid(raw: Record<string, string | undefined>): Promise<GridPage<DomainView>> {
    // 그리드도 선택기와 같은 cross-domain 소스(listAll)를 읽는다 — 도메인 수가 적어 인메모리 검색/정렬/페이징.
    const rows = await this.domains.listAll();
    return applyGridQuery(rows, toDomainGridQuery(raw), DOMAIN_GRID_OPTIONS);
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

  async update(id: number, input: NewDomain): Promise<DomainView> {
    const name = input.name?.trim();
    if (!name) {
      throw new BadRequestException('도메인 이름을 입력해 주세요.');
    }
    // 같은 이름의 다른 도메인이 있으면 막는다(자기 자신은 제외) — unique 제약 전에 친절히 안내.
    const sameName = await this.domains.findByName(name);
    if (sameName && sameName.id !== id) {
      throw new BadRequestException(`'${name}' 이름의 도메인이 이미 있어요. 다른 이름을 써 주세요.`);
    }
    const updated = await this.domains.update(id, name, input.description ?? null);
    if (!updated) {
      throw new NotFoundException(
        `id=${id} 도메인을 찾을 수 없어요. 목록을 새로고침한 뒤 다시 시도해 주세요.`,
      );
    }
    this.logger.log(`도메인 수정 (id=${id}, name=${name})`);
    return updated;
  }

  async remove(id: number): Promise<void> {
    // 정책 없는 primitive — "빈 도메인만 삭제"는 호출자(auth SaveDomainGrid)가 강제한다.
    await this.domains.delete(id);
    this.logger.log(`도메인 삭제 (id=${id})`);
  }

  exists(id: number): Promise<boolean> {
    return this.domains.existsById(id);
  }
}
