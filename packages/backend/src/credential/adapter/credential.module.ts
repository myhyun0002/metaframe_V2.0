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

// 다른 모듈이 CredentialStore 를 주입받을 때 쓰는 공개 토큰·타입 — .module.ts 가 모듈 간 공개 조립 지점이라
// 여기서 re-export 한다(내부 도메인 경로 직접 import 대신·모듈 경계 규칙 준수). 키 값은 런타임에만 읽는다.
export { CREDENTIAL_STORE } from '../domain/port/out/credential-store';
export type { CredentialStore } from '../domain/port/out/credential-store';
