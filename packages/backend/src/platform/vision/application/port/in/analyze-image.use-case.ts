import { VisionInput, VisionResult } from '../../../domain/model/vision';

/** 이미지 분석 유스케이스 DI 토큰. */
export const ANALYZE_IMAGE_USE_CASE = Symbol('ANALYZE_IMAGE_USE_CASE');

/**
 * 이미지 분석 in-port — 이미지(+프롬프트)를 받아 분석 결과를 돌려준다.
 *
 * 역할: 키가 있으면 실제 비전 분석기로 위임하고, 키가 없으면 mock 결과 + 키 설정 안내를 돌려준다(화면이 늘
 *       동작하게·死메타 회피). 이미지가 비면 행동 가능한 메시지로 거절한다(§3.12).
 */
export interface AnalyzeImageUseCase {
  analyze(input: VisionInput): Promise<VisionResult>;
}
