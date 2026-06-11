import { Module, Provider } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformModule } from '../../platform/adapter/platform.module';
import { ManageFilesService } from '../application/manage-files.service';
import { CLEANUP_ORPHAN_FILES } from '../application/port/in/cleanup-orphan-files.use-case';
import { COMMIT_REFERENCES } from '../application/port/in/commit-references.use-case';
import { MANAGE_FILES_USE_CASE } from '../application/port/in/manage-files.use-case';
import { FILE_STORE } from '../application/port/out/file-store';
import { FileConfig, FILE_CONFIG, buildFileConfigFromEnv } from '../file-config';
import { STORAGE_PORT } from '../domain/port/out/storage-port';
import { FilesController } from './in/web/files.controller';
import { FileOrmEntity } from './out/persistence/file.orm-entity';
import { TypeOrmFileStore } from './out/persistence/typeorm-file-store';
import { LocalDiskStorage } from './out/storage/local-disk-storage';
import { StoragePortRegistry } from './out/storage/storage-port-registry';

/**
 * file 모듈 조립 — 범용 파일 업로드(스토리지 포트·files 원장·HTTP·참조 커밋·고아 GC)의 묶음.
 *
 * 무엇: 이 모듈을 imports 에 올린 호스트는 /files HTTP 3종과 file 콜타입 참조 커밋이 켜진다. 저장소는
 *       기본 로컬 디스크(StoragePortRegistry 위임)이고, 소비 서비스(L2)는 레지스트리에 자기 어댑터를
 *       등록해 교체한다(L1 수정 0). 고아 회수 트리거는 호스트가 소유한다(유스케이스만 export).
 * 운영: PlatformModule 의 테넌트 해석·CurrentPrincipal 컨텍스트를 공유한다. files ORM 엔티티는 forFeature
 *       + 호스트 autoLoadEntities 로 메인 DataSource 에 합류한다. STORAGE_PORT 는 위임체 1개라 부팅 순서와
 *       무관하게 교체 등록을 받는다.
 */
const providers: Provider[] = [
  { provide: FILE_CONFIG, useFactory: buildFileConfigFromEnv },
  // 기본 저장소 어댑터(로컬 디스크) — 설정 루트로 1회 조립.
  { provide: LocalDiskStorage, useFactory: (config: FileConfig) => new LocalDiskStorage(config.uploadStorageDir), inject: [FILE_CONFIG] },
  // 1-슬롯 교체 위임체 — 유스케이스가 주입받는 STORAGE_PORT 의 실체이자 L2 교체 지점.
  { provide: StoragePortRegistry, useFactory: (fallback: LocalDiskStorage) => new StoragePortRegistry(fallback), inject: [LocalDiskStorage] },
  { provide: STORAGE_PORT, useExisting: StoragePortRegistry },
  { provide: FILE_STORE, useClass: TypeOrmFileStore },
  // 세 입력 포트(업로드·커밋·GC)를 한 서비스가 구현한다 — 같은 인스턴스를 공유한다.
  ManageFilesService,
  { provide: MANAGE_FILES_USE_CASE, useExisting: ManageFilesService },
  { provide: COMMIT_REFERENCES, useExisting: ManageFilesService },
  { provide: CLEANUP_ORPHAN_FILES, useExisting: ManageFilesService },
];

@Module({
  imports: [TypeOrmModule.forFeature([FileOrmEntity]), PlatformModule],
  controllers: [FilesController],
  providers,
  // STORAGE_PORT(유스케이스 주입)·StoragePortRegistry(L2 어댑터 교체)·COMMIT_REFERENCES(동적 엔티티 커밋)·
  // CLEANUP_ORPHAN_FILES(호스트 GC 트리거)를 공개한다.
  exports: [STORAGE_PORT, StoragePortRegistry, COMMIT_REFERENCES, CLEANUP_ORPHAN_FILES],
})
export class FileModule {}
