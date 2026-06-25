import { Module, Provider } from '@nestjs/common';
import { CredentialModule } from '../../../credential/adapter/credential.module';
import { AnalyzeImageService } from '../application/analyze-image.service';
import { ANALYZE_IMAGE_USE_CASE } from '../application/port/in/analyze-image.use-case';
import { VISION_ANALYZER } from '../domain/port/out/vision-analyzer';
import { AnthropicVisionAdapter } from './out/anthropic-vision.adapter';
import { VisionController } from './in/web/vision.controller';

/**
 * vision 모듈 조립 — 이미지 한 장을 AI 비전 모델에 보내 분석 텍스트를 받는 범용 메커니즘(opt-in).
 *
 * 무엇: POST /vision/analyze 컨트롤러 + 분석 유스케이스 + Anthropic raw fetch 어댑터를 묶는다. 키가 있으면
 *       실연동, 없으면 mock 결과 + 키 설정 안내(화면 3상태가 키 없이도 동작·死메타 회피).
 * 운영: 소비 앱이 이 모듈을 import 해야 켜진다(미import=비활성). CredentialModule 을 import 해 CredentialStore
 *       로 anthropic 키를 읽는다(값은 어시스턴트가 아니라 앱이 런타임에만·§3.3). 다른 제공자가 필요하면
 *       VisionAnalyzer 새 구현체로 VISION_ANALYZER 를 갈아끼운다(분기 0·§3.2).
 */
const providers: Provider[] = [
  { provide: VISION_ANALYZER, useClass: AnthropicVisionAdapter },
  { provide: ANALYZE_IMAGE_USE_CASE, useClass: AnalyzeImageService },
];

@Module({
  imports: [CredentialModule],
  controllers: [VisionController],
  providers,
})
export class VisionModule {}
