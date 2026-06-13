import { Inject, Injectable, Logger } from '@nestjs/common';
import { CrudPermissionProvisioner } from '../../shared/auth/crud-permission-provisioner';
import { CRUD_ACTIONS, crudPermissionKey, crudPermissionName } from '../domain/model/crud-permission';
import {
  MANAGE_AUTH_ACCOUNTS_USE_CASE,
  ManageAuthAccountsUseCase,
} from './port/in/manage-auth-accounts.use-case';

/**
 * CRUD 권한 자동 시드 구현(auth 쪽) — 동적 엔티티가 등록될 때 그 엔티티의 동작 권한 4종을 채운다.
 *
 * 역할: dynamic-entity 가 부르는 확장 포트(CrudPermissionProvisioner)의 auth 구현. 엔티티 이름으로
 *       `{entity}:read/create/update/delete` 4종을 ensurePermission(멱등)으로 시드한다 — 이미 있으면
 *       무변경이라 재등록·재부팅에 안전하다. AuthModule 이 부팅 시 레지스트리에 자기를 등록한다.
 * 운영: 쓰기는 현재 요청 테넌트로 스코프된다(엔티티를 만든 도메인에 권한이 생긴다). 권한이 정의되면
 *       CRUD 가드가 그 엔티티의 동작을 게이트하기 시작한다(opt-in).
 */
@Injectable()
export class AuthCrudPermissionProvisioner implements CrudPermissionProvisioner {
  private readonly logger = new Logger(AuthCrudPermissionProvisioner.name);

  constructor(
    @Inject(MANAGE_AUTH_ACCOUNTS_USE_CASE)
    private readonly accounts: ManageAuthAccountsUseCase,
  ) {}

  provisionForEntity(entityName: string): Promise<void> {
    // 동적 엔티티 생성 경로 — 베이스=엔티티명으로 4키 시드(provisionForBase 단일 구현 재사용).
    return this.provisionForBase(entityName);
  }

  async provisionForBase(base: string): Promise<void> {
    // 동작마다 권한 1행을 멱등 시드 — 이미 있으면 ensurePermission 이 무변경으로 돌려준다.
    for (const action of CRUD_ACTIONS) {
      await this.accounts.ensurePermission({
        key: crudPermissionKey(base, action),
        name: crudPermissionName(base, action),
      });
    }
    this.logger.log(`CRUD 권한 시드 (base=${base}, ${CRUD_ACTIONS.length}종)`);
  }
}
