import { CommonCodeCache } from '../domain/port/out/common-code-cache';
import { CommonCodeRepository } from '../domain/port/out/common-code-repository';
import { MenuCache } from '../domain/port/out/menu-cache';
import { ManageCommonCodesService } from './manage-common-codes.service';

describe('ManageCommonCodesService', () => {
  function setup(overrides: Partial<CommonCodeRepository> = {}) {
    const codeInvalidate = jest.fn().mockResolvedValue(undefined);
    const codeCache = { invalidate: codeInvalidate } as unknown as CommonCodeCache;
    const menuInvalidate = jest.fn().mockResolvedValue(undefined);
    const menuCache = { invalidate: menuInvalidate } as unknown as MenuCache;
    const repo = {
      findGroupById: jest.fn().mockResolvedValue({ id: 'g1', name: 'ALIGNMENT' }),
      insertGroup: jest.fn().mockResolvedValue({ id: 'g1', name: 'ALIGNMENT' }),
      updateGroup: jest.fn().mockResolvedValue({ id: 'g1', name: 'ALIGNMENT' }),
      deleteGroup: jest.fn().mockResolvedValue(undefined),
      applyDetailChanges: jest.fn().mockResolvedValue(undefined),
      applyGroupChanges: jest.fn().mockResolvedValue(undefined),
      ...overrides,
    } as unknown as CommonCodeRepository;
    return {
      repo,
      codeInvalidate,
      menuInvalidate,
      service: new ManageCommonCodesService(repo, codeCache, menuCache),
    };
  }

  it('그룹 쓰기는 저장소에 위임하고 코드 캐시와 메뉴 메타 캐시를 함께 무효화한다', async () => {
    const { repo, codeInvalidate, menuInvalidate, service } = setup();
    await service.createGroup({ name: 'ALIGNMENT' });
    await service.updateGroup('g1', { description: '정렬' });
    await service.deleteGroup('g1');
    expect(repo.insertGroup).toHaveBeenCalledTimes(1);
    expect(codeInvalidate).toHaveBeenCalledTimes(3);
    expect(menuInvalidate).toHaveBeenCalledTimes(3); // 코드값이 화면 메타에 baked-in — 메타 캐시도 비워야 반영
  });

  it('코드값 bulk 는 변경 묶음을 저장소에 넘기고 캐시를 무효화한다', async () => {
    const { repo, codeInvalidate, menuInvalidate, service } = setup();
    const changes = {
      created: [{ name: 'left', description: '왼쪽', rank: 10 }],
      updated: [{ id: 'd1', patch: { rank: 20 } }],
      deleted: ['d2'],
    };
    expect(await service.saveDetails('g1', changes)).toBe(true);
    expect(repo.applyDetailChanges).toHaveBeenCalledWith('g1', changes);
    expect(codeInvalidate).toHaveBeenCalledTimes(1);
    expect(menuInvalidate).toHaveBeenCalledTimes(1);
  });

  it('그룹 bulk 는 변경 묶음을 저장소에 넘기고 캐시를 무효화한다', async () => {
    const { repo, codeInvalidate, menuInvalidate, service } = setup();
    const changes = {
      created: [{ name: 'STATUS', description: '상태' }],
      updated: [{ id: 'g1', patch: { description: '정렬' } }],
      deleted: ['g2'],
    };
    await service.saveGroups(changes);
    expect(repo.applyGroupChanges).toHaveBeenCalledWith(changes);
    expect(codeInvalidate).toHaveBeenCalledTimes(1);
    expect(menuInvalidate).toHaveBeenCalledTimes(1);
  });

  it('없는 그룹의 코드값 bulk 는 false 를 돌려주고 아무것도 반영·무효화하지 않는다', async () => {
    const { repo, codeInvalidate, service } = setup({
      findGroupById: jest.fn().mockResolvedValue(null),
    } as Partial<CommonCodeRepository>);
    const result = await service.saveDetails('missing', { created: [], updated: [], deleted: [] });
    expect(result).toBe(false);
    expect(repo.applyDetailChanges).not.toHaveBeenCalled();
    expect(codeInvalidate).not.toHaveBeenCalled();
  });
});
