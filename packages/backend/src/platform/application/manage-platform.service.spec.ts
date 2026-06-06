import { CommonCodeCache } from '../domain/port/out/common-code-cache';
import { MenuCache } from '../domain/port/out/menu-cache';
import { MenuRepository } from '../domain/port/out/menu-repository';
import { TerminologyCache } from '../domain/port/out/terminology-cache';
import { TerminologyRepository } from '../domain/port/out/terminology-repository';
import { ManagePlatformService } from './manage-platform.service';

describe('ManagePlatformService', () => {
  function setup() {
    const invalidate = jest.fn().mockResolvedValue(undefined);
    const cache = { invalidate } as unknown as MenuCache;
    const termInvalidate = jest.fn().mockResolvedValue(undefined);
    const termCache = { invalidate: termInvalidate } as unknown as TerminologyCache;
    const codeInvalidate = jest.fn().mockResolvedValue(undefined);
    const codeCache = { invalidate: codeInvalidate } as unknown as CommonCodeCache;
    const upsert = jest.fn().mockResolvedValue(undefined);
    const terms = { upsert } as unknown as TerminologyRepository;
    const repo = {
      insertMenu: jest.fn().mockResolvedValue({ id: 'm1', path: '/x' }),
      updateMenu: jest.fn().mockResolvedValue({ id: 'm1' }),
      deleteMenu: jest.fn().mockResolvedValue(undefined),
      insertColumn: jest.fn().mockResolvedValue({ id: 'c1' }),
      updateColumn: jest.fn().mockResolvedValue({ id: 'c1' }),
      deleteColumn: jest.fn().mockResolvedValue(undefined),
      insertButton: jest.fn().mockResolvedValue({ id: 'b1' }),
      updateButton: jest.fn().mockResolvedValue({ id: 'b1' }),
      deleteButton: jest.fn().mockResolvedValue(undefined),
      insertDetail: jest.fn().mockResolvedValue({ id: 'd1' }),
      updateDetail: jest.fn().mockResolvedValue({ id: 'd1' }),
      deleteDetail: jest.fn().mockResolvedValue(undefined),
      insertDetailColumn: jest.fn().mockResolvedValue({ id: 'dc1' }),
      updateDetailColumn: jest.fn().mockResolvedValue({ id: 'dc1' }),
      deleteDetailColumn: jest.fn().mockResolvedValue(undefined),
      insertDetailButton: jest.fn().mockResolvedValue({ id: 'db1' }),
      updateDetailButton: jest.fn().mockResolvedValue({ id: 'db1' }),
      deleteDetailButton: jest.fn().mockResolvedValue(undefined),
    } as unknown as MenuRepository;
    return {
      repo,
      invalidate,
      termInvalidate,
      codeInvalidate,
      upsert,
      service: new ManagePlatformService(repo, cache, terms, termCache, codeCache),
    };
  }

  it('메뉴 생성은 저장소에 위임하고 캐시를 무효화한다', async () => {
    const { repo, invalidate, service } = setup();
    await service.createMenu({ name: 'x', path: '/x', menuType: 'SCREEN' });
    expect(repo.insertMenu).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('컬럼·버튼 쓰기도 매번 캐시를 무효화한다', async () => {
    const { invalidate, service } = setup();
    await service.createColumn({ menuId: 'm1', name: 'rank' });
    await service.updateColumn('c1', { gridRank: 2 });
    await service.deleteColumn('c1');
    await service.createButton({ menuId: 'm1', name: 'export', action: 'export', position: 'bottom-right' });
    await service.deleteButton('b1');
    expect(invalidate).toHaveBeenCalledTimes(5);
  });

  it('상세 섹션·자식 컬럼·자식 버튼 쓰기도 매번 캐시를 무효화한다', async () => {
    const { repo, invalidate, service } = setup();
    await service.createDetail({ menuId: 'm1', name: 'codeValues' });
    await service.updateDetail('d1', { searchUrl: '/common-codes/:id' });
    await service.deleteDetail('d1');
    await service.createDetailColumn({ menuDetailId: 'd1', name: 'rank' });
    await service.updateDetailColumn('dc1', { gridRank: 2 });
    await service.deleteDetailColumn('dc1');
    await service.createDetailButton({ menuDetailId: 'd1', name: 'export', action: 'export', position: 'bottom-right' });
    await service.deleteDetailButton('db1');
    expect(repo.deleteDetail).toHaveBeenCalledWith('d1');
    expect(invalidate).toHaveBeenCalledTimes(8);
  });

  it('메뉴 삭제도 캐시를 무효화한다', async () => {
    const { repo, invalidate, service } = setup();
    await service.deleteMenu('m1');
    expect(repo.deleteMenu).toHaveBeenCalledWith('m1');
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('용어 설정은 저장소에 upsert 하고 용어 캐시·메타 캐시를 함께 무효화한다(라벨 baked-in)', async () => {
    const { upsert, invalidate, termInvalidate, service } = setup();
    await service.setTerminology('label', 'brandName', '브랜드');
    expect(upsert).toHaveBeenCalledWith({
      category: 'label',
      name: 'brandName',
      locale: 'ko-KR',
      value: '브랜드',
    });
    expect(termInvalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledTimes(1); // 메타 캐시도 비워야 다음 조회에 새 라벨 반영
  });

  it('캐시 초기화는 메타·용어·공통코드 캐시를 전부 무효화한다(DB 직접 변경 반영)', async () => {
    const { invalidate, termInvalidate, codeInvalidate, service } = setup();
    await service.clearCaches();
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(termInvalidate).toHaveBeenCalledTimes(1);
    expect(codeInvalidate).toHaveBeenCalledTimes(1);
  });
});
