/**
 * dependency-cruiser — 데모 호스트 앱(apps/demo)의 소비 경계 강제 (빌드 게이트).
 * 루트 `npm run depcruise` 가 backend 규칙과 함께 항상 돌린다 — 데모가 깨지면 같은 표면을
 * 소비하는 repo 밖 L2 도 깨진다는 조기 감지기다.
 *
 * 규칙 요약:
 *  1) demo-backend-entry-only : 데모→backend 는 `@metaframe/backend` 루트 진입점(dist/index.js)만.
 *                               딥 경로·상대경로로 packages/backend 내부를 뚫는 import 금지.
 *  2) demo-web-source-only    : 데모→web 은 `@metaframe/web`(/*) = src 공개 표면만.
 *                               src 밖(설정·패키지 내부)을 뚫는 import 금지.
 *  (packages/* → apps/ 역참조 금지는 backend 의 framework-knows-no-service 규칙이 강제한다.)
 */
module.exports = {
  forbidden: [
    {
      name: 'demo-backend-entry-only',
      comment:
        '데모는 @metaframe/backend 루트 진입점만 소비한다 — dist 딥 경로·src 상대경로 import 는 ' +
        '계약 밖(소비측과 같은 규칙).',
      severity: 'error',
      from: { path: '^apps/demo/' },
      to: { path: '^packages/backend/', pathNot: '^packages/backend/dist/index\\.js$' },
    },
    {
      name: 'demo-web-source-only',
      comment:
        '데모는 @metaframe/web 공개 표면(src 하위 서브패스)만 소비한다 — src 밖 내부 파일 import 금지.',
      severity: 'error',
      from: { path: '^apps/demo/' },
      to: { path: '^packages/web/', pathNot: '^packages/web/src/' },
    },
    {
      name: 'no-circular',
      comment: '데모 파일 간 순환 의존 금지.',
      severity: 'error',
      from: { path: '^apps/demo/' },
      to: { circular: true },
    },
  ],
  options: {
    // 데모의 "packages 로 들어가는 간선"만 본다 — 패키지 내부 그래프는 backend 자체 게이트가 검사한다.
    doNotFollow: { path: 'node_modules|^packages/' },
    exclude: { path: '\\.next' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.json'],
    },
  },
};
