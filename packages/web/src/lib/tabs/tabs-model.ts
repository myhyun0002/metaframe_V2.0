/**
 * 탭바 순수 모델 — 열린 탭 목록의 정렬·추가/갱신·닫기·고정·컨텍스트 메뉴 활성 판정을 담는 순수 함수 모음.
 *
 * 역할: 탭 스토어(React 컨텍스트)가 쓰는 부수효과 없는 계산 계층(§3.14). 탭은 "열어 둔 화면 한 건"으로,
 * 경로(path)를 key 로 식별하고 고정(affix) 탭은 항상 앞에 둔다. DOM·라우터·스토리지 접근 없이 배열만
 * 변환하므로 단위 테스트로 동작을 고정한다.
 */

export interface TabItem {
  /** 탭 식별자 = 화면 경로(pathname). 같은 화면은 탭 하나. */
  key: string;
  /** 화면 경로(pathname) — 이동 도착지의 기준. */
  path: string;
  /** 마지막 방문 전체 경로(pathname+query) — 클릭 시 이 경로로 이동해 필터·정렬·페이지를 복원한다. */
  fullPath: string;
  /** 탭 라벨(메뉴에서 해석). */
  title: string;
  /** lucide 아이콘 키. */
  icon: string;
  /** 고정 탭 여부 — 항상 앞·닫기 불가. */
  affixTab: boolean;
  /** 고정 탭 정렬 순서(작을수록 앞). */
  affixOrder: number;
}

/** 고정 탭(순서대로) 다음에 일반 탭(삽입 순서) — 화면에 그릴 최종 순서. */
export function orderedTabs(tabs: TabItem[]): TabItem[] {
  const affix = tabs.filter((t) => t.affixTab).sort((a, b) => a.affixOrder - b.affixOrder);
  const normal = tabs.filter((t) => !t.affixTab);
  return [...affix, ...normal];
}

/**
 * 현재 경로의 탭을 추가하거나(없으면) 마지막 방문 경로만 갱신한다(있으면). 같은 화면은 탭 하나로 유지된다.
 * 새 탭은 일반 탭으로 뒤에 붙고, 고정 탭은 orderedTabs 가 앞으로 정렬한다.
 */
export function addOrUpdateTab(
  tabs: TabItem[],
  incoming: { path: string; fullPath: string; title: string; icon: string; affixTab?: boolean },
): TabItem[] {
  const idx = tabs.findIndex((t) => t.key === incoming.path);
  if (idx !== -1) {
    // 이미 열린 화면 — 마지막 방문 전체 경로(필터 포함)만 갱신한다.
    const next = tabs.slice();
    next[idx] = { ...next[idx], fullPath: incoming.fullPath, title: incoming.title, icon: incoming.icon };
    return next;
  }
  return [
    ...tabs,
    {
      key: incoming.path,
      path: incoming.path,
      fullPath: incoming.fullPath,
      title: incoming.title,
      icon: incoming.icon,
      affixTab: incoming.affixTab ?? false,
      affixOrder: 0,
    },
  ];
}

/** key 로 탭을 찾는다. */
export function findTab(tabs: TabItem[], key: string): TabItem | undefined {
  return tabs.find((t) => t.key === key);
}

/** 한 탭을 닫는다 — 고정 탭은 닫히지 않는다. */
export function removeTab(tabs: TabItem[], key: string): TabItem[] {
  return tabs.filter((t) => t.key === key ? t.affixTab : true);
}

/** 대상 탭 왼쪽의 비고정 탭을 모두 닫는다(정렬 순서 기준). */
export function closeLeft(tabs: TabItem[], key: string): TabItem[] {
  const ord = orderedTabs(tabs);
  const idx = ord.findIndex((t) => t.key === key);
  if (idx <= 0) return tabs;
  const removeKeys = new Set(ord.slice(0, idx).filter((t) => !t.affixTab).map((t) => t.key));
  return tabs.filter((t) => !removeKeys.has(t.key));
}

/** 대상 탭 오른쪽의 비고정 탭을 모두 닫는다(정렬 순서 기준). */
export function closeRight(tabs: TabItem[], key: string): TabItem[] {
  const ord = orderedTabs(tabs);
  const idx = ord.findIndex((t) => t.key === key);
  if (idx === -1 || idx >= ord.length - 1) return tabs;
  const removeKeys = new Set(ord.slice(idx + 1).filter((t) => !t.affixTab).map((t) => t.key));
  return tabs.filter((t) => !removeKeys.has(t.key));
}

/** 대상 탭만 남기고 나머지 비고정 탭을 닫는다. */
export function closeOther(tabs: TabItem[], key: string): TabItem[] {
  return tabs.filter((t) => t.key === key || t.affixTab);
}

/** 비고정 탭을 모두 닫는다(고정 탭만 남는다). */
export function closeAll(tabs: TabItem[]): TabItem[] {
  return tabs.filter((t) => t.affixTab);
}

/** 탭의 고정 상태를 뒤집는다. */
export function togglePin(tabs: TabItem[], key: string): TabItem[] {
  return tabs.map((t) => (t.key === key ? { ...t, affixTab: !t.affixTab } : t));
}

/** 정렬 순서 기준 oldIndex 의 탭을 newIndex 로 옮긴다(드래그 재정렬). */
export function moveTab(tabs: TabItem[], oldIndex: number, newIndex: number): TabItem[] {
  const ord = orderedTabs(tabs);
  if (oldIndex < 0 || newIndex < 0 || oldIndex >= ord.length || newIndex >= ord.length) return tabs;
  const moved = ord.slice();
  const [item] = moved.splice(oldIndex, 1);
  moved.splice(newIndex, 0, item);
  return moved;
}

/**
 * 활성 탭을 닫을 때 이동할 이웃 탭의 key — 정렬 순서상 다음 탭, 없으면 이전 탭.
 * 닫는 탭이 활성이 아니거나 닫을 수 없으면 null(이동 불필요).
 */
export function neighborKeyAfterClose(tabs: TabItem[], closingKey: string): string | null {
  const ord = orderedTabs(tabs);
  const idx = ord.findIndex((t) => t.key === closingKey);
  if (idx === -1) return null;
  const after = ord[idx + 1];
  const before = ord[idx - 1];
  return (after ?? before)?.key ?? null;
}

/** 컨텍스트 메뉴 항목 활성/비활성 — vben 동형. 닫기류는 닫을 대상이 없거나 고정 탭이면 비활성. */
export function tabDisableState(tabs: TabItem[], key: string, activeKey: string) {
  const ord = orderedTabs(tabs);
  const idx = ord.findIndex((t) => t.key === key);
  const tab = ord[idx];
  const closableCount = ord.filter((t) => !t.affixTab).length;
  const rightClosable = ord.slice(idx + 1).some((t) => !t.affixTab);
  const leftClosable = ord.slice(0, idx).some((t) => !t.affixTab);
  // 이 탭 말고 닫을 수 있는(비고정) 탭이 있는가 — close-other 활성 기준.
  const othersClosable = ord.some((t) => !t.affixTab && t.key !== key);
  return {
    disabledClose: !tab || tab.affixTab || closableCount === 0,
    disabledRefresh: key !== activeKey, // 현재 탭만 새로고침
    disabledCloseLeft: !leftClosable,
    disabledCloseRight: !rightClosable,
    disabledCloseOther: !othersClosable,
    disabledCloseAll: closableCount === 0,
  };
}
