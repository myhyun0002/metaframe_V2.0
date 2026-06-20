import { Inject, Injectable, Logger } from '@nestjs/common';
import { assembleScreenMeta, buttonTermKey, codeGroupsOf, columnTermKey, ScreenMeta } from '../domain/model/screen-meta';
import { DEFAULT_LOCALE, TermMap, termKey } from '../domain/model/terminology';
import { MENU_CACHE, MenuCache } from '../domain/port/out/menu-cache';
import { MENU_REPOSITORY, MenuRepository } from '../domain/port/out/menu-repository';
import { GetScreenMetaUseCase } from './port/in/get-screen-meta.use-case';
import { CodeMapProvider } from './code-map-provider';
import { TermMapProvider } from './term-map-provider';

/**
 * 화면 메타 조회 유스케이스 — 캐시 read-through 로 path 한 개의 화면 렌더 메타(메뉴+컬럼+버튼+상세)를 낸다.
 *
 * 역할: 캐시 적중이면 그대로, 미스면 저장소에서 메뉴+컬럼+버튼+상세 섹션을 읽고 용어 맵으로 라벨을,
 * 공통코드 맵으로 code-combo 옵션을 메모리 머지해 조립한 뒤(라벨·옵션 baked-in) 캐시에 채운다.
 * path 에 화면이 없으면 null — 엔진이 친절한 안내를 띄운다(§7.6).
 * 운영: 제네릭 화면 엔진이 페이지를 그릴 때마다 호출 — 캐시가 대부분 받아 Postgres·용어·코드 왕복을 줄인다.
 */
@Injectable()
export class GetScreenMetaService implements GetScreenMetaUseCase {
  private readonly logger = new Logger(GetScreenMetaService.name);

  constructor(
    @Inject(MENU_REPOSITORY) private readonly repository: MenuRepository,
    @Inject(MENU_CACHE) private readonly cache: MenuCache,
    private readonly termMaps: TermMapProvider,
    private readonly codeMaps: CodeMapProvider,
  ) {}

  async execute(path: string): Promise<ScreenMeta | null> {
    // 캐시 적중이면 즉시 반환(라벨·옵션이 이미 baked-in 된 메타).
    const cached = await this.cache.getScreen(path);
    if (cached) {
      return cached;
    }
    // 미스 — 먼저 path 로 메뉴를 찾는다. 없으면 캐시도 채우지 않고 null(없는 화면).
    const menu = await this.repository.findMenuByPath(path);
    if (!menu) {
      this.logger.warn(`화면 메타 없음: path=${path}`);
      return null;
    }
    // 메뉴에 딸린 컬럼·버튼·상세 섹션과 용어 맵을 함께 읽는다.
    const [columns, buttons, terms, sections] = await Promise.all([
      this.repository.findColumnsByMenuId(menu.id),
      this.repository.findButtonsByMenuId(menu.id),
      this.termMaps.load(DEFAULT_LOCALE),
      this.repository.findDetailsByMenuId(menu.id),
    ]);
    // 상세 섹션의 자식 컬럼·버튼은 섹션 id 묶음으로 한 번에 받는다(빈 화면이면 즉시 빈 배열).
    const detailIds = sections.map((section) => section.id);
    const [detailColumns, detailButtons] = await Promise.all([
      this.repository.findDetailColumns(detailIds),
      this.repository.findDetailButtons(detailIds),
    ]);
    // 마스터·상세 컬럼이 바인딩한 공통코드 그룹을 모아 코드 맵을 읽는다(캐시 미스 때만 — 옵션 bake-in 입력).
    const codes = await this.codeMaps.loadMap(codeGroupsOf([...columns, ...detailColumns]));
    const meta = assembleScreenMeta(menu, columns, buttons, terms, codes, {
      sections,
      columns: detailColumns,
      buttons: detailButtons,
    });
    await this.cache.setScreen(path, meta);
    this.logger.log(
      `화면 메타 조립(캐시 미스): path=${path} 컬럼 ${columns.length}·버튼 ${buttons.length}·상세 ${sections.length}`,
    );
    // 미등록 용어는 화면에 ⚠ 마커로 보이지만, 운영자가 바로 알 수 있게 한 번 더 로그로 남긴다.
    this.warnMissing([
      termKey('menu', menu.name),
      ...columns.map((column) => columnTermKey(column)),
      ...buttons.map((button) => buttonTermKey(button)),
      ...detailColumns.map((column) => columnTermKey(column)),
      ...detailButtons.map((button) => buttonTermKey(button)),
    ], terms);
    return meta;
  }

  async executeByResource(resourceUrl: string): Promise<ScreenMeta | null> {
    // resource 를 가진 메뉴를 먼저 찾아 그 path 로 조립을 위임한다(캐시·라벨·옵션 bake-in 경로 재사용).
    const menu = await this.repository.findMenuByResourceUrl(resourceUrl);
    if (!menu) {
      this.logger.warn(`화면 메타 없음: resource=${resourceUrl}`);
      return null;
    }
    return this.execute(menu.path);
  }

  /** 용어 맵에 없는 키를 모아 한 번 warn 한다(없으면 조용). */
  private warnMissing(keys: string[], terms: TermMap): void {
    const missing = keys.filter((key) => !(key in terms));
    if (missing.length > 0) {
      this.logger.warn(`미등록 용어 ${missing.length}건: ${missing.join(', ')}`);
    }
  }
}
