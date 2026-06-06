import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Credential } from '../../../domain/model/credential';
import { CredentialStore } from '../../../domain/port/out/credential-store';
import { ApiCredentialOrmEntity } from './api-credential.orm-entity';

/**
 * CredentialStore 포트의 TypeORM(Postgres) 아웃바운드 어댑터 — API 키를 런타임에 읽어주는 유일한 통로.
 *
 * 역할: active 인 (provider, name) 행의 값을 도메인 Credential 로 돌려준다(로컬 dev — 평문 저장).
 * 키 값은 민감정보이므로 어디에도 로그로 남기지 않는다.
 * 운영: 외부 API 어댑터가 호출할 때마다 DB 를 읽는다(캐시 없음). 행이 없거나 비활성이면 null 을 돌려주고,
 *   호출 측이 "크레덴셜 누락"으로 처리한다. 읽기 전용이라 몇 번 호출해도 안전하다.
 */
@Injectable()
export class TypeOrmCredentialStore implements CredentialStore {
  constructor(
    @InjectRepository(ApiCredentialOrmEntity)
    private readonly repository: Repository<ApiCredentialOrmEntity>,
  ) {}

  async get(provider: string, name: string): Promise<Credential | null> {
    // active 인 행만 본다 — 폐기된 키(active=false)는 없는 것으로 취급.
    const entity = await this.repository.findOne({ where: { provider, name, active: true } });
    if (!entity) {
      // 행이 없으면 호출 측이 누락으로 판단하도록 null 반환(여기서 던지지 않는다).
      return null;
    }
    // DB 행을 도메인 Credential 로 복원. meta 가 없으면 빈 객체로 채운다.
    return Credential.of({
      provider: entity.provider,
      name: entity.name,
      value: entity.value,
      meta: entity.meta ?? {},
    });
  }
}
