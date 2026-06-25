import { AddressInfo } from 'net';
import { DataSource } from 'typeorm';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { buildPlatformDataSourceOptions } from '../adapter/out/persistence/typeorm.options';
import { VisionModule } from './adapter/vision.module';

/**
 * 비전 분석 통합 테스트 — 실제 Postgres('_test' DB)에서 POST /vision/analyze 가 anthropic 키 없이 mock 결과를
 * 돌려주는 경로와 응답 형상·이미지 누락 검증을 증명한다(死메타 0 — 키 없이도 화면 3상태가 동작). 키 있는 외부
 * 실호출은 환경 의존(외부 API)이라 여기서 치지 않는다 — mock 폴백 계약만 못박는다(ADR 0117 §10).
 */
describe('비전 분석 통합 (POST /vision/analyze — mock 폴백·형상·검증)', () => {
  let app: INestApplication;
  let baseUrl: string;

  /** POST /vision/analyze — {imageBase64, mediaType, prompt?} 를 보내고 status + body 를 돌려준다. */
  async function analyze(
    payload: Record<string, unknown>,
  ): Promise<{ status: number; body: { text?: string; model?: string; mock?: boolean; message?: string } }> {
    const res = await fetch(`${baseUrl}/vision/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return { status: res.status, body: await res.json() };
  }

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        VisionModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    await app.listen(0);
    baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
    // api_credential 테이블만 비워 둔다(anthropic 키 없음 = mock 경로). synchronize 가 테이블을 만든다.
    await app.get(DataSource).synchronize(true);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('키 없음 → mock 결과 + 키 설정 안내(model=mock·mock=true·text 비지 않음)', async () => {
    const { status, body } = await analyze({ imageBase64: 'aGVsbG8=', mediaType: 'image/png' });
    expect(status).toBe(201);
    expect(body.mock).toBe(true);
    expect(body.model).toBe('mock');
    expect(typeof body.text).toBe('string');
    expect(body.text!.length).toBeGreaterThan(0);
    // 키 설정 경로를 안내한다(어시스턴트 키 비노출 — 값이 아니라 등록 안내만).
    expect(body.text).toContain('anthropic');
  });

  it('프롬프트를 줘도 키 없으면 mock 으로 떨어진다(프롬프트는 실연동에서만 의미)', async () => {
    const { status, body } = await analyze({
      imageBase64: 'aGVsbG8=',
      mediaType: 'image/jpeg',
      prompt: '이 영수증의 합계 금액을 알려줘',
    });
    expect(status).toBe(201);
    expect(body.mock).toBe(true);
  });

  it('이미지 누락 → 400 + 행동 가능한 안내', async () => {
    const { status, body } = await analyze({ mediaType: 'image/png' });
    expect(status).toBe(400);
    expect(String(body.message)).toContain('이미지');
  });

  it('mediaType 누락 → 400(이미지·미디어타입 둘 다 있어야 한다)', async () => {
    const { status } = await analyze({ imageBase64: 'aGVsbG8=' });
    expect(status).toBe(400);
  });
});
