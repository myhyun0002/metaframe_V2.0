import { Body, Controller, Inject, Post } from '@nestjs/common';
import { VisionResult } from '../../../domain/model/vision';
import {
  ANALYZE_IMAGE_USE_CASE,
  AnalyzeImageUseCase,
} from '../../../application/port/in/analyze-image.use-case';

/**
 * 비전 분석 REST 컨트롤러(인바운드 웹 어댑터) — POST /vision/analyze 한 라우트의 진입점.
 *
 * 역할: HTTP 요청 본문(이미지 base64·media type·선택 프롬프트)을 분석 유스케이스로 위임만 한다(비즈니스
 *       로직 없음). 응답은 VisionResult({text, model, mock}).
 * 운영: 화면이 업로드한 이미지를 base64 로 보내면 분석 텍스트를 돌려준다. 키 없음(mock)·이미지 누락(400)·
 *       외부 실패는 유스케이스/어댑터가 행동 가능한 메시지로 처리한다.
 */
@Controller('vision')
export class VisionController {
  constructor(
    @Inject(ANALYZE_IMAGE_USE_CASE) private readonly analyzeImage: AnalyzeImageUseCase,
  ) {}

  @Post('analyze')
  async analyze(
    @Body() body: { imageBase64?: string; mediaType?: string; prompt?: string },
  ): Promise<VisionResult> {
    return this.analyzeImage.analyze({
      imageBase64: body.imageBase64 ?? '',
      mediaType: body.mediaType ?? '',
      prompt: body.prompt,
    });
  }
}
