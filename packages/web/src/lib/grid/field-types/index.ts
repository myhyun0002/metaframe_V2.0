/**
 * 필드 타입 모듈 진입점 — 이 경로로 import 하면 내장 타입 등록(defs)이 보장된다.
 * 그리드·검색폼·빌더는 여기서만 레지스트리 API 를 가져다 쓴다.
 */
import './defs'; // 내장 타입 등록(모듈 로드 부수효과)

export * from './registry';
export * from './option-sets';
export * from './option-sources';
