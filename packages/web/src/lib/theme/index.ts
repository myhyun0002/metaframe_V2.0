/**
 * 테마 엔진 공개 표면 — 동적 테마(프리셋·다크·둥근·폰트)를 한 곳에서 내보낸다.
 *
 * 역할: 소비측(앱 셸·설정 드로어)이 테마 엔진을 쓸 때 들어오는 진입점. 순수 모듈(색 파생·프리셋·
 * 프리퍼런스 정규화)과 클라이언트 런타임(Provider·CSS 변수 주입·FOUC 스크립트)을 함께 묶는다.
 */

export * from './colors';
export * from './presets';
export * from './preferences';
export * from './apply-theme';
export { ThemeProvider, useTheme } from './theme-provider';
export { ThemeScript } from './theme-script';
