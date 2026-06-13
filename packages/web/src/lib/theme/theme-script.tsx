import { DEFAULT_THEME_PREFERENCES, THEME_STORAGE_KEY } from './preferences';

/**
 * FOUC 방지 스크립트 — 하이드레이션 전에 저장된 다크/둥근/폰트 설정을 문서 루트에 즉시 박는다.
 *
 * 역할: 페이지가 처음 그려지기 전(React 마운트 전) localStorage 의 테마 프리퍼런스를 읽어 `.dark` 클래스·
 * `data-theme`·`--radius`·`--font-size-base` 를 설정한다. 다크로 저장돼 있는데 라이트로 한 번 깜빡이는
 * 현상(FOUC)을 막는다. 포인트 컬러 11단계 파생은 라이브러리가 필요해 여기선 하지 않고(번들 전 구간) Provider 가
 * 마운트 즉시 채운다 — 가장 눈에 띄는 배경 깜빡임만 선제로 차단한다.
 * 운영: 루트 레이아웃 <head>(또는 body 최상단)에 한 번 렌더한다. 스크립트는 동기 실행이라 차단 위험이 작다.
 */

/** 인라인 스크립트 본문을 만든다 — 저장 키·기본값을 직렬화해 브라우저에서 동기 실행한다. */
function buildScript(storageKey: string): string {
  const fallback = JSON.stringify({
    mode: DEFAULT_THEME_PREFERENCES.mode,
    builtinType: DEFAULT_THEME_PREFERENCES.builtinType,
    radius: DEFAULT_THEME_PREFERENCES.radius,
    fontSize: DEFAULT_THEME_PREFERENCES.fontSize,
  });
  return `(function(){try{
var k=${JSON.stringify(storageKey)};
var d=${fallback};
var s=localStorage.getItem(k);
var p=s?Object.assign({},d,JSON.parse(s)):d;
var dark=p.mode==='dark'||(p.mode==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);
var r=document.documentElement;
r.classList.toggle('dark',dark);
if(p.builtinType)r.dataset.theme=p.builtinType;
if(typeof p.radius==='number')r.style.setProperty('--radius',p.radius+'rem');
if(typeof p.fontSize==='number')r.style.setProperty('--font-size-base',p.fontSize+'px');
}catch(e){}})();`;
}

export function ThemeScript({ storageKey = THEME_STORAGE_KEY }: { storageKey?: string }) {
  return (
    <script
      // 동기 인라인 스크립트 — 페이지 paint 전에 다크/둥근/폰트를 적용해 깜빡임을 막는다.
      dangerouslySetInnerHTML={{ __html: buildScript(storageKey) }}
    />
  );
}
