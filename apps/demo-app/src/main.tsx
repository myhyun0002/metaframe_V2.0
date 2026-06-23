import React from 'react';
import { createRoot } from 'react-dom/client';
import { MetaApp } from '@metaframe/app';

/* Ionic 코어 CSS(필수) + 권장 CSS — 컴포넌트 기본 스타일·구조·타이포. 토큰 매핑(theme.css)이 그 위에 색을 입힌다. */
import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';

/* 색·폰트(web 토큰) + Ionic 매핑 + 유순한 톤 합본 */
import './theme.css';

/*
 * 데모 호스트 진입 — @metaframe/app 의 MetaApp 셸에 설정과 화면 glob 를 넘겨 부팅한다(L2 가 하는 일의 시연).
 * 화면 glob 는 정적 리터럴이라 빌드 시점에 여기서 확정된다(셸이 강제 못 하는 등록 측 책임·ADR 0113 §2).
 * 표면(VITE_APP_SURFACE)을 주면 그 표면 전용(+전 표면) 메뉴만 받는다 — 표면 분기 시연.
 */
const screens = import.meta.glob('./screens/*.tsx');

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MetaApp
      config={{
        brandName: 'metaframe 데모',
        tagline: '메타 주도 모바일 셸',
        apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000',
        defaultSurface: import.meta.env.VITE_APP_SURFACE || undefined,
        homePath: '/app/home',
      }}
      screens={screens}
    />
  </React.StrictMode>,
);
