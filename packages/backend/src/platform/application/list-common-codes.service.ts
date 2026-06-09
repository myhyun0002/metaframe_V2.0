import { Inject, Injectable } from '@nestjs/common';
import { GridPage } from '../../shared/query/grid-query';
import { gridRawToSpec } from '../../shared/query/grid-to-spec';
import {
  CodeMap,
  CommonCode,
  COMMON_CODE_GRID_SPEC,
} from '../domain/model/common-code';
import {
  COMMON_CODE_REPOSITORY,
  CommonCodeRepository,
} from '../domain/port/out/common-code-repository';
import { CodeMapProvider } from './code-map-provider';
import {
  CommonCodeGroupDetail,
  ListCommonCodesUseCase,
} from './port/in/list-common-codes.use-case';

/**
 * 공통코드 읽기 유스케이스 — 그룹 목록과 그룹 상세(코드값)를 조회한다.
 *
 * 역할: 그룹 목록은 저장소에서 바로 읽고(그룹 머리 행은 가벼움), 그룹 상세의 코드값은 CodeMapProvider
 *       read-through 를 태워 캐시를 채운다 — 같은 그룹을 쓰는 드롭다운·메타 조립이 캐시 적중을 본다.
 * 운영: 관리 화면·빌더가 부르는 읽기 경로. 비즈니스 규칙 없음.
 */
@Injectable()
export class ListCommonCodesService implements ListCommonCodesUseCase {
  constructor(
    @Inject(COMMON_CODE_REPOSITORY) private readonly repository: CommonCodeRepository,
    private readonly codeMap: CodeMapProvider,
  ) {}

  listGroups(): Promise<CommonCode[]> {
    return this.repository.findAllGroups();
  }

  // 그룹 목록을 그리드 계약({items,total})으로 — URL 키 화이트리스트를 QuerySpec 으로 바꿔 SQL 로 내린다.
  listGroupsPage(raw: Record<string, string>): Promise<GridPage<CommonCode>> {
    return this.repository.findGroupsPage(gridRawToSpec(raw, COMMON_CODE_GRID_SPEC));
  }

  async getGroup(id: string): Promise<CommonCodeGroupDetail | null> {
    const group = await this.repository.findGroupById(id);
    if (!group) {
      return null;
    }
    // 코드값은 그룹명 키 read-through 로 읽는다 — 이 조회가 곧 캐시를 데운다.
    const details = await this.codeMap.load(group.name);
    return { ...group, details };
  }

  // 여러 그룹을 그룹명→코드값 맵으로 — 중복 그룹명은 한 번만 읽는다. 없는 그룹은 빈 목록.
  getCodes(groups: string[]): Promise<CodeMap> {
    return this.codeMap.loadMap([...new Set(groups)]);
  }
}
