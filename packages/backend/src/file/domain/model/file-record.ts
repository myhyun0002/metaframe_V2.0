/**
 * 업로드 파일 1건의 순수 도메인 표현 — files 테이블 1행의 프레임워크 비의존 형태.
 *
 * 무엇: 업로드된 파일의 원장 값(원본명·MIME·크기·스토리지 키·확정 여부)을 담는 평범한 데이터 타입.
 * 역할: 스토어 어댑터(영속)와 유스케이스(업로드·다운로드·GC) 사이를 오가는 중립 값 — ORM/HTTP 형상과
 *       분리해 도메인 로직이 영속 세부를 모르게 한다.
 * 운영: status 가 'temp'(업로드됨·행 저장 전)인 행은 TTL 이 지나면 고아 GC 대상이고, 'committed'
 *       (행 저장으로 참조 확정)인 행은 자동 회수되지 않는다.
 */

/** 파일 수명 상태 — temp(임시·미참조) → committed(행 저장으로 참조 확정). */
export type FileStatus = 'temp' | 'committed';

/** files 1행의 도메인 값. */
export interface FileRecord {
  // 행 식별자(uuid) — 스토리지 키이자 다운로드 경로 /files/{id} 의 식별값.
  id: string;
  // 소속 테넌트(domains.id) — 모든 조회/삭제가 이 값으로 스코프된다(타 도메인 비노출).
  domainId: number;
  // 사용자가 올린 원본 파일명 — 다운로드 Content-Disposition·셀 표시용(경로/키엔 안 쓴다).
  originalName: string;
  // 검증·확정된 MIME — 다운로드 Content-Type·이미지/비이미지 표시 분기 기준.
  mime: string;
  // 파일 크기(바이트) — 업로드 검증 후 확정값.
  sizeBytes: number;
  // 스토리지 포트 키({domainId}/{fileId}) — 실제 바이트의 위치.
  storageKey: string;
  // 수명 상태.
  status: FileStatus;
}
