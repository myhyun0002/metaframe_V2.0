import { GetScreenMetaUseCase } from '../../application/port/in/get-screen-meta.use-case';
import { ManagePlatformUseCase } from '../../application/port/in/manage-platform.use-case';
import { EntityDef } from '../domain/model/entity-def';
import { DynamicEntityStore } from '../domain/port/out/dynamic-entity-store';
import { EntityDefRepository } from '../domain/port/out/entity-def-repository';
import { RegisterEntityUseCase } from './port/in/register-entity.use-case';
import { SyncEntityScreenService } from './sync-entity-screen.service';

const DEF: EntityDef = {
  id: 'e1', name: 'widgets', tableName: 'widgets', description: '위젯',
  resourceUrl: '/data/widgets', saveUrl: '/data/widgets/bulk', idField: 'id',
  idType: 'uuid', extEntity: null, clearPlatformCacheOnSave: false,
};

const COLUMN = {
  id: 'c1', entityId: 'e1', name: 'title', description: '제목', colType: 'string' as const,
  colSize: null, nullable: true, pk: false, rank: 1, uniqRank: null, term: null,
  refEntity: null, refValueField: null, refDisplayField: null,
};

function setup(existingScreens: Record<string, { menu: { id: string }; columns: { name: string }[] }>) {
  const register = {
    registerById: jest.fn().mockResolvedValue(DEF),
    ensureRegistered: jest.fn(),
  } as unknown as RegisterEntityUseCase;
  const defs = {
    findColumns: jest.fn().mockResolvedValue([COLUMN]),
  } as unknown as EntityDefRepository;
  const store = {
    registered: jest.fn().mockReturnValue({
      def: DEF,
      columns: [COLUMN],
      mappedColumnNames: ['id', 'domain_id', 'created_at', 'updated_at', 'creator_id', 'updater_id', 'title'],
    }),
  } as unknown as DynamicEntityStore;
  const screens = {
    execute: jest.fn((path: string) => Promise.resolve(existingScreens[path] ?? null)),
  } as unknown as GetScreenMetaUseCase;
  const platform = {
    createMenu: jest.fn().mockResolvedValue({ id: 'm1' }),
    createColumn: jest.fn().mockResolvedValue({}),
    createButton: jest.fn().mockResolvedValue({}),
    setTerminology: jest.fn().mockResolvedValue(undefined),
  } as unknown as ManagePlatformUseCase;
  return {
    register, screens, platform,
    service: new SyncEntityScreenService(register, defs, store, screens, platform),
  };
}

describe('SyncEntityScreenService (화면 동기화)', () => {
  it('화면이 없으면 메뉴(설정 그룹 하위)+컬럼+기본 버튼+라벨 용어를 통째로 만든다', async () => {
    const { service, platform } = setup({
      '/settings': { menu: { id: 'settings-group' }, columns: [] },
    });
    const result = await service.sync('e1');
    expect(result).toMatchObject({ createdMenu: true, createdButtons: 3, path: '/settings/widgets' });
    expect(platform.createMenu).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/settings/widgets', parentId: 'settings-group' }),
    );
    // 비즈니스 1 + 표준 6(전부 매핑) = 컬럼 7행, 라벨 용어는 메뉴 1+컬럼 7+버튼 3.
    expect(result?.createdColumns).toBe(7);
    expect(platform.createColumn).toHaveBeenCalledTimes(7);
    expect(platform.setTerminology).toHaveBeenCalledWith('menu', 'widgets', '위젯');
    expect(platform.setTerminology).toHaveBeenCalledWith('label', 'title', '제목');
  });

  it('화면이 이미 있으면 새 컬럼 행만 추가한다(기존 행·버튼 불변 — 빌더 편집 우선)', async () => {
    const { service, platform } = setup({
      '/settings/widgets': {
        menu: { id: 'm-exist' },
        // title·표준 4종은 이미 있음 → 새로 추가될 행은 created_at/updated_at 2개뿐.
        columns: [
          { name: 'title' }, { name: 'id' }, { name: 'domain_id' },
          { name: 'creator_id' }, { name: 'updater_id' },
        ],
      },
    });
    const result = await service.sync('e1');
    expect(result).toMatchObject({ createdMenu: false, createdColumns: 2, createdButtons: 0 });
    expect(platform.createMenu).not.toHaveBeenCalled();
    expect(platform.createButton).not.toHaveBeenCalled();
    expect(platform.createColumn).toHaveBeenCalledTimes(2);
  });

  it('설정 그룹이 없으면 루트에 만든다(parentId null)', async () => {
    const { service, platform } = setup({});
    await service.sync('e1');
    expect(platform.createMenu).toHaveBeenCalledWith(expect.objectContaining({ parentId: null }));
  });

  it('없는 엔티티 id 면 null(컨트롤러가 404 로 바꾼다)', async () => {
    const { service, register } = setup({});
    (register.registerById as jest.Mock).mockResolvedValue(null);
    expect(await service.sync('missing')).toBeNull();
  });
});
