'use client';

import { commonCodeOptionSource, registerOptionSource } from '@metaframe/web/lib/grid/field-types';

/**
 * 데모의 동적 옵션 소스 등록 — 검색 select 의 원격 선택지 로드(OptionSource)를 스모크할 수 있게
 * 공통코드 그룹(sample_status)을 원격 소스로 1개 등록한다.
 *
 * 운영: 모듈이 로드될 때(서버 렌더·브라우저 번들 모두) 1회 등록된다. 빌더 조회셋업의
 * '선택지 세트' 드롭다운(바인딩 종류=OptionSet)에 아래 키가 열거되고, 컬럼이 이 키를 바인딩하면
 * 검색폼이 진입 시 원격으로 선택지를 받아 그린다(로딩·빈·에러 3상태).
 */
registerOptionSource('sample_status_remote', commonCodeOptionSource('sample_status'));

/** 등록 부수효과만 싣는 마운트 컴포넌트 — 렌더 출력은 없다(셸 레이아웃이 한 번 마운트한다). */
export function DemoOptionSources() {
  return null;
}
