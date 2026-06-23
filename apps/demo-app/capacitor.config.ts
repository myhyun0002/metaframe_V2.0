import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor 설정 — 데모 앱을 iOS/Android 네이티브 셸로 감쌀 때의 식별자·웹 자산 경로.
 * webDir 는 vite build 산출물('dist') — `cap sync` 가 이를 네이티브 프로젝트로 복사한다.
 * 네이티브 프로젝트(ios/·android/)는 L2 가 소유한다(데모는 빌드 레벨 검증까지·ADR 0113 §2).
 */
const config: CapacitorConfig = {
  appId: 'com.metaframe.demoapp',
  appName: 'metaframe demo app',
  webDir: 'dist',
};

export default config;
