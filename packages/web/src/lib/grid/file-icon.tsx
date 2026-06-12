import {
  File,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  type LucideIcon,
} from 'lucide-react';
import { fileCategory } from '@metaframe/web/lib/grid/file-envelope';

/**
 * 파일 MIME → lucide 아이콘 단일 출처 — 비이미지 파일을 종류별 아이콘으로 보이는 매핑 한 곳.
 *
 * 역할: 표시 셀(file 필드타입 display)과 편집 미리보기(FileUploadCell)가 같은 아이콘을 쓰도록(§3.5)
 *  MIME 분류(file-envelope 의 fileCategory)를 아이콘 컴포넌트로 잇는다. 분기 사다리 대신 카테고리→아이콘
 *  룩업 맵(데이터 주도·§3.2) — 새 종류는 fileCategory 규칙 + 이 맵에 한 줄씩 추가한다.
 * 운영: 순수 매핑(상태 없음). 이미지는 보통 썸네일로 그리므로 여기 FileImage 는 폴백·범용 용도다.
 */
const CATEGORY_ICON: Record<ReturnType<typeof fileCategory>, LucideIcon> = {
  image: FileImage,
  audio: FileAudio,
  video: FileVideo,
  archive: FileArchive,
  spreadsheet: FileSpreadsheet,
  code: FileCode,
  document: FileText,
  file: File,
};

/** MIME 에 맞는 lucide 아이콘 컴포넌트(없으면 범용 File). */
export function fileIconFor(mime: string): LucideIcon {
  return CATEGORY_ICON[fileCategory(mime)];
}
