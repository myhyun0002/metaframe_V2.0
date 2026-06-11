import { createReadStream } from 'fs';
import { mkdir, rm, stat, writeFile } from 'fs/promises';
import { dirname, join, resolve, sep } from 'path';
import { Readable } from 'stream';
import { Logger } from '@nestjs/common';
import { isValidStorageKey } from '../../../domain/model/storage-key';
import { StoragePort } from '../../../domain/port/out/storage-port';

/**
 * StoragePort 의 로컬 디스크 baseline 어댑터 — 파일 바이트를 UPLOAD_STORAGE_DIR 아래 키 경로에 둔다.
 *
 * 역할: 의존성 0 으로 즉시 동작하는 기본 저장소(로컬 dev·데모·단일 노드). S3 등은 L2 가 어댑터를
 *       교체한다(StoragePortRegistry). 키 형식(`{domainId}/{fileId}`)을 읽기/쓰기 전 검증해 루트
 *       밖 경로 해석을 차단한다(키는 어차피 코드 생성이라 방어).
 * 운영: put=디렉터리 보장 후 쓰기(덮어쓰기=멱등)·get=read 스트림(없는 키는 에러)·delete=force(없어도
 *       통과). 다중 인스턴스 배포는 공유 볼륨 또는 L2 오브젝트 스토리지 어댑터가 필요하다.
 */
export class LocalDiskStorage implements StoragePort {
  private readonly logger = new Logger(LocalDiskStorage.name);
  // 모든 키가 해석되는 루트 — 절대경로로 고정해 키 경로가 이 밖으로 새지 않게 한다.
  private readonly root: string;

  constructor(uploadStorageDir: string) {
    this.root = resolve(uploadStorageDir);
  }

  /** 키를 루트 아래 절대 파일 경로로 — 형식 검증 + 루트 이탈(경로 traversal) 차단. */
  private pathFor(key: string): string {
    if (!isValidStorageKey(key)) {
      throw new Error(`잘못된 스토리지 키예요: '${key}'. 키는 코드가 생성하는 {domainId}/{fileId} 형식만 허용해요.`);
    }
    const full = resolve(this.root, key);
    if (full !== this.root && !full.startsWith(this.root + sep)) {
      throw new Error(`스토리지 키가 루트 밖을 가리켜요: '${key}'.`);
    }
    return full;
  }

  async put(key: string, data: Buffer, _meta: { mime: string; sizeBytes: number }): Promise<void> {
    const path = this.pathFor(key);
    await mkdir(dirname(path), { recursive: true }); // 도메인 디렉터리 보장.
    await writeFile(path, data); // 같은 키 재호출=덮어쓰기(멱등). meta 는 로컬 디스크에선 불필요(원격 어댑터용).
  }

  async get(key: string): Promise<Readable> {
    const path = this.pathFor(key);
    // 없는 키는 호출측이 깨진 행으로 처리하도록 또렷이 던진다(빈 스트림으로 침묵 금지).
    await stat(path);
    return createReadStream(path);
  }

  async delete(key: string): Promise<void> {
    const path = this.pathFor(key);
    await rm(path, { force: true }); // 이미 없으면 통과(멱등 — GC 재실행 안전).
  }
}
