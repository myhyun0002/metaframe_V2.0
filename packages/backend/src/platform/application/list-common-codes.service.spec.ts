import { CommonCodeRepository } from '../domain/port/out/common-code-repository';
import { CodeMapProvider } from './code-map-provider';
import { ListCommonCodesService } from './list-common-codes.service';

describe('ListCommonCodesService', () => {
  function setup() {
    const repo = {
      findAllGroups: jest.fn().mockResolvedValue([]),
      findGroupById: jest.fn().mockResolvedValue(null),
    } as unknown as CommonCodeRepository;
    const codeMap = {
      load: jest.fn().mockResolvedValue([]),
      loadMap: jest.fn().mockResolvedValue({ ALIGNMENT: [], SEARCH_OPER: [] }),
    } as unknown as CodeMapProvider;
    return { codeMap, service: new ListCommonCodesService(repo, codeMap) };
  }

  it('getCodes 는 중복 그룹명을 한 번만 read-through 에 넘긴다', async () => {
    const { codeMap, service } = setup();
    await service.getCodes(['ALIGNMENT', 'SEARCH_OPER', 'ALIGNMENT']);
    expect(codeMap.loadMap).toHaveBeenCalledWith(['ALIGNMENT', 'SEARCH_OPER']);
  });

  it('listGroupsPage 는 이름 필터·기본 이름순 정렬로 {items,total} 한 페이지를 낸다', async () => {
    const { service } = setup();
    const repo = (service as unknown as { repository: CommonCodeRepository }).repository;
    (repo.findAllGroups as jest.Mock).mockResolvedValue([
      { id: '2', name: 'STATUS', description: '상태', bundle: null },
      { id: '1', name: 'ALIGNMENT', description: '정렬', bundle: null },
      { id: '3', name: 'SEARCH_OPER', description: '연산자', bundle: null },
    ]);
    const page = await service.listGroupsPage({
      filters: [{ field: 'name', op: 'like', value: 's' }],
    });
    // like 's' → STATUS·SEARCH_OPER 만, name asc 정렬.
    expect(page.total).toBe(2);
    expect(page.items.map((g) => g.name)).toEqual(['SEARCH_OPER', 'STATUS']);
  });
});
