import type { Option } from './registry';

/**
 * 옵션 세트 레지스트리 — select/multiSelect 검색 위젯의 정적 선택지를 이름으로 등록·참조한다.
 *
 * 역할: 메타의 refType='OptionSet'+refName={key} 바인딩이 여기 등록된 세트 이름을 가리킨다 — 위젯 키와
 *  분리된 구조화 바인딩으로 정적 선택지를 선언한다. 빌더 선택지 세트 드롭다운은 등록 세트를 열거해
 *  자동 확장된다(데이터 주도).
 * 운영: 정적 세트는 등록 즉시 동작. 동적 소스(공통코드 그룹 등)는 키만 등록하는 계약(OptionSource)을 두고
 *  로딩·소비 구현은 공통코드 단계(S3~S5) — 미구현 바인딩을 메타가 참조하면 검색폼이 "(준비 중)" 안내로 그린다.
 */

const sets = new Map<string, Option[]>();

/** 정적 옵션 세트 등록 — value 의 콤마는 multiSelect URL 인코딩(a,b,c) 구분자라 등록 시점에 차단한다. */
export function registerOptionSet(key: string, options: Option[]): void {
  const bad = options.find((o) => o.value.includes(','));
  if (bad) throw new Error(`옵션 세트 '${key}'의 value '${bad.value}'에 콤마는 쓸 수 없어요.`);
  sets.set(key, options);
}

export function optionSet(key: string): Option[] | undefined {
  return sets.get(key);
}

/** 등록된 정적 세트 이름 전체 — 빌더 선택지 세트 드롭다운 열거용. */
export function allOptionSets(): string[] {
  return [...sets.keys()];
}

/** 동적 옵션 소스 계약 — 검색 select 류가 진입 시 load() 로 선택지를 원격으로 받는다.
 *  메타의 refName 이 등록 키를 가리키면 검색폼이 이 소스로 옵션을 로드해 그린다(option-sources 어댑터 참조). */
export interface OptionSource {
  load(): Promise<Option[]>;
}

const sources = new Map<string, OptionSource>();

export function registerOptionSource(key: string, source: OptionSource): void {
  sources.set(key, source);
}

export function hasOptionSource(key: string): boolean {
  return sources.has(key);
}

export function optionSource(key: string): OptionSource | undefined {
  return sources.get(key);
}

/** 등록된 동적 소스 이름 전체 — 빌더 선택지 세트 드롭다운 열거용(정적 세트와 나란히 노출). */
export function allOptionSources(): string[] {
  return [...sources.keys()];
}

// 내장(L1) 정적 세트는 없다 — 서비스(L2) 고유 선택지는 서비스 쪽 등록 지점에서 registerOptionSet 으로
// 등록하고, 코드값 선택지는 공통코드 그룹(refType='CommonCode')으로 관리한다.
