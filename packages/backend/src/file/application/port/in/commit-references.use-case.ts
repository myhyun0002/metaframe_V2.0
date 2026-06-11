import { EntityManager } from 'typeorm';

export const COMMIT_REFERENCES = Symbol('COMMIT_REFERENCES');

/**
 * 파일 참조 확정 입력 포트 — 행 저장 시 참조된 파일을 status='committed' 로 올린다.
 *
 * 역할: 동적 엔티티 bulk save 가 file 컬럼 값에서 모은 fileId 들을 행 저장과 같은 트랜잭션에서
 *       커밋한다 — 그래야 행은 저장됐는데 파일은 temp 로 남아 GC 에 회수되는 사고가 없다(§3.11).
 * 운영: manager 는 행 저장 트랜잭션의 EntityManager 다(모놀리스 단일 PG — 같은 커넥션·트랜잭션 합류).
 *       멱등이라 같은 fileId 를 다시 커밋해도 안전하고, 트랜잭션이 롤백되면 파일은 temp 로 남는다.
 */
export interface CommitReferences {
  commitReferences(fileIds: string[], manager: EntityManager): Promise<void>;
}
