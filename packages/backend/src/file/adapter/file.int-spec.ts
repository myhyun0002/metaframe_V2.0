import { TEST_UPLOAD_DIR } from './file-it-env';
import { randomUUID } from 'crypto';
import { mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { AddressInfo } from 'net';
import { Readable } from 'stream';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TENANT_CONTEXT, TenantContext } from '../../shared/tenant/tenant-context';
import { DEFAULT_DOMAIN_NAME } from '../../platform/adapter/out/tenant/static-tenant-context';
import { buildPlatformDataSourceOptions } from '../../platform/adapter/out/persistence/typeorm.options';
import {
  APPLY_ENTITY_DDL_USE_CASE,
  ApplyEntityDdlUseCase,
} from '../../platform/dynamic-entity/application/port/in/apply-entity-ddl.use-case';
import {
  GENERIC_DATA_USE_CASE,
  GenericDataUseCase,
} from '../../platform/dynamic-entity/application/port/in/generic-data.use-case';
import { EntityColumnDefOrmEntity } from '../../platform/dynamic-entity/adapter/out/persistence/entity-column-def.orm-entity';
import { EntityDefOrmEntity } from '../../platform/dynamic-entity/adapter/out/persistence/entity-def.orm-entity';
import { DynamicEntityModule } from '../../platform/dynamic-entity/adapter/dynamic-entity.module';
import { CLEANUP_ORPHAN_FILES, CleanupOrphanFiles } from '../application/port/in/cleanup-orphan-files.use-case';
import { FileModule } from './file.module';
import { LocalDiskStorage } from './out/storage/local-disk-storage';

/** 스트림을 Buffer 로 모은다(다운로드 검증용). */
async function drain(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

describe('LocalDiskStorage (실 디스크 — put/get/delete 멱등)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mf-localdisk-'));
  const storage = new LocalDiskStorage(dir);
  const key = '7/2b1c9e4a-0000-4000-8000-000000000001';

  it('put 후 get 으로 같은 바이트를 읽는다', async () => {
    await storage.put(key, Buffer.from('hello'), { mime: 'text/plain', sizeBytes: 5 });
    expect((await drain(await storage.get(key))).toString()).toBe('hello');
  });

  it('같은 키 put 은 덮어쓴다(멱등)', async () => {
    await storage.put(key, Buffer.from('again'), { mime: 'text/plain', sizeBytes: 5 });
    expect((await drain(await storage.get(key))).toString()).toBe('again');
  });

  it('없는 키 get 은 에러로 던진다(빈 스트림 침묵 금지)', async () => {
    await expect(storage.get('7/00000000-0000-4000-8000-000000000099')).rejects.toThrow();
  });

  it('delete 는 멱등 — 이미 없는 키도 통과한다', async () => {
    await storage.delete(key);
    await expect(storage.delete(key)).resolves.toBeUndefined();
    await expect(storage.get(key)).rejects.toThrow();
  });

  it('형식 밖 키(경로 주입)는 거부한다', async () => {
    await expect(storage.put('../escape', Buffer.from('x'), { mime: 'text/plain', sizeBytes: 1 })).rejects.toThrow();
  });
});

describe('file 모듈 통합 (HTTP·커밋·GC·死메타0)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let tenant: TenantContext;
  let data: GenericDataUseCase;
  let applyDdl: ApplyEntityDdlUseCase;
  let cleanup: CleanupOrphanFiles;
  let baseUrl: string;

  const PNG = Buffer.from('\x89PNG\r\n\x1a\nfake-image-bytes', 'binary');

  /** 멀티파트 POST /files. */
  async function postFile(bytes: Buffer, type: string, name: string): Promise<Response> {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(bytes)], { type }), name);
    return fetch(`${baseUrl}/files`, { method: 'POST', body: form });
  }

  /** 현재 테넌트의 files 행 1건. */
  async function fileRow(id: string): Promise<{ status: string; storage_key: string } | undefined> {
    const rows = await dataSource.query(`SELECT status, storage_key FROM files WHERE id = $1`, [id]);
    return rows[0];
  }

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        FileModule,
        DynamicEntityModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    await app.listen(0);
    const port = (app.getHttpServer().address() as AddressInfo).port;
    baseUrl = `http://127.0.0.1:${port}`;

    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    tenant = app.get<TenantContext>(TENANT_CONTEXT, { strict: false });
    await dataSource.query(
      `INSERT INTO domains (id, name, created_at, updated_at) VALUES ($1, $2, now(), now())`,
      [tenant.domainId(), DEFAULT_DOMAIN_NAME],
    );
    await dataSource.query(`DROP TABLE IF EXISTS it_file_docs CASCADE`);
    data = app.get<GenericDataUseCase>(GENERIC_DATA_USE_CASE, { strict: false });
    applyDdl = app.get<ApplyEntityDdlUseCase>(APPLY_ENTITY_DDL_USE_CASE, { strict: false });
    cleanup = app.get<CleanupOrphanFiles>(CLEANUP_ORPHAN_FILES, { strict: false });
  });

  afterAll(async () => {
    await app?.close();
  });

  // ── POST /files ────────────────────────────────────────────────────────────

  it('POST /files — temp 행 insert + 디스크에 바이트 저장 + 201 응답 형상', async () => {
    const res = await postFile(PNG, 'image/png', 'pic.png');
    expect(res.status).toBe(201);
    const body = (await res.json()) as { fileId: string; url: string; name: string; mime: string; sizeBytes: number };
    expect(body.url).toBe(`/files/${body.fileId}`);
    expect(body.name).toBe('pic.png');
    expect(body.mime).toBe('image/png');
    expect(body.sizeBytes).toBe(PNG.length);

    const row = await fileRow(body.fileId);
    expect(row?.status).toBe('temp');
    // 디스크에 실제 바이트가 쓰였는지 — storage_key 경로로 직접 읽는다.
    const onDisk = readFileSync(join(TEST_UPLOAD_DIR, row!.storage_key));
    expect(onDisk.equals(PNG)).toBe(true);
  });

  it('POST /files — 크기 초과는 413(한도 안내)', async () => {
    const tooBig = Buffer.alloc(2048, 1); // 한도 1KB 초과
    const res = await postFile(tooBig, 'image/png', 'big.png');
    expect(res.status).toBe(413);
    const body = (await res.json()) as { message: string };
    expect(body.message).toContain('MB');
  });

  it('POST /files — 비허용 MIME 은 415(허용 목록 안내)', async () => {
    const res = await postFile(Buffer.from('plain'), 'text/plain', 'note.txt');
    expect(res.status).toBe(415);
    const body = (await res.json()) as { message: string };
    expect(body.message).toContain('image/*');
  });

  it('POST /files — 파일 파트 누락은 400', async () => {
    const res = await fetch(`${baseUrl}/files`, { method: 'POST', body: new FormData() });
    expect(res.status).toBe(400);
  });

  // ── GET /files/:id ───────────────────────────────────────────────────────────

  it('GET /files/:id — 이미지면 inline·Content-Type·RFC5987 filename* 스트림', async () => {
    const up = (await (await postFile(PNG, 'image/png', '사진.png')).json()) as { fileId: string };
    const res = await fetch(`${baseUrl}/files/${up.fileId}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/png');
    const disposition = res.headers.get('content-disposition') ?? '';
    expect(disposition).toContain('inline');
    expect(disposition).toContain(`filename*=UTF-8''${encodeURIComponent('사진.png')}`);
    expect(Buffer.from(await res.arrayBuffer()).equals(PNG)).toBe(true);
  });

  it('GET /files/:id — 비이미지(pdf)는 attachment', async () => {
    const up = (await (await postFile(Buffer.from('%PDF-1.4'), 'application/pdf', 'doc.pdf')).json()) as { fileId: string };
    const res = await fetch(`${baseUrl}/files/${up.fileId}`);
    expect(res.headers.get('content-disposition')).toContain('attachment');
  });

  it('GET /files/:id — 타 도메인 파일은 404(존재 비노출)', async () => {
    const otherId = randomUUID();
    await dataSource.query(
      `INSERT INTO files (id, domain_id, original_name, mime, size_bytes, storage_key, status, created_at, updated_at)
       VALUES ($1, $2, 'x.png', 'image/png', 3, $3, 'temp', now(), now())`,
      [otherId, tenant.domainId() + 9999, `${tenant.domainId() + 9999}/${otherId}`],
    );
    expect((await fetch(`${baseUrl}/files/${otherId}`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/files/${otherId}`, { method: 'DELETE' })).status).toBe(404);
  });

  // ── DELETE /files/:id ─────────────────────────────────────────────────────────

  it('DELETE /files/:id — 스토리지+행 삭제 후 다운로드 404', async () => {
    const up = (await (await postFile(PNG, 'image/png', 'del.png')).json()) as { fileId: string };
    expect((await fetch(`${baseUrl}/files/${up.fileId}`, { method: 'DELETE' })).status).toBe(200);
    expect(await fileRow(up.fileId)).toBeUndefined();
    expect((await fetch(`${baseUrl}/files/${up.fileId}`)).status).toBe(404);
  });

  // ── 死메타 0 체인: file 콜타입 → DDL → /data 저장 → 커밋 → 다운로드 ─────────────────

  /** file 콜타입 컬럼 1개를 가진 엔티티를 시드하고 DDL 적용. */
  async function seedFileEntity(): Promise<void> {
    const id = randomUUID();
    const domainId = tenant.domainId();
    await dataSource.getRepository(EntityDefOrmEntity).save({
      id, domainId, name: 'it_file_docs', tableName: 'it_file_docs', description: null,
      resourceUrl: '/data/it_file_docs', saveUrl: '/data/it_file_docs/bulk', idField: 'id',
      idType: 'uuid', extEntity: null, clearPlatformCacheOnSave: false, creatorId: null, updaterId: null,
    });
    await dataSource.getRepository(EntityColumnDefOrmEntity).save([
      { id: randomUUID(), domainId, entityId: id, name: 'title', description: null, colType: 'string',
        colSize: null, nullable: false, pk: false, rank: 1, uniqRank: 1, term: null,
        refEntity: null, refValueField: null, refDisplayField: null, creatorId: null, updaterId: null },
      { id: randomUUID(), domainId, entityId: id, name: 'attachment', description: null, colType: 'file',
        colSize: null, nullable: true, pk: false, rank: 2, uniqRank: null, term: null,
        refEntity: null, refValueField: null, refDisplayField: null, creatorId: null, updaterId: null },
    ]);
    const result = await applyDdl.apply(id, false);
    expect(result?.applied).toBe(true);
  }

  it('빌더 file 콜타입 → DDL text 컬럼 → /data 저장 → 커밋 → GET 다운로드(전 체인)', async () => {
    await seedFileEntity();
    // DDL: file 콜타입이 PG text 컬럼으로 생성됐는지.
    const cols: { column_name: string; data_type: string }[] = await dataSource.query(
      `SELECT column_name, data_type FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'it_file_docs'`,
    );
    expect(cols.find((c) => c.column_name === 'attachment')?.data_type).toBe('text');

    // 업로드 → envelope → 행 저장(bulk) → 커밋.
    const up = (await (await postFile(PNG, 'image/png', 'chain.png')).json()) as { fileId: string };
    expect((await fileRow(up.fileId))?.status).toBe('temp');
    const envelope = JSON.stringify({ fileId: up.fileId, name: 'chain.png', mime: 'image/png' });
    await data.saveBulk('it_file_docs', { created: [{ title: 'row1', attachment: envelope }] });
    expect((await fileRow(up.fileId))?.status).toBe('committed');

    // 다운로드 — 같은 바이트.
    const res = await fetch(`${baseUrl}/files/${up.fileId}`);
    expect(Buffer.from(await res.arrayBuffer()).equals(PNG)).toBe(true);
  });

  it('커밋 멱등 — 이미 committed 인 파일을 다시 저장해도 같은 결과', async () => {
    const up = (await (await postFile(PNG, 'image/png', 'idem.png')).json()) as { fileId: string };
    const envelope = JSON.stringify({ fileId: up.fileId, name: 'idem.png', mime: 'image/png' });
    const saved = await dataSource.query(`SELECT id FROM it_file_docs WHERE title = 'row1'`);
    await data.saveBulk('it_file_docs', { updated: [{ id: saved[0].id, attachment: envelope }] });
    expect((await fileRow(up.fileId))?.status).toBe('committed');
    // 같은 envelope 로 한 번 더 — 멱등.
    await data.saveBulk('it_file_docs', { updated: [{ id: saved[0].id, attachment: envelope }] });
    expect((await fileRow(up.fileId))?.status).toBe('committed');
  });

  it('롤백 시 temp 유지 — 행 저장 실패(NOT NULL)면 파일은 committed 로 올라가지 않는다', async () => {
    const up = (await (await postFile(PNG, 'image/png', 'rollback.png')).json()) as { fileId: string };
    const envelope = JSON.stringify({ fileId: up.fileId, name: 'rollback.png', mime: 'image/png' });
    // title 은 NOT NULL — 누락하면 PG 가 거부해 트랜잭션 전체가 롤백된다.
    await expect(
      data.saveBulk('it_file_docs', { created: [{ attachment: envelope }] }),
    ).rejects.toThrow();
    expect((await fileRow(up.fileId))?.status).toBe('temp');
  });

  // ── cleanupOrphanFiles ─────────────────────────────────────────────────────────

  /** 파일의 created_at 을 과거로 밀어 TTL 고아로 만든다. */
  async function ageFile(id: string, seconds: number): Promise<void> {
    await dataSource.query(
      `UPDATE files SET created_at = now() - ($2 || ' seconds')::interval WHERE id = $1`,
      [id, String(seconds)],
    );
  }

  it('cleanupOrphanFiles — TTL 지난 temp 는 회수(행+바이트), 멱등 재실행 안전', async () => {
    const up = (await (await postFile(PNG, 'image/png', 'orphan.png')).json()) as { fileId: string };
    const key = (await fileRow(up.fileId))!.storage_key;
    await ageFile(up.fileId, 90000); // TTL(86400) 초과
    const reclaimed = await cleanup.run();
    expect(reclaimed).toBeGreaterThanOrEqual(1);
    expect(await fileRow(up.fileId)).toBeUndefined();
    expect(() => readFileSync(join(TEST_UPLOAD_DIR, key))).toThrow();
    // 멱등 — 다시 돌려도 에러 없음.
    await expect(cleanup.run()).resolves.toBeGreaterThanOrEqual(0);
  });

  it('cleanupOrphanFiles — committed 는 불가침(TTL 지나도 회수 안 함)', async () => {
    const up = (await (await postFile(PNG, 'image/png', 'kept.png')).json()) as { fileId: string };
    const envelope = JSON.stringify({ fileId: up.fileId, name: 'kept.png', mime: 'image/png' });
    await data.saveBulk('it_file_docs', { created: [{ title: 'kept', attachment: envelope }] });
    await ageFile(up.fileId, 90000);
    await cleanup.run();
    expect((await fileRow(up.fileId))?.status).toBe('committed');
  });

  it('cleanupOrphanFiles — 디스크 바이트가 이미 없어도 행을 회수한다(부분 실패 격리)', async () => {
    const up = (await (await postFile(PNG, 'image/png', 'half.png')).json()) as { fileId: string };
    const key = (await fileRow(up.fileId))!.storage_key;
    await new LocalDiskStorage(TEST_UPLOAD_DIR).delete(key); // 바이트만 미리 제거
    await ageFile(up.fileId, 90000);
    await cleanup.run();
    expect(await fileRow(up.fileId)).toBeUndefined();
  });
});
