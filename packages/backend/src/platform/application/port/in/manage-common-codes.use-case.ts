import { CommonCode } from '../../../domain/model/common-code';
import {
  CommonCodeDetailChanges,
  CommonCodeGroupChanges,
  CommonCodePatch,
  NewCommonCode,
} from '../../../domain/port/out/common-code-repository';

export const MANAGE_COMMON_CODES_USE_CASE = Symbol('MANAGE_COMMON_CODES_USE_CASE');

/**
 * 공통코드 관리(쓰기) 입력 포트 — 시드·관리 화면이 그룹 CRUD 와 코드값 bulk 저장을 하는 단일 진입점.
 *
 * 역할: 그룹 생성/수정/삭제와 한 그룹의 코드값 변경 묶음 반영을 모은다 — 모든 쓰기가 끝나면 캐시를
 *       무효화한다(코드 캐시 + 메뉴 메타 캐시 — 코드값이 화면 메타에 baked-in 되므로).
 * 운영: 시드와 관리 화면에서만 호출되는 저빈도 쓰기 경로. 코드가 바뀌면 다음 읽기에서 드롭다운·화면이
 *       즉시 반영된다.
 */
export interface ManageCommonCodesUseCase {
  createGroup(input: NewCommonCode): Promise<CommonCode>;
  updateGroup(id: string, patch: CommonCodePatch): Promise<CommonCode | null>;
  deleteGroup(id: string): Promise<void>;

  /**
   * 한 그룹의 코드값 변경 묶음(created/updated/deleted)을 단일 트랜잭션으로 반영한다.
   * 대상 그룹이 없으면 false 를 돌려준다(반영·무효화 없음 — 호출측이 404 안내).
   */
  saveDetails(parentId: string, changes: CommonCodeDetailChanges): Promise<boolean>;

  /** 그룹 변경 묶음을 단일 트랜잭션으로 반영한다 — 관리 화면 마스터 그리드의 bulk 저장 진입점. */
  saveGroups(changes: CommonCodeGroupChanges): Promise<void>;
}
