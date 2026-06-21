import { Module, Provider } from '@nestjs/common';
import { PlatformModule } from '../../adapter/platform.module';
import { RunExposedQueryService } from '../application/run-exposed-query.service';
import { RUN_EXPOSED_QUERY_USE_CASE } from '../application/port/in/run-exposed-query.use-case';
import { ExposedQueryRegistry } from '../exposed-query-registry';
import { QueryController } from './in/web/query.controller';

/**
 * query-exposure 모듈 조립 — 등록된 (조인) 쿼리를 표준 그리드 읽기 화면으로 노출하는 층(opt-in).
 *
 * 무엇: ExposedQueryRegistry(화이트리스트 등록·조회)와 GET /query/:name 컨트롤러를 묶는다. 쿼리 *구조*는
 *       소비측이 부팅 시 register 로 붙이고(L1 구체 쿼리 0건), 사용자 입력은 검색·정렬·페이징뿐이다.
 * 운영: PlatformModule 의 테넌트 해석(domain_id)을 공유해 같은 테넌트 행만 조회한다. 레지스트리는
 *       싱글턴으로 export 해 소비 앱이 주입받아 자기 엔티티 join 을 등록한다(확장 지점). 새 엔진 0 —
 *       기존 query-runner 실행기·grid-to-spec 검색/정렬/페이징을 그대로 재사용한다.
 */
const providers: Provider[] = [
  // 노출 쿼리 화이트리스트 — 소비측이 부팅 시 등록하고 유스케이스가 조회한다(ActionRegistry 동형 확장점).
  ExposedQueryRegistry,
  { provide: RUN_EXPOSED_QUERY_USE_CASE, useClass: RunExposedQueryService },
];

@Module({
  imports: [PlatformModule],
  controllers: [QueryController],
  providers,
  // 소비 앱이 ExposedQueryRegistry 를 주입받아 자기 (조인) 쿼리를 등록한다(확장 지점).
  exports: [ExposedQueryRegistry],
})
export class QueryExposureModule {}
