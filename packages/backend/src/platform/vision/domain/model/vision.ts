/**
 * 비전 분석 입출력 값 — 이미지 한 장을 AI 비전 모델에 보내 분석 텍스트를 받는 범용 메커니즘의 계약 형상.
 *
 * 무엇: VisionInput 은 분석할 이미지(media type + base64)와 분석 지시(prompt), VisionResult 는 분석 텍스트와
 *       어떤 모델이 답했는지(mock 여부 포함)를 담는 순수 값(프레임워크 무지·도메인색 0).
 * 운영: 컨트롤러가 요청 본문을 VisionInput 으로 받아 유스케이스에 넘기고, 유스케이스/어댑터가 VisionResult 를
 *       돌려준다. 분석의 "의미"(무엇을 분석하나)는 prompt 로 소비측이 주입한다 — L1 은 메커니즘만 안다(§8.1).
 */
export interface VisionInput {
  // 분석할 이미지의 base64 데이터(데이터 URL 의 base64 부분만 — 접두 'data:...;base64,' 는 클라가 떼고 보낸다).
  imageBase64: string;
  // 이미지 MIME 타입(image/jpeg·image/png 등) — 외부 비전 API 의 이미지 블록 media_type 으로 그대로 실린다.
  mediaType: string;
  // 분석 지시(선택) — 도메인 의미는 소비측이 주입한다. 미지정이면 어댑터가 중립 기본 프롬프트를 쓴다.
  prompt?: string;
}

export interface VisionResult {
  // AI 가 돌려준 분석 텍스트(또는 키 없을 때의 mock 안내 텍스트).
  text: string;
  // 답한 모델 식별자 — 실연동이면 모델명, 키가 없어 mock 이면 'mock'.
  model: string;
  // 키가 없어 mock 결과인지 — 화면이 "데모 결과·키 설정 안내" 배지를 띄울지 판단하는 플래그.
  mock: boolean;
}

/**
 * AI 제공자 크레덴셜 좌표(명명 상수) — CredentialStore 에서 비전 키를 찾는 (provider, name).
 * 값(키 원문)은 어시스턴트가 절대 만지지 않고 앱이 런타임에 CredentialStore 로만 읽는다(§3.3).
 */
export const ANTHROPIC_PROVIDER = 'anthropic';
export const ANTHROPIC_CREDENTIAL_NAME = 'default';
