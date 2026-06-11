import { EntityManager } from 'typeorm';
import { FileRecord } from '../../../domain/model/file-record';

export const FILE_STORE = Symbol('FILE_STORE');

/**
 * 파일 메타(files 테이블) 접근 출력 포트 — 파일 원장의 모든 DB 접근을 이 포트 뒤에 가둔다(§3.7).
 *
 * 역할: 업로드 유스케이스·커밋·고아 GC 가 files 행을 읽고 쓰는 유일한 통로. files 테이블은 file 모듈
 *       소유라 다른 모듈은 직접 접근하지 않는다(dynamic-entity 는 커밋 in-포트로만).
 * 운영: commit 은 행 저장 트랜잭션에 합류하기 위해 외부 EntityManager 를 받는다 — 그래서 이 포트는
 *       application 레이어에 둔다(순수 도메인 포트가 ORM 타입을 노출하지 않게).
 */
export interface FileStore {
  /** 업로드된 파일을 status='temp' 로 1행 insert 한다. */
  insertTemp(record: FileRecord & { creatorId: string | null }): Promise<void>;
  /** 현재 테넌트의 파일 1건 — 없거나 타 도메인이면 null(존재 비노출). */
  findInDomain(id: string, domainId: number): Promise<FileRecord | null>;
  /** 현재 테넌트의 파일 행을 삭제한다(메타만 — 바이트는 호출측이 스토리지로). */
  deleteInDomain(id: string, domainId: number): Promise<void>;
  /**
   * 주어진 fileId 들을 status='committed' 로 일괄 갱신한다 — 행 저장과 같은 트랜잭션(외부 manager)에서
   * 실행해 정합을 보장한다. 현재 테넌트(domainId) 행만, 이미 committed 인 행도 같은 결과(멱등).
   */
  commit(fileIds: string[], domainId: number, manager: EntityManager): Promise<void>;
  /** TTL 이 지난 temp 고아 파일들 — committed 는 절대 포함하지 않는다(전 테넌트 대상). */
  findOrphans(ttlSeconds: number): Promise<FileRecord[]>;
  /** 파일 행을 id 로 삭제한다(GC 용 — 도메인 무관). */
  deleteById(id: string): Promise<void>;
}
