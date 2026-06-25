import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { CREDENTIAL_STORE, CredentialStore } from '../../../../credential/adapter/credential.module';
import {
  ANTHROPIC_CREDENTIAL_NAME,
  ANTHROPIC_PROVIDER,
  VisionInput,
  VisionResult,
} from '../../domain/model/vision';
import { VisionAnalyzer } from '../../domain/port/out/vision-analyzer';

/**
 * Anthropic 비전 분석 어댑터 — VisionAnalyzer 포트의 아웃바운드 구현(외부 AI 호출 경계).
 *
 * 무엇: 표준 fetch 로 Anthropic Messages API(POST /v1/messages)를 직접 친다(SDK 의존성 0). 이미지 base64
 *       블록 + 텍스트 프롬프트를 보내고 응답의 첫 text 블록을 분석 결과로 뽑는다.
 * 역할: 키는 CredentialStore 로만 읽어 x-api-key 헤더에 싣는다(키 값은 이 어댑터 밖으로 새지 않는다·§3.3).
 *       응답 형상은 좁은 interface 로 명시하고 경계에서만 파싱한다(§3.13). 모델·버전·토큰 상한은 외부 고정
 *       선택값이라 이름 붙은 상수, 베이스 URL 만 환경 재정의 가능(프록시/게이트웨이용·§3.6).
 * 운영: 유스케이스가 키 존재를 먼저 확인한 뒤에만 호출하지만, 경계 안전을 위해 한 번 더 가드한다. 실패는
 *       행동 가능한 메시지로 던지고(§3.12), 로그엔 키·이미지·응답 원문을 찍지 않는다(상태 코드·길이만·§3.4).
 */
@Injectable()
export class AnthropicVisionAdapter implements VisionAnalyzer {
  private readonly logger = new Logger(AnthropicVisionAdapter.name);

  constructor(@Inject(CREDENTIAL_STORE) private readonly credentials: CredentialStore) {}

  async analyze(input: VisionInput): Promise<VisionResult> {
    const credential = await this.credentials.get(ANTHROPIC_PROVIDER, ANTHROPIC_CREDENTIAL_NAME);
    if (!credential) {
      // 유스케이스가 먼저 거르지만 경계 가드 — 키가 없으면 실연동을 시도하지 않는다.
      throw new ServiceUnavailableException(
        "AI 분석 키가 없어요. api_credential 에 provider 'anthropic' 키를 등록한 뒤 다시 시도해 주세요.",
      );
    }
    const baseUrl = process.env.ANTHROPIC_BASE_URL ?? ANTHROPIC_DEFAULT_BASE_URL;
    // 이미지 블록 + 텍스트 프롬프트 한 메시지 — 프롬프트 미지정이면 중립 기본 프롬프트.
    const body = {
      model: ANTHROPIC_MODEL,
      max_tokens: ANTHROPIC_MAX_TOKENS,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: input.mediaType, data: input.imageBase64 } },
            { type: 'text', text: input.prompt?.trim() || DEFAULT_PROMPT },
          ],
        },
      ],
    };
    const response = await fetch(`${baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': credential.value,
        'anthropic-version': ANTHROPIC_VERSION,
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      // 외부 응답 원문은 로그·메시지에 싣지 않는다 — 상태 코드만.
      this.logger.error(`비전 API 호출 실패: HTTP ${response.status}`);
      throw new ServiceUnavailableException(
        `AI 분석 호출에 실패했어요(HTTP ${response.status}). 잠시 후 다시 시도해 주세요.`,
      );
    }
    const json = (await response.json()) as AnthropicMessageResponse;
    const text = extractText(json);
    this.logger.log(`비전 분석 완료(model=${ANTHROPIC_MODEL}·${text.length}자)`);
    return { text, model: ANTHROPIC_MODEL, mock: false };
  }
}

// 외부 고정 선택값(이름 붙은 상수·§3.6) — Anthropic Messages API 의 모델·버전 헤더·토큰 상한·기본 프롬프트.
const ANTHROPIC_DEFAULT_BASE_URL = 'https://api.anthropic.com';
const ANTHROPIC_VERSION = '2023-06-01'; // Anthropic Messages API 버전 헤더(외부 계약 고정값).
const ANTHROPIC_MODEL = 'claude-opus-4-8'; // 비전 가능한 최신 모델.
const ANTHROPIC_MAX_TOKENS = 1024; // 분석 텍스트 길이 상한(응답 토큰 비용 제어).
const DEFAULT_PROMPT = '이 이미지에 무엇이 담겨 있는지(객체·텍스트·장면)를 한국어로 간결히 설명해 주세요.';

/** Anthropic Messages 응답의 좁은 형상(경계 파싱 전용) — 필요한 content 블록만 본다(§3.13). */
interface AnthropicMessageResponse {
  content?: Array<{ type: string; text?: string }>;
  stop_reason?: string;
}

/** 응답에서 첫 text 블록의 텍스트를 뽑는다 — 없으면 빈 문자열(상위가 빈 결과로 처리). */
function extractText(response: AnthropicMessageResponse): string {
  const block = response.content?.find((b) => b.type === 'text' && typeof b.text === 'string');
  return block?.text ?? '';
}
