/**
 * 이미지 다운스케일 유틸 — 업로드한 사진을 비전 분석에 보내기 전 긴 변 상한으로 줄여 base64 로 만든다.
 *
 * 무엇: File(사용자가 고른 사진)을 캔버스로 다시 그려 긴 변을 MAX_IMAGE_EDGE 이하로 줄이고, JPEG base64
 *       (data URL 의 base64 부분)와 media type 을 돌려준다. 충분히 작으면 원본 그대로 쓴다.
 * 역할: 외부 비전 모델의 요청 크기·이미지 토큰을 줄여 비용·지연을 낮춘다. 순수 파싱(parseDataUrl)은 캔버스
 *       없이 테스트 가능하게 분리한다(§3.14) — 캔버스 부분은 브라우저 전용이라 데모/실기기에서 동작 검증한다.
 */

// 외부 비전 모델 권장 긴 변 상한(px) — 요청 크기·이미지 토큰 절감용 고정 선택값(튜닝 대상 아님).
export const MAX_IMAGE_EDGE = 1568;

export interface DownscaledImage {
  // 데이터 URL 의 base64 부분만(접두 'data:<type>;base64,' 제거) — 백엔드가 그대로 이미지 블록에 싣는다.
  imageBase64: string;
  // 이미지 MIME 타입(image/jpeg 등).
  mediaType: string;
}

/**
 * data URL 문자열을 {mediaType, imageBase64} 로 가른다 — 순수(캔버스·DOM 무관·테스트 가능).
 * 형식이 아니면 행동 가능한 메시지로 던진다(다른 사진 재시도 안내).
 */
export function parseDataUrl(dataUrl: string): DownscaledImage {
  const match = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) {
    throw new Error('이미지를 읽지 못했어요. 다른 사진으로 다시 시도해 주세요.');
  }
  return { mediaType: match[1], imageBase64: match[2] };
}

/**
 * File 을 긴 변 maxEdge 이하로 다운스케일해 base64 로 만든다(브라우저 캔버스 사용).
 * 이미 작으면 원본 data URL 을 그대로 파싱해 돌려준다(재인코딩 없이).
 */
export async function downscaleImageFile(file: File, maxEdge: number = MAX_IMAGE_EDGE): Promise<DownscaledImage> {
  const dataUrl = await readFileAsDataUrl(file);
  const image = await loadImage(dataUrl);
  const longEdge = Math.max(image.width, image.height);
  // 충분히 작으면 원본 그대로(재인코딩 손실·연산 회피).
  if (longEdge <= maxEdge) {
    return parseDataUrl(dataUrl);
  }
  const scale = maxEdge / longEdge;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext('2d');
  // 캔버스 컨텍스트를 못 얻으면(드문 환경) 원본으로 떨어진다.
  if (!ctx) {
    return parseDataUrl(dataUrl);
  }
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  // 사진은 투명도가 없으므로 JPEG 로 인코딩해 크기를 더 줄인다(품질 0.85).
  return parseDataUrl(canvas.toDataURL('image/jpeg', 0.85));
}

/** File 을 data URL 로 읽는다(FileReader). */
function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('사진을 읽지 못했어요. 다시 시도해 주세요.'));
    reader.readAsDataURL(file);
  });
}

/** data URL 을 Image 로 로드한다(캔버스 그리기용). */
function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('사진을 불러오지 못했어요. 다른 사진으로 다시 시도해 주세요.'));
    image.src = dataUrl;
  });
}
