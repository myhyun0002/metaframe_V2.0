import { randomUUID } from 'crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { CurrentPrincipal, CURRENT_PRINCIPAL } from '../../shared/auth/current-principal';
import { TenantContext, TENANT_CONTEXT } from '../../shared/tenant/tenant-context';
import { FileRecord } from '../domain/model/file-record';
import { buildStorageKey } from '../domain/model/storage-key';
import { StoragePort, STORAGE_PORT } from '../domain/port/out/storage-port';
import { FileConfig, FILE_CONFIG } from '../file-config';
import { CleanupOrphanFiles } from './port/in/cleanup-orphan-files.use-case';
import { CommitReferences } from './port/in/commit-references.use-case';
import {
  FileDownload,
  ManageFilesUseCase,
  UploadResult,
  UploadedFileInput,
} from './port/in/manage-files.use-case';
import { FileStore, FILE_STORE } from './port/out/file-store';

// GC 가 한 번에 처리하는 고아 파일 묶음 크기 — DB·스토리지 부담을 일정하게 유지한다(§3.8).
const GC_CHUNK_SIZE = 100;

/**
 * 파일 관리 유스케이스 — 업로드/다운로드/삭제·참조 커밋·고아 회수의 단일 구현(세 입력 포트를 함께 구현).
 *
 * 역할: 검증 통과한 바이트를 메타(temp)+스토리지에 저장하고, 현재 테넌트 스코프로만 읽고 지운다.
 *       행 저장 시 참조 커밋(같은 트랜잭션), 호스트 트리거로 고아 회수까지 파일 수명주기를 소유한다.
 * 운영: 업로드 시 서버 권위로 id·도메인·생성자를 채운다(클라이언트 키 입력 0). 다운로드/삭제는 타
 *       도메인 행을 없는 것으로 취급한다(404·존재 비노출). GC 는 한 건 실패를 격리하고 계속한다.
 */
@Injectable()
export class ManageFilesService
  implements ManageFilesUseCase, CommitReferences, CleanupOrphanFiles
{
  private readonly logger = new Logger(ManageFilesService.name);

  constructor(
    @Inject(FILE_STORE) private readonly store: FileStore,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    @Inject(FILE_CONFIG) private readonly config: FileConfig,
    @Inject(TENANT_CONTEXT) private readonly tenant: TenantContext,
    @Inject(CURRENT_PRINCIPAL) private readonly principals: CurrentPrincipal,
  ) {}

  async upload(file: UploadedFileInput): Promise<UploadResult> {
    const id = randomUUID();
    const domainId = this.tenant.domainId();
    const storageKey = buildStorageKey(domainId, id);
    const record: FileRecord = {
      id,
      domainId,
      originalName: file.originalname,
      mime: file.mimetype,
      sizeBytes: file.size,
      storageKey,
      status: 'temp',
    };
    // 메타(temp) 먼저 — 바이트 저장이 실패하면 깨진(키만 있고 바이트 없는) 행이 GC 로 회수된다.
    await this.store.insertTemp({ ...record, creatorId: this.principals.get()?.userId ?? null });
    await this.storage.put(storageKey, file.buffer, { mime: file.mimetype, sizeBytes: file.size });
    this.logger.log(`파일 업로드 (id=${id}, mime=${file.mimetype}, bytes=${file.size})`);
    return { fileId: id, url: `/files/${id}`, name: file.originalname, mime: file.mimetype, sizeBytes: file.size };
  }

  async download(id: string): Promise<FileDownload | null> {
    const record = await this.store.findInDomain(id, this.tenant.domainId());
    if (!record) return null; // 없음·타 도메인 — 존재 비노출(404).
    const stream = await this.storage.get(record.storageKey);
    return { stream, mime: record.mime, originalName: record.originalName };
  }

  async remove(id: string): Promise<boolean> {
    const domainId = this.tenant.domainId();
    const record = await this.store.findInDomain(id, domainId);
    if (!record) return false; // 없음·타 도메인 — 존재 비노출(404).
    await this.storage.delete(record.storageKey); // 멱등(없는 키 통과).
    await this.store.deleteInDomain(id, domainId);
    this.logger.log(`파일 삭제 (id=${id})`);
    return true;
  }

  async commitReferences(fileIds: string[], manager: EntityManager): Promise<void> {
    if (fileIds.length === 0) return;
    // 현재 테넌트의 참조된 파일만 committed 로 — 행 저장 트랜잭션에 합류(같은 manager).
    await this.store.commit(fileIds, this.tenant.domainId(), manager);
  }

  async run(): Promise<number> {
    const orphans = await this.store.findOrphans(this.config.uploadTempTtlSeconds);
    let reclaimed = 0;
    // 청크로 나눠 처리 — 한 건 실패는 격리하고 계속한다(부분 회수 허용·재실행 안전).
    for (let i = 0; i < orphans.length; i += GC_CHUNK_SIZE) {
      const chunk = orphans.slice(i, i + GC_CHUNK_SIZE);
      for (const record of chunk) {
        try {
          await this.storage.delete(record.storageKey); // 없는 키도 통과.
          await this.store.deleteById(record.id);
          reclaimed += 1;
        } catch (error) {
          // 한 건 실패가 전체를 멈추지 않게 — 다음 GC 에서 다시 시도된다(멱등).
          this.logger.warn(`고아 파일 회수 실패 (id=${record.id}) — 다음 회수에서 재시도: ${String(error)}`);
        }
      }
    }
    if (orphans.length > 0) this.logger.log(`고아 파일 회수 (${reclaimed}/${orphans.length})`);
    return reclaimed;
  }
}
