import { TermCategory, Terminology } from '../../model/terminology';

export const TERMINOLOGY_REPOSITORY = Symbol('TERMINOLOGY_REPOSITORY');

/**
 * 용어 레지스트리 저장소 출력 포트 — terminologies 테이블((category,name,locale)→value)을 다룬다.
 *
 * 역할: 한 locale 의 용어 전부를 읽어 라벨 해석 맵을 만들고(읽기), 빌더가 라벨을 upsert/삭제하게 한다(쓰기).
 * 운영: 읽기는 용어 캐시 미스 때만, 쓰기는 빌더에서만 호출된다(쓰기마다 호출측이 용어+메타 캐시를 무효화).
 */
export interface TerminologyRepository {
  findAll(locale: string): Promise<Terminology[]>;
  /** (category,name,locale) 기준 upsert — 같은 키면 value 만 갱신, 없으면 새 행. */
  upsert(term: Terminology): Promise<void>;
  delete(category: TermCategory, name: string, locale: string): Promise<void>;
}
