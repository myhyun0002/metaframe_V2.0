import { Column, Entity } from 'typeorm';
import { StandardOrmEntity } from '../../../../shared/persistence/standard-orm-entity';
import { bigintNumberTransformer } from '../../../../shared/persistence/bigint-number.transformer';
import { FileStatus } from '../../../domain/model/file-record';

/**
 * files 테이블에 매핑되는 TypeORM 엔티티 — 업로드 파일 1건의 DB 표현(중앙 단일 원장).
 *
 * 무엇: 누가(creator)·어느 테넌트(domain)·무엇을(원본명·MIME·크기)·어디에(storage_key)·확정됐나(status)를
 *       담는 파일 원장 행. 실제 바이트는 스토리지(StoragePort)에 있고 이 행은 메타만 보관한다.
 * 운영: 업로드 시 status='temp' 로 들어오고, 행 저장(참조 확정)으로 'committed' 가 된다. temp 가 TTL 을
 *       넘기면 고아 GC 가 회수한다. id 는 앱이 생성(uuid)하며 다운로드 경로 /files/{id} 의 식별값이다.
 */
@Entity('files')
export class FileOrmEntity extends StandardOrmEntity {
  // 사용자가 올린 원본 파일명 — 다운로드 Content-Disposition·셀 표시용. 경로/키엔 절대 안 쓴다.
  @Column({ name: 'original_name', type: 'varchar' })
  originalName!: string;

  // 업로드 시 검증·확정된 MIME — 다운로드 Content-Type·web 썸네일/링크 분기 기준.
  @Column({ name: 'mime', type: 'varchar' })
  mime!: string;

  // 파일 크기(바이트). bigint 라 드라이버 string 을 number 로 정규화한다.
  @Column({ name: 'size_bytes', type: 'bigint', transformer: bigintNumberTransformer })
  sizeBytes!: number;

  // 스토리지 포트 키({domainId}/{fileId}) — 실제 바이트의 위치. 비면 깨진 행.
  @Column({ name: 'storage_key', type: 'varchar' })
  storageKey!: string;

  // 수명 상태 — 'temp'(업로드됨·행 저장 전) → 'committed'(행 저장으로 참조 확정). temp 가 TTL 지나면 고아.
  @Column({ name: 'status', type: 'varchar' })
  status!: FileStatus;
}
