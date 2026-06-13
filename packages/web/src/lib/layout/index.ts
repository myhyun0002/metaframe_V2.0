/**
 * 레이아웃 엔진 공개 표면 — 셸 배치 프리퍼런스(모드·헤더·사이드바)를 한 곳에서 내보낸다.
 *
 * 역할: 소비측(앱 셸·설정 드로어)이 레이아웃 배치를 쓸 때 들어오는 진입점. 순수 모듈(타입·상수·정규화)과
 * 클라이언트 런타임(Provider·반응형 판정)을 함께 묶는다. 테마 엔진(lib/theme)과 짝을 이룬다.
 */

export * from './preferences';
export { LayoutProvider, useLayout } from './layout-provider';
