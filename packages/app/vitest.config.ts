import { defineConfig } from 'vitest/config';

/**
 * 앱 셸 순수 로직 단위 테스트 설정 — 화면 레지스트리·표면 해석·네비 변환의 핵심 사실을 못박는 스파이크.
 * DOM·네트워크 없이 node 환경에서 돈다(순수 함수만 테스트·§3.14). 컴포넌트 렌더 검증은 데모 빌드+사용자(§5.2).
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts'],
  },
});
