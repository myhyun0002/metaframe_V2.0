import type { ComponentType } from 'react';

/**
 * 화면 레지스트리 — 메뉴 메타의 template(컴포넌트 키)을 실제 React 컴포넌트로 해석하는 포트.
 *
 * 무엇: L2 가 `import.meta.glob('./screens/*.tsx')` 로 만든 지연 로더 맵을 셸에 주입하면, 셸은 메뉴의
 *       template 값을 그 맵의 한 항목으로 해석해 화면을 동적으로 렌더한다(코드 0 으로 화면 추가의 모바일판).
 * 역할: glob 패턴은 정적 리터럴이라 빌드 시점에 등록 측(L2)에서 확정돼야 한다 — L1 셸은 강제할 수 없으므로
 *       로더 맵을 주입받는다(§4 셸 라이브러리 모델). 셸은 키 정규화·해석·미발견 처리만 한다.
 * 운영: 메뉴 행을 insert 하고 같은 키의 화면 파일을 추가하면 화면이 뜬다. 키가 안 맞으면 null 을 돌려
 *       호스트가 친절한 "화면 없음" 안내를 띄운다(빈 화면·침묵 금지·§7.6).
 */

/** 지연 로드되는 화면 모듈 — default export 가 화면 컴포넌트. */
export interface ScreenModule {
  default: ComponentType<ScreenProps>;
}

/** 화면 컴포넌트가 받는 props — 현재 경로와 메뉴 메타(엔진이 화면에 넘기는 최소 컨텍스트). */
export interface ScreenProps {
  // 이 화면의 라우트 경로(메뉴 path). 화면이 자기 데이터 조회 키로 쓸 수 있다.
  path: string;
  // 이 화면을 가리킨 메뉴의 표시 라벨(헤더 제목 등).
  title: string;
  // 리스트 계약 API URL(있으면) — 화면이 데이터를 받을 출처.
  resourceUrl: string | null;
}

/** L2 가 주입하는 glob 로더 맵 — `import.meta.glob('./screens/*.tsx')` 의 반환 형태. */
export type ScreenGlob = Record<string, () => Promise<unknown>>;

/** 해석된 화면 로더 — 호스트가 React.lazy 로 감싸 렌더한다. */
export type ScreenLoaderFn = () => Promise<ScreenModule>;

/** 화면 레지스트리 — template 키로 로더를 찾고, 등록된 키 목록을 안다. */
export interface ScreenRegistry {
  resolve(template: string | null): ScreenLoaderFn | null;
  keys(): string[];
}

/**
 * glob 경로에서 화면 키를 뽑는다 — 디렉터리와 확장자를 떼어 파일 베이스명만 남긴다(순수).
 * 예: './screens/orders.tsx' → 'orders'. 메뉴 template 이 이 베이스명과 매칭된다.
 */
export function screenKeyFromGlobPath(globPath: string): string {
  const base = globPath.split('/').pop() ?? globPath;
  return base.replace(/\.[^.]+$/, '');
}

/**
 * 주입된 glob 로더 맵으로 화면 레지스트리를 만든다 — 키를 정규화해 template→로더 인덱스를 1회 구축한다.
 * template 이 null(그룹 메뉴)이거나 매칭 키가 없으면 resolve 는 null 을 돌려준다(호스트가 안내).
 */
export function createScreenRegistry(glob: ScreenGlob): ScreenRegistry {
  // 베이스명 키 → 로더. 같은 베이스명이 둘이면 나중 것이 이긴다(L2 등록 책임 — 보통 충돌 없음).
  const byKey = new Map<string, ScreenLoaderFn>();
  for (const [globPath, loader] of Object.entries(glob)) {
    byKey.set(screenKeyFromGlobPath(globPath), loader as ScreenLoaderFn);
  }
  return {
    resolve: (template) => (template ? byKey.get(template) ?? null : null),
    keys: () => [...byKey.keys()],
  };
}
