'use client';

import * as React from 'react';
import { LayoutDashboard, type LucideIcon } from 'lucide-react';

/**
 * 아이콘 키 → 아이콘 렌더 컴포넌트(동적 해석) — 메타의 아이콘 키를 화면 어디서나 같은 규칙으로 그린다.
 *
 * 역할: lucide 전체 모듈을 지연 로드(1회·청크 분리)해 kebab 키 → 컴포넌트 카탈로그를 만든다. 그래서
 *  lucide 에 있는 키(1,500+)는 시드·코드 수정 없이 그대로 선택·렌더된다(코드 0). 아이콘 피커(icon-picker)도
 *  이 카탈로그(useLucideCatalog)에서 선택지 목록을 얻는다 — 키 목록·해석 규칙의 단일 출처.
 * 운영: 못 찾는 키는 fallback 으로 처리한다 — 'default'(셸: 기본 아이콘)·'none'(버튼·콤보: 아이콘 생략).
 *  지연 로드 전 한 프레임은 fallback 이 잠깐 보일 수 있다(아이콘 한정이라 시각 영향 미미).
 */

/** 셸(사이드바·⌘K)의 아이콘 없는/모르는 메뉴가 받는 기본 아이콘 — 정적 import 라 즉시 그려진다. */
export const DEFAULT_ICON = LayoutDashboard;

// lucide 카탈로그 캐시 — 처음 필요할 때 한 번만 만든다(이후 동기 조회).
// catalog: kebab 키 → 컴포넌트(이름 전수). keys: 피커가 열거할 정렬된 kebab 키 목록.
let catalog: Map<string, LucideIcon> | null = null;
let catalogKeys: string[] = [];
let lucideLoading: Promise<void> | null = null;

// lucide export 이름(PascalCase) → kebab 키. 'AArrowDown'→'a-arrow-down'·'Axis3d'→'axis-3d'·
// 'Grid2x2'→'grid-2x2'(숫자 사이 글자는 안 끊는다). 공식 kebab 목록(dynamicIconImports)과 전수 일치 확인됨.
function toKebab(pascal: string): string {
  return pascal
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z0-9])/g, '$1-$2')
    .replace(/([a-zA-Z]{2})(\d)/g, '$1-$2')
    .toLowerCase();
}

// lucide kebab 키('list-tree') → export 이름('ListTree'). 카탈로그에 없는 변형 표기의 폴백 해석용.
function pascalCase(key: string): string {
  return key
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function loadLucide(): Promise<void> {
  lucideLoading ??= import('lucide-react').then((mod) => {
    // 'icons' 가 정식 키→컴포넌트 맵이고, 구버전 호환으로 모듈 자체도 폴백으로 둔다.
    const icons = ((mod as Record<string, unknown>).icons ?? mod) as Record<string, unknown>;
    const next = new Map<string, LucideIcon>();
    for (const [pascal, comp] of Object.entries(icons)) {
      // lucide 아이콘은 forwardRef 객체다 — 문자열 export(버전 등)를 배제한다.
      if (comp && (typeof comp === 'object' || typeof comp === 'function')) {
        next.set(toKebab(pascal), comp as LucideIcon);
      }
    }
    catalog = next;
    catalogKeys = [...next.keys()].sort();
  });
  return lucideLoading;
}

/** 카탈로그에서 키를 찾는다(미로드·미존재면 null). 변형 표기(kebab 분절이 다른 키)는 Pascal 복원으로 한 번 더 본다. */
function lucideOf(key: string): LucideIcon | null {
  if (!catalog) return null;
  return catalog.get(key) ?? catalog.get(toKebab(pascalCase(key))) ?? null;
}

/**
 * lucide 카탈로그 훅 — 마운트 시 지연 로드를 걸고, 로드 전엔 null·로드 후엔 {keys, resolve} 를 준다.
 * keys=정렬된 kebab 키 전체(피커 열거용), resolve(key)=해석 가능 여부(미등록·오타 키 안내용).
 */
export function useLucideCatalog(): { keys: string[]; resolve: (key: string) => boolean } | null {
  const [, setLoaded] = React.useState(catalog !== null);
  React.useEffect(() => {
    if (!catalog) void loadLucide().then(() => setLoaded(true));
  }, []);
  return catalog ? { keys: catalogKeys, resolve: (key) => lucideOf(key) !== null } : null;
}

export function DynamicIcon({
  name,
  className,
  fallback = 'default',
}: {
  name: string | null | undefined;
  className?: string;
  fallback?: 'default' | 'none'; // 못 찾는 키 처리 — 셸은 기본 아이콘, 버튼·콤보는 생략
}) {
  // 카탈로그가 아직이면 지연 로드한 뒤 리렌더로 다시 찾는다.
  const [, setLoaded] = React.useState(catalog !== null);
  React.useEffect(() => {
    if (!name || catalog) return;
    void loadLucide().then(() => setLoaded(true));
  }, [name]);

  const Icon = name ? lucideOf(name) : null;
  const Resolved = Icon ?? (fallback === 'default' ? DEFAULT_ICON : null);
  return Resolved ? <Resolved className={className} aria-hidden /> : null;
}
