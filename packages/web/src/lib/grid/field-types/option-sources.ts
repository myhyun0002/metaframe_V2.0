import type { CodeMap } from '@metaframe/web/lib/api';
import type { Option } from './registry';
import type { OptionSource } from './option-sets';

/**
 * 동적 옵션 소스 어댑터 — 검색 select 류의 선택지를 백엔드에서 원격 로드하는 OptionSource 구현 모음.
 *
 * 역할: 옵션을 주는 백엔드 경로 둘(공통코드 그룹·엔티티 컬럼 distinct)을 OptionSource 계약으로 정규화한다.
 *  소비측은 `registerOptionSource(키, 어댑터(...))` 로 등록하고, 메타의 refName 이 그 키를 가리키면
 *  검색폼이 진입 시 load() 로 선택지를 받아 그린다(등록형 — 화면 코드 분기 0).
 * 운영: 브라우저에서 같은 오리진 /api 프록시로 호출한다(§7.2). 실패는 throw — 검색폼이 에러 상태로
 *  안내·재시도한다(§7.6). 새 소스 종류는 여기 어댑터 하나를 추가해 늘린다.
 */

/** 공통코드 그룹 응답(CodeMap)에서 한 그룹의 코드값을 선택지로 정규화한다(코드값=value·표시명=label). */
export function codeMapToOptions(codes: CodeMap, group: string): Option[] {
  return (codes[group] ?? []).map((d) => ({ value: d.name, label: d.description }));
}

/** 옵션 응답(value/label 행 배열)을 선택지로 정규화 — 배열이 아니거나 형상이 깨진 행은 버린다(화면이 죽지 않게). */
export function toOptions(items: unknown): Option[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item): item is { value?: unknown; label?: unknown } => item !== null && typeof item === 'object')
    .map((item) => ({ value: String(item.value ?? ''), label: String(item.label ?? '') }))
    .filter((o) => o.value !== '');
}

/** 공통코드 그룹 옵션 소스 — 기존 공통코드 조회 경로를 재사용한다(새 백엔드 0). */
export function commonCodeOptionSource(group: string): OptionSource {
  return {
    async load() {
      const res = await fetch(`/api/common-codes/codes?groups=${encodeURIComponent(group)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return codeMapToOptions((await res.json()) as CodeMap, group);
    },
  };
}

/** 엔티티 컬럼 distinct 옵션 소스 — 그 컬럼에 실제로 존재하는 값들을 선택지로 받는다. */
export function entityColumnOptionSource(entity: string, column: string): OptionSource {
  return {
    async load() {
      const res = await fetch(
        `/api/data/${encodeURIComponent(entity)}/options/${encodeURIComponent(column)}`,
        { cache: 'no-store' },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return toOptions(await res.json());
    },
  };
}
