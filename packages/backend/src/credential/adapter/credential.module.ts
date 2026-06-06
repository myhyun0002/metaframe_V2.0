import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CREDENTIAL_STORE } from '../domain/port/out/credential-store';
import { ApiCredentialOrmEntity } from './out/persistence/api-credential.orm-entity';
import { TypeOrmCredentialStore } from './out/persistence/typeorm-credential-store';

/**
 * credential 모듈 — 외부 API 키 보관소(api_credential 테이블)를 CredentialStore 포트로 노출하는
 * 프레임워크 공통 모듈. 어떤 서비스든 외부 API 키가 필요하면 이 모듈을 import 하고
 * CREDENTIAL_STORE 토큰으로 주입받는다(값은 런타임에만 읽는다 — 로그·노출 금지).
 *
 * 운영: 소비 앱의 autoLoadEntities 가 forFeature 의 ApiCredentialOrmEntity 를 DB 연결에 합류시킨다.
 * 키 행 투입은 앱 밖(운영자)에서 하고, 앱은 읽기만 한다.
 */
@Module({
  imports: [TypeOrmModule.forFeature([ApiCredentialOrmEntity])],
  providers: [{ provide: CREDENTIAL_STORE, useClass: TypeOrmCredentialStore }],
  exports: [CREDENTIAL_STORE],
})
export class CredentialModule {}
