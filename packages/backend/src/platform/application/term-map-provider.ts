import { Inject, Injectable } from '@nestjs/common';
import { buildTermMap, TermMap } from '../domain/model/terminology';
import { TERMINOLOGY_CACHE, TerminologyCache } from '../domain/port/out/terminology-cache';
import {
  TERMINOLOGY_REPOSITORY,
  TerminologyRepository,
} from '../domain/port/out/terminology-repository';

/**
 * 라벨 해석용 용어 맵을 read-through 로 공급하는 application 협력자 — 메타 조립 경로의 공통 입력.
 *
 * 역할: 한 locale 의 용어 맵을 캐시에서 주고, 미스면 저장소에서 전량을 읽어 맵으로 만들어 캐시에 채운다.
 * 트리·화면 메타 두 유스케이스가 같은 방식으로 맵을 받게 한 곳에 둔다(중복 정의 방지).
 * 운영: 메타 캐시 미스 때만 호출되는 저빈도 경로 — 데이터 쿼리(resource_url)와는 무관하다.
 */
@Injectable()
export class TermMapProvider {
  constructor(
    @Inject(TERMINOLOGY_REPOSITORY) private readonly repository: TerminologyRepository,
    @Inject(TERMINOLOGY_CACHE) private readonly cache: TerminologyCache,
  ) {}

  async load(locale: string): Promise<TermMap> {
    const cached = await this.cache.getMap(locale);
    if (cached) {
      return cached;
    }
    const terms = await this.repository.findAll(locale);
    const map = buildTermMap(terms);
    await this.cache.setMap(locale, map);
    return map;
  }
}
