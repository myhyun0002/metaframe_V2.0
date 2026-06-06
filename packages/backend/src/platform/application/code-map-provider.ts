import { Inject, Injectable } from '@nestjs/common';
import { CodeMap, CommonCodeDetail } from '../domain/model/common-code';
import { COMMON_CODE_CACHE, CommonCodeCache } from '../domain/port/out/common-code-cache';
import {
  COMMON_CODE_REPOSITORY,
  CommonCodeRepository,
} from '../domain/port/out/common-code-repository';

/**
 * 그룹명→코드값 목록을 read-through 로 공급하는 application 협력자 — 드롭다운·메타 조립의 공통 입력.
 *
 * 역할: 한 그룹의 코드값(rank 순)을 캐시에서 주고, 미스면 저장소에서 읽어 캐시에 채운다. 없는 그룹은
 *       빈 목록으로 캐시된다 — 그룹이 나중에 생기면 쓰기 무효화가 캐시를 비워 다음 조회에 반영된다.
 * 운영: 코드 캐시 미스 때만 DB 를 읽는 저빈도 경로. 화면 메타 조립(code-combo 옵션 bake-in)과
 *       그룹 상세 조회가 같은 방식으로 코드값을 받게 한 곳에 둔다(중복 정의 방지).
 */
@Injectable()
export class CodeMapProvider {
  constructor(
    @Inject(COMMON_CODE_REPOSITORY) private readonly repository: CommonCodeRepository,
    @Inject(COMMON_CODE_CACHE) private readonly cache: CommonCodeCache,
  ) {}

  /** 한 그룹의 코드값 목록(rank 순)을 read-through 로 준다. 없는 그룹은 빈 목록. */
  async load(group: string): Promise<CommonCodeDetail[]> {
    const cached = await this.cache.getGroup(group);
    if (cached) {
      return cached;
    }
    const found = await this.repository.findGroupByName(group);
    const details = found ? await this.repository.findDetails(found.id) : [];
    await this.cache.setGroup(group, details);
    return details;
  }

  /** 여러 그룹을 그룹명→코드값 맵으로 모아 준다 — 화면 메타 조립이 한 번에 받는 형태. */
  async loadMap(groups: string[]): Promise<CodeMap> {
    const map: CodeMap = {};
    for (const group of groups) {
      map[group] = await this.load(group);
    }
    return map;
  }
}
