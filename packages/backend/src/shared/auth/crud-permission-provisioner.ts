/**
 * CRUD 권한 자동 시드 확장 포트 — 동적 엔티티가 생길 때 그 엔티티의 동작 권한을 채우는 지점.
 *
 * 무엇: dynamic-entity 가 auth 를 직접 import 하지 않도록(L1 모듈 경계) 역전한 out-port + 1-슬롯 레지스트리.
 *       dynamic-entity 는 엔티티 등록 시 이 포트로 `provisionForEntity` 만 부르고, 실제 권한 시드는
 *       AuthModule 이 등록한 구현이 맡는다(StoragePortRegistry 동형).
 * 운영: PlatformModule 이 레지스트리를 싱글턴으로 제공하고(auth·dynamic-entity 가 같은 인스턴스 공유),
 *       AuthModule 이 부팅 시 자기 구현을 register 한다. 인증 미도입 호스트는 미등록이라 no-op — 엔티티는
 *       권한 없이 등록되고 CRUD 가드는 무가드(파리티).
 */

/**
 * CRUD 권한 프로비저너 — 권한 베이스(엔티티명 또는 화면명)를 받아 그 베이스의 동작 권한 4종을 멱등 시드한다(현재 테넌트 스코프).
 *  - `provisionForEntity`: 동적 엔티티 생성 경로가 부른다(기존 계약·base=엔티티명).
 *  - `provisionForBase`: 시드/코드가 임의 화면 키를 카탈로그에 미리 올리고 싶을 때 명시 호출한다(범용 권한 선언).
 */
export interface CrudPermissionProvisioner {
  provisionForEntity(entityName: string): Promise<void>;
  provisionForBase(base: string): Promise<void>;
}

/** dynamic-entity 가 주입받는 프로비저너 토큰 — PlatformModule 이 레지스트리를 이 토큰으로 노출한다. */
export const CRUD_PERMISSION_PROVISIONER = Symbol('CRUD_PERMISSION_PROVISIONER');

/**
 * 1-슬롯 프로비저너 레지스트리 — 구현이 등록되면 위임하고, 없으면 아무것도 하지 않는다(no-op).
 * AuthModule 이 자기 구현 하나를 register 한다 — 둘 이상 등록은 조립 실수라 거부한다.
 */
export class CrudPermissionProvisionerRegistry implements CrudPermissionProvisioner {
  private impl: CrudPermissionProvisioner | null = null;

  register(impl: CrudPermissionProvisioner): void {
    if (this.impl) {
      throw new Error('CRUD 권한 프로비저너가 이미 등록돼 있어요 — 구현은 하나만 등록하세요.');
    }
    this.impl = impl;
  }

  async provisionForEntity(entityName: string): Promise<void> {
    // 미등록(인증 미도입)이면 no-op — 엔티티는 권한 없이 등록되고 가드는 무가드(파리티).
    await this.impl?.provisionForEntity(entityName);
  }

  async provisionForBase(base: string): Promise<void> {
    // 미등록이면 no-op(파리티) — 등록된 구현이 있으면 그 베이스의 4키를 멱등 시드한다.
    await this.impl?.provisionForBase(base);
  }
}
