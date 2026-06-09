import { CodeMap, CommonCode, CommonCodeDetail } from '../../../domain/model/common-code';
import { GridPage } from '../../../../shared/query/grid-query';

export const LIST_COMMON_CODES_USE_CASE = Symbol('LIST_COMMON_CODES_USE_CASE');

/** 그룹 1건 + 그 코드값 목록(rank 순) — 그룹 상세 조회의 응답 형태. */
export interface CommonCodeGroupDetail extends CommonCode {
  details: CommonCodeDetail[];
}

/**
 * 공통코드 읽기 입력 포트 — 관리 화면·빌더가 그룹 목록과 그룹별 코드값을 조회하는 진입점.
 *
 * 역할: 그룹 목록(이름순)과 그룹 상세(코드값 rank 순)를 준다. 코드값 조회는 read-through 캐시를 탄다.
 *       getCodes 는 여러 그룹을 그룹명으로 한 번에 받는다 — 빌더가 진입 시 드롭다운 선택지를 1회로 싣는다.
 *       listGroupsPage 는 그리드 계약({items,total})으로 그룹 한 페이지를 준다 — 메타 화면의 마스터 그리드용.
 * 운영: 드롭다운 선택지·관리 화면이 부르는 읽기 경로. 쓰기는 ManageCommonCodesUseCase 가 따로 맡는다.
 */
export interface ListCommonCodesUseCase {
  listGroups(): Promise<CommonCode[]>;
  /** 그룹 한 페이지 — 컬럼별 URL 키 쿼리스트링을 화이트리스트로 풀어 SQL 검색·정렬·페이징한다. */
  listGroupsPage(raw: Record<string, string>): Promise<GridPage<CommonCode>>;
  getGroup(id: string): Promise<CommonCodeGroupDetail | null>;
  getCodes(groups: string[]): Promise<CodeMap>;
}
