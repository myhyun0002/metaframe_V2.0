import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * 데모 호스트 앱 Vite 설정. react(JSX)와 tailwindcss(v4)를 켠다 — tailwindcss 는 공유 tokens.css 의
 * @theme 블록(모션·그림자 토큰)을 :root 변수로 컴파일하려고 쓴다(색·폰트 단일 출처 공유·ADR 0113 §3).
 * webDir 산출물은 'dist'(Capacitor 가 복사) — vite 기본 outDir.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 4002 },
});
