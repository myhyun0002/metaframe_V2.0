/**
 * 탭바 엔진 공개 표면 — 다중 탭(열린 화면) 상태·동작을 한 곳에서 내보낸다.
 *
 * 역할: 소비측(셸·탭바 UI)이 탭 상태를 쓸 때 들어오는 진입점. 순수 모델(정렬·닫기·고정·이동)과
 * 클라이언트 런타임(Provider·라우트 추적·영속)을 함께 묶는다.
 */

export * from './tabs-model';
export { TabsProvider, useTabs } from './tabs-store';
