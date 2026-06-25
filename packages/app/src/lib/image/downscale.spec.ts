import { describe, expect, it } from 'vitest';
import { parseDataUrl } from './downscale';

/** 데이터 URL 파싱(순수) — media type·base64 분리와 형식 오류 거절을 고정한다(캔버스 무관). */
describe('parseDataUrl', () => {
  it('data URL 을 mediaType·base64 로 가른다', () => {
    const r = parseDataUrl('data:image/png;base64,aGVsbG8=');
    expect(r.mediaType).toBe('image/png');
    expect(r.imageBase64).toBe('aGVsbG8=');
  });

  it('jpeg·긴 base64 도 그대로 가른다', () => {
    const long = 'A'.repeat(500);
    const r = parseDataUrl(`data:image/jpeg;base64,${long}`);
    expect(r.mediaType).toBe('image/jpeg');
    expect(r.imageBase64).toBe(long);
  });

  it('형식이 아니면 행동 가능한 메시지로 던진다', () => {
    expect(() => parseDataUrl('not-a-data-url')).toThrow(/다시 시도/);
    expect(() => parseDataUrl('data:image/png,plain')).toThrow();
  });
});
