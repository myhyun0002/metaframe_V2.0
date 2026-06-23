/**
 * 표면(surface) 해석 포트 + 기본 어댑터 — 이 앱이 "어느 표면인지"를 정하는 단일 지점.
 *
 * 무엇: SurfaceResolver 는 현재 표면 코드(menus.category 와 매칭되는 값)를 돌려주는 인터페이스다.
 * 역할: 셸은 이 포트로만 표면을 알고, 그 값을 메뉴 조회(GET /menus?device=)에 실어 표면별 메뉴를 받는다.
 *       디바이스 클래스 코드값을 L1 코드에 박지 않는다(§8.1) — 표면은 데이터이고, 해석 방법은 이 포트다.
 * 운영: 기본 어댑터는 설정의 defaultSurface 를 쓰되, 사용자가 앱에서 표면을 바꾸면 localStorage 에 저장해
 *       다음 부팅에도 유지한다(데모의 표면 전환 시연용). L2 는 자기 디바이스 설정에서 읽도록 재정의한다(§8.2).
 */
export interface SurfaceResolver {
  // 현재 표면 코드. undefined 면 전 표면(필터 없음·웹과 동일하게 전체 메뉴).
  current(): string | undefined;
  // 표면을 바꾼다(저장은 구현체 재량). 표면 무관(전체)으로 되돌리려면 undefined.
  set(surface: string | undefined): void;
}

// localStorage 키 — 앱이 저장한 표면 선택을 부팅 간 유지한다.
const STORAGE_KEY = 'metaframe.app.surface';

/**
 * 기본 표면 해석기 — localStorage 에 저장된 표면을 우선하고, 없으면 설정 기본값(defaultSurface)을 쓴다.
 * storage 는 주입형(테스트는 인메모리 맵, 앱은 window.localStorage) — 부수효과를 경계 밖으로 뺀다(§3.14).
 */
export function createLocalSurfaceResolver(
  defaultSurface: string | undefined,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): SurfaceResolver {
  // 부팅 시 저장값을 한 번 읽어 메모리에 들고, set 에서 함께 갱신한다(읽을 때마다 storage 를 안 친다).
  const saved = storage.getItem(STORAGE_KEY);
  let value: string | undefined = saved ?? defaultSurface;
  return {
    current: () => value,
    set: (surface) => {
      value = surface;
      if (surface === undefined) storage.removeItem(STORAGE_KEY);
      else storage.setItem(STORAGE_KEY, surface);
    },
  };
}
