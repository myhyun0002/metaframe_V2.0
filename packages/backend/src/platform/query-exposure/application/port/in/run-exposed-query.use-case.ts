import { ExposedQueryPage } from '../../../domain/model/exposed-query';

/** 노출 쿼리 실행 유스케이스 DI 토큰. */
export const RUN_EXPOSED_QUERY_USE_CASE = Symbol('RUN_EXPOSED_QUERY_USE_CASE');

/**
 * 노출 쿼리 실행 in-port — 등록된 쿼리 이름과 raw 검색/정렬/페이징 파라미터를 받아 한 페이지를 돌려준다.
 * 미등록 이름이면 null(컨트롤러가 404 로 안내). 응답은 /data/:entity 와 동형({items,total}).
 */
export interface RunExposedQueryUseCase {
  run(name: string, raw: Record<string, string>): Promise<ExposedQueryPage | null>;
}
