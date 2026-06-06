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
    findById: jest.fn((id: string) => Promise.resolve(all.find((d) => d.id === id) ?? null)),
    findColumns: jest.fn().mockResolvedValue([{ name: 'title' }]),
    applyEntityChanges: jest.fn().mockResolvedValue(undefined),
    applyColumnChanges: jest.fn().mockResolvedValue(undefined),
  } as unknown as EntityDefRepository;
  return { defs, service: new ManageEntityDefsService(defs) };
}

describe('ManageEntityDefsService (엔티티 메타 관리)', () => {
  it('목록을 그리드 계약으로 — 화이트리스트 필터(name like)·페이징이 적용된다', async () => {
    const { service } = setup([def('widgets'), def('orders'), def('wid_extra')]);
    const page = await service.listPage({ filters: [{ field: 'name', op: 'like', value: 'wid' }] });
    expect(page.total).toBe(2);
    expect(page.items.map((d) => d.name)).toEqual(['wid_extra', 'widgets']); // 기본 정렬 name asc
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
});
