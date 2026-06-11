import { buildFileConfigFromEnv, isMimeAllowed } from './file-config';

describe('file-config (순수)', () => {
  describe('isMimeAllowed', () => {
    const patterns = ['image/*', 'application/pdf'];

    it('type/* 와일드카드는 그 타입의 모든 서브타입을 허용한다', () => {
      expect(isMimeAllowed('image/png', patterns)).toBe(true);
      expect(isMimeAllowed('image/jpeg', patterns)).toBe(true);
    });

    it('정확 일치 패턴은 그 MIME 만 허용한다', () => {
      expect(isMimeAllowed('application/pdf', patterns)).toBe(true);
      expect(isMimeAllowed('application/json', patterns)).toBe(false);
    });

    it('대소문자를 무시한다', () => {
      expect(isMimeAllowed('IMAGE/PNG', patterns)).toBe(true);
      expect(isMimeAllowed('Application/PDF', patterns)).toBe(true);
    });

    it('목록에 없는 MIME·빈 목록은 거부한다(fail-closed)', () => {
      expect(isMimeAllowed('text/plain', patterns)).toBe(false);
      expect(isMimeAllowed('image/png', [])).toBe(false);
    });
  });

  describe('buildFileConfigFromEnv', () => {
    const saved = { ...process.env };
    afterEach(() => {
      process.env = { ...saved };
    });

    it('env 미설정이면 안전한 기본값으로 떨어진다', () => {
      delete process.env.MAX_UPLOAD_SIZE_BYTES;
      delete process.env.ALLOWED_MIME_TYPES;
      delete process.env.UPLOAD_STORAGE_DIR;
      delete process.env.UPLOAD_TEMP_TTL_SECONDS;
      const config = buildFileConfigFromEnv();
      expect(config.maxUploadSizeBytes).toBe(10485760);
      expect(config.allowedMimeTypes).toEqual(['image/*', 'application/pdf']);
      expect(config.uploadStorageDir).toBe('var/uploads');
      expect(config.uploadTempTtlSeconds).toBe(86400);
    });

    it('ALLOWED_MIME_TYPES 콤마 목록을 공백·대소문자 정규화해 파싱한다', () => {
      process.env.ALLOWED_MIME_TYPES = ' image/* , Application/PDF ,';
      expect(buildFileConfigFromEnv().allowedMimeTypes).toEqual(['image/*', 'application/pdf']);
    });

    it('정수 env 를 읽고, 형식이 아니면 기본값을 쓴다', () => {
      process.env.MAX_UPLOAD_SIZE_BYTES = '2048';
      process.env.UPLOAD_TEMP_TTL_SECONDS = 'not-a-number';
      const config = buildFileConfigFromEnv();
      expect(config.maxUploadSizeBytes).toBe(2048);
      expect(config.uploadTempTtlSeconds).toBe(86400);
    });
  });
});
