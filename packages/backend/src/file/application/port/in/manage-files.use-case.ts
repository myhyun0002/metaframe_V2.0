import { Readable } from 'stream';

export const MANAGE_FILES_USE_CASE = Symbol('MANAGE_FILES_USE_CASE');

/**
 * 업로드된 multipart 파일 1건의 형상 — multer 가 메모리 스토리지로 채우는 필드 중 우리가 쓰는 것만
 * 명시한 외부 경계 타입(@types/multer 의존 없이 §3.13). 컨트롤러가 이 형태로 유스케이스에 넘긴다.
 */
export interface UploadedFileInput {
  // 사용자가 올린 원본 파일명.
  originalname: string;
  // 업로드 파트의 MIME(컨트롤러가 fileFilter 로 이미 검증).
  mimetype: string;
  // 파일 크기(바이트).
  size: number;
  // 파일 바이트(메모리 스토리지).
  buffer: Buffer;
}

/** 업로드 성공 응답 — web 셀이 envelope 로 저장하고 다운로드 링크를 만드는 데 쓴다. */
export interface UploadResult {
  // 생성된 files.id.
  fileId: string;
  // 다운로드 상대 경로(/files/{fileId}) — web 은 기존 /api 프록시로 소비.
  url: string;
  // 원본 파일명.
  name: string;
  // 확정된 MIME.
  mime: string;
  // 파일 크기(바이트).
  sizeBytes: number;
}

/** 다운로드 스트림 + 헤더 구성에 필요한 메타. */
export interface FileDownload {
  stream: Readable;
  mime: string;
  originalName: string;
}

/**
 * 파일 관리 입력 포트 — 업로드/다운로드/삭제. HTTP 컨트롤러가 소비한다.
 *
 * 역할: 검증 통과한 바이트를 받아 메타(temp)+스토리지에 저장하고, 현재 테넌트 스코프로만 다시 읽고
 *       지운다. 접근제어 baseline 은 domain_id 격리(타 도메인=없음 취급).
 */
export interface ManageFilesUseCase {
  /** 검증 통과한 파일을 temp 로 저장한다(메타 insert + 스토리지 put). */
  upload(file: UploadedFileInput): Promise<UploadResult>;
  /** 현재 테넌트의 파일 스트림 — 없거나 타 도메인이면 null(404). */
  download(id: string): Promise<FileDownload | null>;
  /** 현재 테넌트의 파일을 지운다(스토리지+행) — 없거나 타 도메인이면 false(404). */
  remove(id: string): Promise<boolean>;
}
