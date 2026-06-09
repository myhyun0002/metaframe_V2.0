import { GridPage } from '../../../../shared/query/grid-query';
import { QuerySpec } from '../../../../shared/query/query-spec';
import { CommonCode, CommonCodeDetail } from '../../model/common-code';

export const COMMON_CODE_REPOSITORY = Symbol('COMMON_CODE_REPOSITORY');

/** 그룹 신규 생성 입력 — name 필수, 나머지는 생략 가능. */
export interface NewCommonCode {
  name: string;
  description?: string | null;
  bundle?: string | null;
}

/** 그룹 부분 수정 입력 — 보낸 필드만 갱신한다. */
export type CommonCodePatch = Partial<NewCommonCode>;

/** 코드값 신규 생성 입력 — 소속 그룹은 호출 맥락(parentId 인자)이 정한다. */
export interface NewCommonCodeDetail {
  name: string;
  description: string;
  rank?: number;
}

/** 코드값 부분 수정 입력 — 보낸 필드만 갱신한다. */
export type CommonCodeDetailPatch = Partial<NewCommonCodeDetail>;

/** 한 그룹의 코드값 변경 묶음 — 그리드 bulk 저장 계약 {created, updated, deleted} 의 저장소 표현. */
export interface CommonCodeDetailChanges {
  created: NewCommonCodeDetail[];
  updated: { id: string; patch: CommonCodeDetailPatch }[];
  deleted: string[];
}

/** 그룹 변경 묶음 — 관리 화면 마스터 그리드의 bulk 저장 계약(코드값 묶음과 동형). */
export interface CommonCodeGroupChanges {
  created: NewCommonCode[];
  updated: { id: string; patch: CommonCodePatch }[];
  deleted: string[];
}

/**
 * 공통코드 저장소 출력 포트 — common_codes/common_code_details 두 테이블을 한 모듈 경계 안에서 다룬다.
 *
 * 역할: 그룹·코드값을 읽고(드롭다운·캐시 채움용), 시드·관리 화면이 CRUD/bulk 로 쓰게 한다.
 * 운영: 읽기는 코드 캐시 미스 때, 쓰기는 시드·관리 화면에서만 호출된다(쓰기마다 호출측이 캐시를 무효화).
 *       코드값 bulk 는 단일 트랜잭션으로 반영된다 — 부분 성공이 데이터를 어중간하게 남기지 않는다.
 */
export interface CommonCodeRepository {
  findAllGroups(): Promise<CommonCode[]>;
  /** 그룹 한 페이지를 SQL 푸시다운으로 조회한다(검색·정렬·페이징) — 테넌트 스코프는 구현이 주입한다. */
  findGroupsPage(spec: QuerySpec<CommonCode>): Promise<GridPage<CommonCode>>;
  findGroupById(id: string): Promise<CommonCode | null>;
  findGroupByName(name: string): Promise<CommonCode | null>;
  /** 한 그룹의 코드값 전부(rank 오름차순). */
  findDetails(parentId: string): Promise<CommonCodeDetail[]>;

  insertGroup(input: NewCommonCode): Promise<CommonCode>;
  updateGroup(id: string, patch: CommonCodePatch): Promise<CommonCode | null>;
  /** 그룹 삭제 — 딸린 코드값도 함께 지운다(고아 행 방지). */
  deleteGroup(id: string): Promise<void>;

  /** 한 그룹의 코드값 변경 묶음(created/updated/deleted)을 단일 트랜잭션으로 반영한다. */
  applyDetailChanges(parentId: string, changes: CommonCodeDetailChanges): Promise<void>;

  /** 그룹 변경 묶음을 단일 트랜잭션으로 반영한다 — 삭제 그룹은 딸린 코드값도 함께 지운다. */
  applyGroupChanges(changes: CommonCodeGroupChanges): Promise<void>;
}
