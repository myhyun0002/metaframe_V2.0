import { Inject, Injectable, Logger } from '@nestjs/common';
import { CommonCode } from '../domain/model/common-code';
import { COMMON_CODE_CACHE, CommonCodeCache } from '../domain/port/out/common-code-cache';
import {
  COMMON_CODE_REPOSITORY,
  CommonCodeDetailChanges,
  CommonCodeGroupChanges,
  CommonCodePatch,
  CommonCodeRepository,
  NewCommonCode,
} from '../domain/port/out/common-code-repository';
import { MENU_CACHE, MenuCache } from '../domain/port/out/menu-cache';
import { ManageCommonCodesUseCase } from './port/in/manage-common-codes.use-case';

/**
 * 공통코드 관리(쓰기) 유스케이스 — 그룹 CRUD·코드값 bulk 를 저장소에 위임하고 캐시를 무효화한다.
 *
 * 역할: 모든 쓰기는 Postgres 저장소(단일 원천)에 반영하고, 끝나면 코드 캐시와 메뉴 메타 캐시를 함께
 *       비운다 — 코드값이 화면 메타(드롭다운 옵션)에 baked-in 되므로 메타 캐시도 같이 비워야
 *       다음 조회에 반영된다. 비즈니스 규칙은 없고 "쓰기 → 무효화" 순서만 보장한다.
 * 운영: 시드·관리 화면에서만 호출되는 저빈도 경로. 무효화가 광범위해도 쓰기가 드물어 비용이 작다.
 */
@Injectable()
export class ManageCommonCodesService implements ManageCommonCodesUseCase {
  private readonly logger = new Logger(ManageCommonCodesService.name);

  constructor(
    @Inject(COMMON_CODE_REPOSITORY) private readonly repository: CommonCodeRepository,
    @Inject(COMMON_CODE_CACHE) private readonly codeCache: CommonCodeCache,
    @Inject(MENU_CACHE) private readonly menuCache: MenuCache,
  ) {}

  async createGroup(input: NewCommonCode): Promise<CommonCode> {
    const group = await this.repository.insertGroup(input);
    await this.invalidate(`그룹 생성 name=${group.name}`);
    return group;
  }

  async updateGroup(id: string, patch: CommonCodePatch): Promise<CommonCode | null> {
    const group = await this.repository.updateGroup(id, patch);
    await this.invalidate(`그룹 수정 id=${id}`);
    return group;
  }

  async deleteGroup(id: string): Promise<void> {
    await this.repository.deleteGroup(id);
    await this.invalidate(`그룹 삭제 id=${id}`);
  }

  async saveDetails(parentId: string, changes: CommonCodeDetailChanges): Promise<boolean> {
    // 없는 그룹에 코드값을 달지 않는다 — 고아 행 방지(호출측이 404 안내).
    const group = await this.repository.findGroupById(parentId);
    if (!group) {
      return false;
    }
    await this.repository.applyDetailChanges(parentId, changes);
    await this.invalidate(
      `코드값 bulk name=${group.name} (+${changes.created.length} ~${changes.updated.length} -${changes.deleted.length})`,
    );
    return true;
  }

  async saveGroups(changes: CommonCodeGroupChanges): Promise<void> {
    await this.repository.applyGroupChanges(changes);
    await this.invalidate(
      `그룹 bulk (+${changes.created.length} ~${changes.updated.length} -${changes.deleted.length})`,
    );
  }

  /** 쓰기 직후 코드 캐시와 메뉴 메타 캐시(tree+screen)를 비워 다음 읽기가 최신으로 다시 조립되게 한다. */
  private async invalidate(reason: string): Promise<void> {
    await this.codeCache.invalidate();
    await this.menuCache.invalidate();
    this.logger.log(`공통코드 변경 → 캐시 무효화 (${reason})`);
  }
}
