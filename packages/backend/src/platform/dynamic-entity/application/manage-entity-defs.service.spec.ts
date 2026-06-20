import { CrudPermissionProvisioner } from '../../../shared/auth/crud-permission-provisioner';
import { EntityDef } from '../domain/model/entity-def';
import { EntityDefRepository } from '../domain/port/out/entity-def-repository';
import { ManageEntityDefsService } from './manage-entity-defs.service';

function def(name: string, description: string | null = null): EntityDef {
  return {
    id: `e-${name}`, name, tableName: name, description,
    resourceUrl: `/data/${name}`, saveUrl: `/data/${name}/bulk`, idField: 'id',
    idType: 'uuid', extEntity: null, clearPlatformCacheOnSave: false,
  };
}

function setup(all: EntityDef[]) {
  const defs = {
    findAll: jest.fn().mockResolvedValue(all),
    findDefsPage: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    findById: jest.fn((id: string) => Promise.resolve(all.find((d) => d.id === id) ?? null)),
    findByName: jest.fn((name: string) => Promise.resolve(all.find((d) => d.name === name) ?? null)),
    findColumns: jest.fn().mockResolvedValue([{ name: 'title' }]),
    applyEntityChanges: jest.fn().mockResolvedValue(undefined),
    applyColumnChanges: jest.fn().mockResolvedValue(undefined),
  } as unknown as EntityDefRepository;
  const crudPermissions: CrudPermissionProvisioner = {
    provisionForEntity: jest.fn().mockResolvedValue(undefined),
    provisionForBase: jest.fn().mockResolvedValue(undefined),
  };
  return { defs, crudPermissions, service: new ManageEntityDefsService(defs, crudPermissions) };
}

describe('ManageEntityDefsService (엔티티 메타 관리)', () => {
  it('목록은 URL키를 화이트리스트 QuerySpec 으로 바꿔 저장소 SQL 페이지에 위임한다', async () => {
    const { service, defs } = setup([]);
    const expected = { items: [def('widgets')], total: 1 };
    (defs.findDefsPage as jest.Mock).mockResolvedValue(expected);

    const page = await service.listPage({ name: 'wid' });

    expect(page).toBe(expected);
    expect(defs.findDefsPage).toHaveBeenCalledWith({
      where: [{ field: 'name', op: 'ilike', value: '%wid%' }],
      orderBy: [{ field: 'name', dir: 'asc' }],
      page: undefined,
      size: 20,
    });
  });

  it('상세는 정의 + 컬럼 목록을 합친다(자식 그리드의 dataProp "columns")', async () => {
    const { service } = setup([def('widgets')]);
    const detail = await service.getDetail('e-widgets');
    expect(detail?.name).toBe('widgets');
    expect(detail?.columns).toEqual([{ name: 'title' }]);
  });

  it('컬럼 bulk 는 엔티티가 없으면 false(저장소 호출 없음)', async () => {
    const { service, defs } = setup([]);
    const saved = await service.saveColumns('missing', { created: [], updated: [], deleted: [] });
    expect(saved).toBe(false);
    expect(defs.applyColumnChanges).not.toHaveBeenCalled();
  });

  it('saveEntities 는 새로 만든 엔티티마다 CRUD 권한 자동 시드를 부른다(생성된 것만)', async () => {
    const { service, crudPermissions } = setup([]);
    await service.saveEntities({
      created: [def('orders'), def('items')],
      updated: [{ id: 'e-widgets', patch: { description: 'x' } }],
      deleted: ['e-old'],
    });
    expect(crudPermissions.provisionForEntity).toHaveBeenCalledTimes(2);
    expect(crudPermissions.provisionForEntity).toHaveBeenCalledWith('orders');
    expect(crudPermissions.provisionForEntity).toHaveBeenCalledWith('items');
  });

  describe('setColumnRef (이름 기반 참조 메타 반영 — 死메타0 표시 조인 단일 출처)', () => {
    it('엔티티·컬럼을 찾으면 그 컬럼만 참조 메타로 부분 갱신한다', async () => {
      const { service, defs } = setup([def('sample_doc')]);
      (defs.findColumns as jest.Mock).mockResolvedValue([
        { id: 'c-category', name: 'category' },
        { id: 'c-title', name: 'title' },
      ]);

      const result = await service.setColumnRef('sample_doc', 'category', {
        refEntity: 'sample_category',
        refValueField: 'id',
        refDisplayField: 'name',
      });

      expect(result).toBe('ok');
      expect(defs.applyColumnChanges).toHaveBeenCalledWith('e-sample_doc', {
        created: [],
        updated: [
          {
            id: 'c-category',
            patch: { refEntity: 'sample_category', refValueField: 'id', refDisplayField: 'name' },
          },
        ],
        deleted: [],
      });
    });

    it('엔티티가 없으면 no-entity(저장소 쓰기 없음) — 시스템 화면 컬럼은 조용히 흘려보낸다', async () => {
      const { service, defs } = setup([]);
      const result = await service.setColumnRef('not_an_entity', 'category', {
        refEntity: 'x',
        refValueField: null,
        refDisplayField: null,
      });
      expect(result).toBe('no-entity');
      expect(defs.applyColumnChanges).not.toHaveBeenCalled();
    });

    it('컬럼이 없으면 no-column(저장소 쓰기 없음) — 미동기화 컬럼은 조용히 흘려보낸다', async () => {
      const { service, defs } = setup([def('sample_doc')]);
      (defs.findColumns as jest.Mock).mockResolvedValue([{ id: 'c-title', name: 'title' }]);
      const result = await service.setColumnRef('sample_doc', 'category', {
        refEntity: 'sample_category',
        refValueField: 'id',
        refDisplayField: 'name',
      });
      expect(result).toBe('no-column');
      expect(defs.applyColumnChanges).not.toHaveBeenCalled();
    });
  });
});
