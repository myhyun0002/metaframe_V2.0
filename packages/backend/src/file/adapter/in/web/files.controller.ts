import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  Controller,
  Delete,
  ExceptionFilter,
  Get,
  HttpException,
  Inject,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Post,
  Res,
  StreamableFile,
  UnsupportedMediaTypeException,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import {
  ManageFilesUseCase,
  MANAGE_FILES_USE_CASE,
  UploadResult,
  UploadedFileInput,
} from '../../../application/port/in/manage-files.use-case';
import { buildFileConfigFromEnv, isMimeAllowed } from '../../../file-config';

// multer 옵션은 데코레이터 평가 시점(클래스 로드)에 고정되므로 env 설정을 모듈 로드 때 1회 조립한다
// (DI 주입 불가한 자리). 부팅 시 고정 값이라 auth 의 세션 설정과 같은 부팅-1회 조립 정신이다.
const fileConfig = buildFileConfigFromEnv();

/**
 * 업로드 인터셉터 — multipart 필드 'file' 1개를 메모리로 받는다. limits.fileSize 가 크기를 캡하고(초과
 * 시 multer 가 LIMIT_FILE_SIZE 로 중단), fileFilter 가 비허용 MIME 을 415 로 거부한다(허용 목록 안내).
 */
const uploadInterceptor = FileInterceptor('file', {
  limits: { fileSize: fileConfig.maxUploadSizeBytes },
  fileFilter(_req: unknown, file: { mimetype: string }, cb: (error: Error | null, accept: boolean) => void) {
    if (isMimeAllowed(file.mimetype, fileConfig.allowedMimeTypes)) {
      cb(null, true);
      return;
    }
    cb(
      new UnsupportedMediaTypeException(
        `허용되지 않는 파일 형식이에요(${file.mimetype}). 허용 형식: ${fileConfig.allowedMimeTypes.join(', ')}. 다른 파일을 골라 주세요.`,
      ),
      false,
    );
  },
} as Parameters<typeof FileInterceptor>[1]);

/** 사람이 읽을 크기(MB) — 한도 안내 문구용. */
function megabytes(bytes: number): number {
  return Math.round((bytes / (1024 * 1024)) * 10) / 10;
}

/**
 * 업로드 예외 필터 — multer 의 크기 초과(LIMIT_FILE_SIZE)를 413 으로, 그 외 HttpException 은 그대로
 * 응답한다. fileFilter 가 던지는 415·컨트롤러의 400/404 는 이미 HttpException 이라 그대로 흐른다.
 * 실패 안내는 §7.6 3요소(무슨 일·왜·이제 뭘)를 담는다.
 */
@Catch()
class UploadExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    // multer 의 크기 초과는 NestJS 가 이미 PayloadTooLargeException 으로 바꾸거나(영문 메시지) raw
    // MulterError(code)로 올라온다 — 둘 다 한도 안내가 담긴 우리 413 으로 통일한다.
    if ((exception as { code?: string }).code === 'LIMIT_FILE_SIZE' || exception instanceof PayloadTooLargeException) {
      const tooLarge = new PayloadTooLargeException(
        `파일이 너무 커요. 최대 ${megabytes(fileConfig.maxUploadSizeBytes)}MB 까지 올릴 수 있어요. 더 작은 파일로 다시 시도해 주세요.`,
      );
      res.status(tooLarge.getStatus()).json(tooLarge.getResponse());
      return;
    }
    if (exception instanceof HttpException) {
      res.status(exception.getStatus()).json(exception.getResponse());
      return;
    }
    res.status(500).json({ statusCode: 500, message: '서버에서 파일을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.' });
  }
}

/** 다운로드 Content-Disposition — 이미지는 inline(브라우저 표시), 그 외는 attachment. 한글 파일명은
 *  RFC 5987 filename*(UTF-8 퍼센트 인코딩)으로 안전하게 싣고, 구형 대비 ascii filename 도 함께 둔다. */
function contentDisposition(mime: string, originalName: string): string {
  const type = mime.startsWith('image/') ? 'inline' : 'attachment';
  const encoded = encodeURIComponent(originalName);
  // ascii 폴백 — 비ascii 문자는 '_' 로 치환(따옴표 깨짐 방지).
  const ascii = originalName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/**
 * 파일 HTTP 컨트롤러(인바운드 웹 어댑터) — 업로드/다운로드/삭제 3라우트의 진입점.
 *
 * 역할: 검증(크기·MIME·누락)을 인터셉터/필터로 처리하고 본문은 유스케이스에 위임한다. 접근제어 baseline 은
 *       domain_id 격리 — 타 도메인 파일은 없는 것으로 취급한다(404·존재 비노출).
 * 운영: AuthModule 도입 호스트는 전역 가드 체인(인증 401→CSRF 403)이 자동 적용된다. 미도입 호스트는
 *       기존 /data 와 동일하게 무인증으로 동작한다(opt-in 일관).
 */
@Controller('files')
@UseFilters(UploadExceptionFilter)
export class FilesController {
  constructor(
    @Inject(MANAGE_FILES_USE_CASE) private readonly files: ManageFilesUseCase,
  ) {}

  @Post()
  @UseInterceptors(uploadInterceptor)
  async upload(@UploadedFile() file: UploadedFileInput | undefined): Promise<UploadResult> {
    // 파일 파트가 없으면(필드명 불일치·빈 요청) 무엇을 보내야 하는지 안내한다(§7.6).
    if (!file) {
      throw new BadRequestException("업로드할 파일이 없어요. multipart 의 'file' 필드로 파일 1개를 보내 주세요.");
    }
    // busboy 는 multipart 파일명 헤더를 latin1 로 디코딩한다 — 한글 등 UTF-8 파일명을 원래대로 되돌린다.
    const originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    return this.files.upload({ ...file, originalname });
  }

  @Get(':id')
  async download(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const found = await this.files.download(id);
    if (!found) {
      throw new NotFoundException('파일을 찾을 수 없어요. 링크가 오래됐거나 삭제된 파일일 수 있어요.');
    }
    res.set({
      'Content-Type': found.mime,
      'Content-Disposition': contentDisposition(found.mime, found.originalName),
    });
    return new StreamableFile(found.stream);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ ok: true }> {
    const removed = await this.files.remove(id);
    if (!removed) {
      throw new NotFoundException('파일을 찾을 수 없어요. 이미 삭제됐거나 접근 권한이 없는 파일일 수 있어요.');
    }
    return { ok: true };
  }
}
