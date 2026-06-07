/**
 * PostCSS 설정. Tailwind v4 는 전용 PostCSS 플러그인 하나로 동작한다(별도 tailwind.config 불필요 —
 * 토큰·콘텐츠 탐지는 globals.css 의 @theme 와 자동 스캔이 담당).
 */
const config = {
  plugins: {
    '@tailwindcss/postcss': {},
  },
};

export default config;
