import { Readable } from 'stream';
import { StoragePort } from '../../../domain/port/out/storage-port';

/**
 * 스토리지 어댑터 1-슬롯 교체 레지스트리 — 저장소 구현을 분기 없이 교체하는 프레임워크 확장점.
 *
 * 무엇: StoragePort 를 구현하면서, 등록된 어댑터(없으면 생성 시 받은 fallback=로컬 디스크)로 호출
 *       시점에 위임하는 단일 위임체. AuthStrategyRegistry 와 같은 교체 관용구다.
 * 역할: 유스케이스는 STORAGE_PORT(=이 위임체)만 주입받아 put/get/delete 를 호출한다 — 교체를 모른다.
 *       소비 서비스(L2)는 FileModule 이 export 하는 이 레지스트리를 주입받아 부팅 시 자기 어댑터(S3 등)를
 *       register 한다(L1 수정 0·부팅 순서 무관).
 * 운영: 프로세스 메모리 상태다 — 부팅 시 1회 등록. 중복 등록은 어느 어댑터가 이기는지 모호하므로 던진다.
 */
export class StoragePortRegistry implements StoragePort {
  private adapter: StoragePort | null = null;

  constructor(private readonly fallback: StoragePort) {}

  /** 저장소 어댑터를 등록한다 — 같은 슬롯 중복 등록은 코드 결함이라 던진다(조용한 덮어쓰기 금지). */
  register(adapter: StoragePort): void {
    if (this.adapter) {
      throw new Error('스토리지 어댑터가 이미 등록돼 있어요 — 교체 어댑터는 하나만 등록하세요.');
    }
    this.adapter = adapter;
  }

  /** 현재 위임 대상 — 등록된 어댑터(없으면 fallback). */
  private active(): StoragePort {
    return this.adapter ?? this.fallback;
  }

  put(key: string, data: Buffer, meta: { mime: string; sizeBytes: number }): Promise<void> {
    return this.active().put(key, data, meta);
  }

  get(key: string): Promise<Readable> {
    return this.active().get(key);
  }

  delete(key: string): Promise<void> {
    return this.active().delete(key);
  }
}
