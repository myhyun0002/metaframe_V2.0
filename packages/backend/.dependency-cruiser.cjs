/**
 * dependency-cruiser — @metaframe/backend 모듈 경계 강제 (빌드 게이트).
 * 경계 위반은 코드 리뷰가 아니라 이 게이트가 빌드 단계에서 막는다.
 *
 * 규칙 요약:
 *  1) no-cross-module-internal : 다른 모듈의 domain/adapter 직접 import 금지.
 *                                모듈 간 진입점은 application/port/in 공개 인터페이스만.
 *  2) domain-stays-pure        : 순수 도메인은 프레임워크/인프라(npm) import 금지.
 *  3) domain-no-outward        : 의존성은 안쪽으로만 (domain → application/adapter 금지).
 *  4) application-no-adapter   : application은 adapter를 모름 (포트로만 소통).
 *  5) no-circular              : 모듈/파일 순환 금지.
 *  6) shared-is-foundation     : 공유 레이어는 어떤 피처 모듈도 의존하지 않는다(아래로만).
 */
module.exports = {
  forbidden: [
    {
      name: 'framework-knows-no-service',
      comment:
        '프레임워크(L1)는 서비스(L2)를 모른다 — apps/ 쪽 코드를 어떤 경로로도 import 금지(§8.1).',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: 'apps/' },
    },
    {
      name: 'no-cross-module-internal',
      comment:
        '다른 모듈의 domain/adapter 내부를 직접 import 금지. ' +
        '모듈 간에는 application/port/in 의 공개 인터페이스만 호출한다. ' +
        '예외: 다른 모듈의 NestJS 모듈 파일(*.module.ts)은 in-port 를 export 하는 ' +
        '공개 조립 지점이라 DI 배선 위해 import 를 허용한다(내부 어댑터는 여전히 금지). ' +
        '통합 테스트(*.int-spec.ts)는 여러 모듈을 실제로 조립하는 컴포지션 루트라 예외다.',
      severity: 'error',
      from: { path: '^src/([^/]+)/', pathNot: '\\.int-spec\\.ts$' },
      to: {
        path: '^src/([^/]+)/(domain|adapter)/',
        pathNot: ['^src/$1/', '\\.module\\.ts$'],
      },
    },
    {
      name: 'domain-stays-pure',
      comment: '순수 도메인은 NestJS·ORM·캐시 등 프레임워크/인프라를 몰라야 한다.',
      severity: 'error',
      from: { path: '^src/[^/]+/domain/' },
      to: { path: 'node_modules/(@nestjs/|typeorm|@nestjs|ioredis)' },
    },
    {
      name: 'domain-no-outward',
      comment: '의존성은 안쪽으로만. domain은 application/adapter를 의존하지 않는다.',
      severity: 'error',
      from: { path: '^src/[^/]+/domain/' },
      to: { path: '^src/[^/]+/(application|adapter)/' },
    },
    {
      name: 'application-no-adapter',
      comment: 'application은 adapter 구현을 모른다. 포트(인터페이스)로만 소통한다.',
      severity: 'error',
      from: { path: '^src/[^/]+/application/' },
      to: { path: '^src/[^/]+/adapter/' },
    },
    {
      name: 'dynamic-entity-is-internal',
      comment:
        '동적 엔티티 엔진(platform/dynamic-entity)은 platform 내부 서브트리 — 다른 모듈이 ' +
        'import 금지(프론트는 HTTP 로만 소비). 모듈 파일은 컴포지션 루트 배선용으로 허용.',
      severity: 'error',
      from: { path: '^src/', pathNot: ['^src/(platform/|index\\.ts$)', '\\.int-spec\\.ts$'] },
      to: { path: '^src/platform/dynamic-entity/', pathNot: '\\.module\\.ts$' },
    },
    {
      name: 'dynamic-entity-domain-pure',
      comment: '동적 엔티티 도메인(중첩 서브트리)도 프레임워크/인프라를 몰라야 한다.',
      severity: 'error',
      from: { path: '^src/platform/dynamic-entity/domain/' },
      to: { path: 'node_modules/(@nestjs/|typeorm|@nestjs|ioredis)' },
    },
    {
      name: 'dynamic-entity-domain-no-outward',
      comment: '동적 엔티티 도메인은 application/adapter 를 의존하지 않는다(안쪽으로만).',
      severity: 'error',
      from: { path: '^src/platform/dynamic-entity/domain/' },
      to: { path: '^src/platform/(dynamic-entity/)?(application|adapter)/' },
    },
    {
      name: 'dynamic-entity-application-no-adapter',
      comment: '동적 엔티티 application 은 어댑터 구현을 모른다(포트로만 소통).',
      severity: 'error',
      from: { path: '^src/platform/dynamic-entity/application/' },
      to: { path: '^src/platform/(dynamic-entity/)?adapter/' },
    },
    {
      name: 'dynamic-store-isolated',
      comment:
        '전용 DataSource·private buildMetadatas 는 dynamic-entity 어댑터(out/dynamic) 한 곳 — ' +
        '그 구현을 다른 위치가 직접 import 하지 못한다(포트로만).',
      severity: 'error',
      from: { path: '^src/', pathNot: ['^src/platform/dynamic-entity/adapter/', '\\.int-spec\\.ts$'] },
      to: { path: '^src/platform/dynamic-entity/adapter/out/dynamic/' },
    },
    {
      name: 'no-circular',
      comment: '모듈/파일 간 순환 의존 금지.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'shared-is-foundation',
      comment:
        '공유 레이어(src/shared)는 피처 모듈을 의존하지 않는다. ' +
        '토대는 아래로만 흐른다 — 재사용·추출 가능하게 유지.',
      severity: 'error',
      from: { path: '^src/shared/' },
      to: { path: '^src/(?!shared)[^/]+/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      extensions: ['.ts', '.js', '.json'],
    },
  },
};
