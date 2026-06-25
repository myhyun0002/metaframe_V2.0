import { VisionInput, VisionResult } from '../../model/vision';

/** 비전 분석기 출력 포트 DI 토큰. */
export const VISION_ANALYZER = Symbol('VISION_ANALYZER');

/**
 * 비전 분석 출력 포트 — 이미지 한 장을 AI 제공자에 보내 분석 텍스트를 받아오는 추상화(프레임워크 무지).
 *
 * 역할: AI 제공자를 가린다 — 어떤 제공자든 이 인터페이스 한 구현체로 붙는다(분기 대신 구현체 교체·§3.2).
 *       기본 구현은 Anthropic Messages API 를 raw fetch 로 친다(AnthropicVisionAdapter).
 * 운영: 유스케이스가 키 존재를 확인한 뒤에만 호출한다(키 없으면 mock 으로 빠진다). 어댑터는 호출 시
 *       CredentialStore 로 키를 읽어 헤더에 싣는다(키 값은 어댑터 밖으로 새지 않는다·§3.3).
 */
export interface VisionAnalyzer {
  analyze(input: VisionInput): Promise<VisionResult>;
}
