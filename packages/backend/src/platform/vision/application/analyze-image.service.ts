import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { CREDENTIAL_STORE, CredentialStore } from '../../../credential/adapter/credential.module';
import { ANTHROPIC_CREDENTIAL_NAME, ANTHROPIC_PROVIDER, VisionInput, VisionResult } from '../domain/model/vision';
import { VISION_ANALYZER, VisionAnalyzer } from '../domain/port/out/vision-analyzer';
import { AnalyzeImageUseCase } from './port/in/analyze-image.use-case';

/**
 * 이미지 분석 유스케이스 — 키 유무로 실연동/mock 을 가르는 비전 분석의 오케스트레이션(헥사고날 application).
 *
 * 무엇: 입력 이미지를 검증하고, anthropic 키가 등록돼 있으면 비전 분석기로 위임, 없으면 mock 결과 + 키 설정
 *       안내를 돌려준다(화면 3상태가 키 없이도 깨지지 않게·死메타 회피).
 * 운영: 키 "값"은 보지 않고 존재만 확인해 분기한다(§3.3 — 어시스턴트가 아니라 앱이 CredentialStore 로 읽는다).
 *       로거는 경계에 milestone 만 남기고 키·이미지·응답 원문은 찍지 않는다(개수·크기·요약만·§3.4).
 */
@Injectable()
export class AnalyzeImageService implements AnalyzeImageUseCase {
  private readonly logger = new Logger(AnalyzeImageService.name);

  constructor(
    @Inject(CREDENTIAL_STORE) private readonly credentials: CredentialStore,
    @Inject(VISION_ANALYZER) private readonly analyzer: VisionAnalyzer,
  ) {}

  async analyze(input: VisionInput): Promise<VisionResult> {
    // 이미지 누락은 행동 가능한 메시지로 거절한다(빈 호출 방지·§3.12).
    if (!input.imageBase64 || !input.mediaType) {
      throw new BadRequestException('분석할 이미지가 없어요. 사진을 선택한 뒤 다시 시도해 주세요.');
    }
    // 키 존재로 실연동/mock 을 가른다 — 값은 보지 않고 존재만 본다(§3.3).
    const credential = await this.credentials.get(ANTHROPIC_PROVIDER, ANTHROPIC_CREDENTIAL_NAME);
    if (!credential) {
      this.logger.log(`anthropic 키 미등록 — mock 결과 반환(이미지 ${input.imageBase64.length}B)`);
      return mockResult();
    }
    this.logger.log(`비전 분석 위임(이미지 ${input.imageBase64.length}B·media=${input.mediaType})`);
    return this.analyzer.analyze(input);
  }
}

/** 키가 없을 때의 mock 결과 — 화면이 늘 동작하도록 안내 텍스트를 돌려준다(키 값은 일절 노출하지 않는다). */
function mockResult(): VisionResult {
  return {
    text:
      '데모 분석 결과입니다. 이 화면은 이미지를 받아 담긴 객체·텍스트·장면을 AI 로 요약합니다. ' +
      "실제 분석을 켜려면 api_credential 에 provider 'anthropic' 키를 등록하세요(어시스턴트는 키를 만지지 않습니다).",
    model: 'mock',
    mock: true,
  };
}
