import { Readable } from 'stream';

export const STORAGE_PORT = Symbol('STORAGE_PORT');

/**
 * 파일 바이트 저장 출력 포트 — "바이트를 어디에 두고 어떻게 읽나"의 계약(도메인은 저장 위치를 모른다).
 *
 * 역할: 업로드 유스케이스는 이 포트로만 바이트를 쓰고 읽는다 — 로컬 디스크·S3·오브젝트 스토리지 등
 *       구현은 어댑터가 결정한다. 소비 서비스(L2)는 어댑터를 교체해 저장소를 바꾼다(L1 수정 0).
 * 운영: `Readable`/`Buffer` 는 node 런타임 타입이라 프레임워크 의존이 없다(도메인 순수성 유지).
 */
export interface StoragePort {
  /** 키 위치에 바이트를 저장한다 — 같은 키 재호출은 덮어쓴다(멱등). */
  put(key: string, data: Buffer, meta: { mime: string; sizeBytes: number }): Promise<void>;
  /** 키의 내용을 스트림으로 돌려준다 — 없는 키는 에러로 던진다. */
  get(key: string): Promise<Readable>;
  /** 키를 삭제한다 — 이미 없는 키는 조용히 통과한다(멱등 — GC 재실행 안전). */
  delete(key: string): Promise<void>;
}
