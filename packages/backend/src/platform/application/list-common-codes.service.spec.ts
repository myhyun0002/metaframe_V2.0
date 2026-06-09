import { CommonCodeRepository } from '../domain/port/out/common-code-repository';
import { CodeMapProvider } from './code-map-provider';
import { ListCommonCodesService } from './list-common-codes.service';

describe('ListCommonCodesService', () => {
  function setup() {
    const repo = {
      findAllGroups: jest.fn().mockResolvedValue([]),
      findGroupsPage: jest.fn().mockResolvedValue({ items: [], total: 0 }),
      findGroupById: jest.fn().mockResolvedValue(null),
    } as unknown as CommonCodeRepository;
    const codeMap = {
      load: jest.fn().mockResolvedValue([]),
      loadMap: jest.fn().mockResolvedValue({ ALIGNMENT: [], SEARCH_OPER: [] }),
    } as unknown as CodeMapProvider;
    return { repo, codeMap, service: new ListCommonCodesService(repo, codeMap) };
  }

  it('getCodes 는 중복 그룹명을 한 번만 read-through 에 넘긴다', async () => {
    const { codeMap, service } = setup();
    await service.getCodes(['ALIGNMENT', 'SEARCH_OPER', 'ALIGNMENT']);
    expect(codeMap.loadMap).toHaveBeenCalledWith(['ALIGNMENT', 'SEARCH_OPER']);
  });

  it('listGroupsPage 는 URL키를 화이트리스트 QuerySpec 으로 바꿔 저장소 SQL 페이지에 위임한다', async () => {
    const { repo, service } = setup();
    const expected = { items: [{ id: '1', name: 'STATUS', description: null, bundle: null }], total: 1 };
    (repo.findGroupsPage as jest.Mock).mockResolvedValue(expected);

    const page = await service.listGroupsPage({ name: 's' });

    expect(page).toBe(expected);
    expect(repo.findGroupsPage).toHaveBeenCalledWith({
      where: [{ field: 'name', op: 'ilike', value: '%s%' }],
      orderBy: [{ field: 'name', dir: 'asc' }],
      page: undefined,
      size: 20,
    });
  });
});
