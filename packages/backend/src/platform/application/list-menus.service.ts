import { Inject, Injectable, Logger } from '@nestjs/common';
import { MenuNode } from '../domain/model/menu';
import { buildMenuTree } from '../domain/model/menu-tree';
import { DEFAULT_LOCALE, termKey } from '../domain/model/terminology';
import { MENU_CACHE, MenuCache } from '../domain/port/out/menu-cache';
import { MENU_REPOSITORY, MenuRepository } from '../domain/port/out/menu-repository';
import { ListMenusUseCase } from './port/in/list-menus.use-case';
import { TermMapProvider } from './term-map-provider';

/**
 * 네비 메뉴 트리 조회 유스케이스 — 캐시 read-through 로 셸이 그릴 중첩 메뉴 트리를 낸다.
 *
 * 역할: 캐시에 트리가 있으면 그대로 주고, 없으면 저장소에서 메뉴 전체와 용어 맵을 읽어 라벨을 메모리 머지한
 * 트리를 조립해(라벨 baked-in) 캐시에 채우고 돌려준다(read-through). 트리 조립은 도메인(buildMenuTree).
 * 운영: 셸이 페이지를 그릴 때마다 호출되는 고빈도 읽기 — 캐시가 대부분의 요청을 받아 Postgres·용어 부하를 줄인다.
 */
@Injectable()
export class ListMenusService implements ListMenusUseCase {
  private readonly logger = new Logger(ListMenusService.name);

  constructor(
    @Inject(MENU_REPOSITORY) private readonly repository: MenuRepository,
    @Inject(MENU_CACHE) private readonly cache: MenuCache,
    private readonly termMaps: TermMapProvider,
  ) {}

  async execute(includeHidden = false, surface?: string): Promise<MenuNode[]> {
    // 캐시는 기본(웹) 경로 전용 — 보이는 트리·표면 무관일 때만 read-through 한다(고빈도 읽기 보호).
    // 빌더용 전체(숨김 포함)·모바일 셸의 표면별 트리는 저빈도라 캐시를 타지 않고 매번 조립한다.
    const cacheable = !includeHidden && surface === undefined;
    if (cacheable) {
      // 캐시 적중이면 저장소를 건너뛴다.
      const cached = await this.cache.getTree();
      if (cached) {
        return cached;
      }
    }
    // 저장소에서 메뉴 전량과 용어 맵을 읽어 라벨을 머지한 트리를 조립한다.
    const [menus, terms] = await Promise.all([
      this.repository.findAllMenus(),
      this.termMaps.load(DEFAULT_LOCALE),
    ]);
    const tree = buildMenuTree(menus, terms, { includeHidden, surface });
    if (cacheable) {
      // 기본 경로에서만 캐시를 채우고(다음 요청은 적중) 운영 로그·미등록 용어 경고를 남긴다.
      await this.cache.setTree(tree);
      this.logger.log(`메뉴 트리 조립(캐시 미스): 메뉴 ${menus.length}건 → 루트 ${tree.length}건`);
      const missing = menus.map((menu) => termKey('menu', menu.name)).filter((key) => !(key in terms));
      if (missing.length > 0) {
        this.logger.warn(`미등록 메뉴 용어 ${missing.length}건: ${missing.join(', ')}`);
      }
    }
    return tree;
  }
}
