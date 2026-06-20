import { BadRequestException } from '@nestjs/common';
import { ManagePlatformUseCase } from '../../application/port/in/manage-platform.use-case';
import { EntityColumnDef, EntityDef } from '../domain/model/entity-def';
import { DynamicEntityStore } from '../domain/port/out/dynamic-entity-store';
import { EntityDefRepository } from '../domain/port/out/entity-def-repository';
import { EntityWriteNotifier } from '../../../shared/dynamic-write/entity-write-notifier';
import { GenericDataService } from './generic-data.service';
import { RegisterEntityUseCase } from './port/in/register-entity.use-case';

const DEF: EntityDef = {
  id: 'e1', name: 'widgets', tableName: 'widgets', description: null,
  resourceUrl: '/data/widgets', saveUrl: '/data/widgets/bulk', idField: 'id',
  idType: 'uuid', extEntity: null, clearPlatformCacheOnSave: false,
};

const COLUMNS: EntityColumnDef[] = [
  { id: 'c1', entityId: 'e1', name: 'title', description: null, colType: 'string', colSize: null, nullable: true, pk: false, rank: 1, uniqRank: null, term: null, refEntity: null, refValueField: null, refDisplayField: null },
  { id: 'c2', entityId: 'e1', name: 'price', description: null, colType: 'number', colSize: null, nullable: true, pk: false, rank: 2, uniqRank: null, term: null, refEntity: null, refValueField: null, refDisplayField: null },
];

function setup(over: { def?: EntityDef | null; rows?: Record<string, unknown>[] } = {}) {
  const def = over.def === undefined ? DEF : over.def;
  const register = {
    registerById: jest.fn(),
    ensureRegistered: jest.fn().mockResolvedValue(def),
  } as unknown as RegisterEntityUseCase;
  const defs = {
    findColumns: jest.fn().mockResolvedValue(COLUMNS),
  } as unknown as EntityDefRepository;
  const store = {
    findPage: jest.fn().mockResolvedValue({ items: over.rows ?? [], total: (over.rows ?? []).length }),
    findById: jest.fn().mockResolvedValue({ id: 'r1', title: '의자', domain_id: 1, creator_id: null, updater_id: null }),
    applyBulk: jest.fn().mockResolvedValue(undefined),
  } as unknown as DynamicEntityStore;
  const clearCaches = jest.fn().mockResolvedValue(undefined);
  const platform = { clearCaches } as unknown as ManagePlatformUseCase;
  const writes = new EntityWriteNotifier();
  return { register, defs, store, clearCaches, writes, service: new GenericDataService(defs, register, store, platform, writes) };
}

describe('GenericDataService (제네릭 /data 본체)', () => {
  it('grid — 메타 파생 화이트리스트로 QuerySpec 을 만들어 저장소에 위임하고 응답에서 테넌트·감사 컬럼을 뗀다', async () => {
    const { store, service } = setup();
    (store.findPage as jest.Mock).mockResolvedValue({
      items: [{ id: 'a', title: '의자', price: 1000, domain_id: 1, creator_id: null, updater_id: null }],
      total: 1,
    });

    const page = await service.getPage('widgets', { title: '의자', price_gte: '500' });

    expect(page?.total).toBe(1);
    expect(page?.items[0]).toEqual({ id: 'a', title: '의자', price: 1000 });
    // 메타 파생: title=ilike 부분일치, price_gte=gte 숫자, 기본 정렬 id asc.
    expect(store.findPage).toHaveBeenCalledWith(
      'widgets',
      expect.objectContaining({
        where: expect.arrayContaining([
          { field: 'title', op: 'ilike', value: '%의자%' },
          { field: 'price', op: 'gte', value: 500 },
        ]),
        orderBy: [{ field: 'id', dir: 'asc' }],
      }),
    );
  });

  it('미등록 엔티티는 null(컨트롤러가 404 로 바꾼다)', async () => {
    const { service } = setup({ def: null });
    expect(await service.getPage('nope', {})).toBeNull();
    expect(await service.saveBulk('nope', {})).toBe(false);
  });

  it('bulk — 행값을 colType 으로 역직렬화하고 표준 컬럼 키는 버려서 저장소에 넘긴다', async () => {
    const { store, service } = setup();
    await service.saveBulk('widgets', {
      created: [{ title: '의자', price: '1000', domain_id: 999, creator_id: 'fake' }],
      updated: [{ id: 'r1', price: '2000', updater_id: 'fake' }],
      deleted: ['r2'],
    });
    expect(store.applyBulk).toHaveBeenCalledWith('widgets', {
      created: [{ title: '의자', price: 1000 }],
      updated: [{ id: 'r1', values: { price: 2000 } }],
      deleted: ['r2'],
    });
  });

  it('bulk — 수정 행에 id_field 가 없으면 §7.6 안내로 거절한다', async () => {
    const { service } = setup();
    await expect(
      service.saveBulk('widgets', { updated: [{ price: '2000' }] }),
    ).rejects.toThrow(BadRequestException);
  });

  it('clear_platform_cache_on_save=true 엔티티는 쓰기 성공 후 platform 캐시 전체를 무효화한다', async () => {
    const { clearCaches, service } = setup({ def: { ...DEF, clearPlatformCacheOnSave: true } });
    await service.saveBulk('widgets', { created: [{ title: 'x' }] });
    expect(clearCaches).toHaveBeenCalledTimes(1);
  });

  it('일반 엔티티(false)는 쓰기 후 캐시를 건드리지 않는다(캐시 비용 0)', async () => {
    const { clearCaches, service } = setup();
    await service.saveBulk('widgets', { created: [{ title: 'x' }] });
    expect(clearCaches).not.toHaveBeenCalled();
  });

  it('테이블 미존재(42P01) DB 에러는 apply 안내로 바뀐다(§7.6)', async () => {
    const { store, service } = setup();
    (store.findPage as jest.Mock).mockRejectedValue(Object.assign(new Error('x'), { code: '42P01' }));
    await expect(service.getPage('widgets', {})).rejects.toThrow(/엔티티 생성\/적용/);
  });
});
