import { randomUUID } from 'crypto';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  ColumnType,
  DataSource,
  EntitySchema,
  EntitySchemaColumnOptions,
  FindOptionsWhere,
  In,
  ValueTransformer,
} from 'typeorm';
import { buildDataSourceOptions } from '../../../../../shared/persistence/data-source-options';
import { bigintNumberTransformer } from '../../../../../shared/persistence/bigint-number.transformer';
import { GridPage } from '../../../../../shared/query/grid-query';
import { queryAggregate, queryJoinPage, queryPage } from '../../../../../shared/query/query-runner';
import { JoinQuerySpec, JoinSpec, QuerySpec, RefSpec, Scope } from '../../../../../shared/query/query-spec';
import { CurrentPrincipal } from '../../../../../shared/auth/current-principal';
import { TenantContext } from '../../../../../shared/tenant/tenant-context';
import { CommitReferences } from '../../../../../file/application/port/in/commit-references.use-case';
import { EntityColumnDef, EntityDef } from '../../../domain/model/entity-def';
import { collectReferencedFileIds } from '../../../domain/model/file-ref';
import {
  composeColumnSpecs,
  composeUniqueGroups,
  DynamicColumnSpec,
  isArrayColType,
} from '../../../domain/model/dynamic-schema';
import {
  DynamicBulkChanges,
  DynamicEntityStore,
  DynamicJoinSpec,
  RegisteredDynamicEntity,
} from '../../../domain/port/out/dynamic-entity-store';

// numeric 컬럼을 number 로 읽는 transformer — pg 드라이버가 numeric 을 string 으로 돌려주므로
// 읽기 경계에서 정규화한다(col_type=number 와이어 계약 유지).
const numericNumberTransformer: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | number | null) => (value == null ? value : Number(value)),
};

/** 합성 명세 1개 → EntitySchema 컬럼 옵션 — 종류별 PK·자동시각·transformer 를 여기서만 붙인다. */
function toSchemaColumn(spec: DynamicColumnSpec): EntitySchemaColumnOptions {
  switch (spec.kind) {
    case 'id-uuid':
      // 앱이 randomUUID 로 생성해 넣는다(DB uuid 확장 의존 없음 — 기존 메타 테이블 컨벤션).
      return { type: 'uuid', primary: true };
    case 'id-bigint':
      return { type: 'bigint', primary: true, generated: 'increment', transformer: bigintNumberTransformer };
    case 'domain':
      return { type: 'bigint', nullable: false, transformer: bigintNumberTransformer };
    case 'create-date':
      return { type: 'timestamptz', createDate: true };
    case 'update-date':
      return { type: 'timestamptz', updateDate: true };
    case 'audit':
      return { type: 'uuid', nullable: true };
    case 'business':
      return {
        type: spec.pgType as ColumnType,
        ...(spec.length !== undefined ? { length: spec.length } : {}),
        nullable: spec.nullable,
        ...(spec.pgType === 'numeric' ? { transformer: numericNumberTransformer } : {}),
      };
  }
}

/**
 * 동적 엔티티 저장소 포트의 TypeORM 구현 — 전용 DataSource 위의 런타임 등록·DDL 계획·제네릭 CRUD.
 *
 * 무엇: EntitySchema 를 런타임에 만들어 setOptions+buildMetadatas 로 핫 등록하고(재초기화 없음),
 *       schemaBuilder().log() 로 DDL 계획을 뽑고, getRepository(이름) 로 행을 읽고 쓴다.
 * 역할: private API(buildMetadatas) 호출과 전용 DataSource 는 이 파일에만 존재한다(격리 지점 1곳) —
 *       TypeORM 버전업으로 깨지면 여기만 수선한다. 메인 DataSource(정적 18테이블)와 풀이 분리돼
 *       메타 재빌드가 운영 쿼리에 영향을 주지 않는다.
 * 운영: 부팅 시 자체 커넥션 풀(기본 소형)을 연다. 등록은 메모리 상태라 재시작이면 부트스트랩이 복원.
 *       테이블에 domain_id 가 있으면 모든 읽기/쓰기를 현재 테넌트로 스코프하고, 쓰기 시 표준
 *       컬럼(id·테넌트·감사)을 서버 권위로 채운다(클라이언트 값은 이미 유스케이스가 버렸다).
 */
@Injectable()
export class TypeOrmDynamicEntityStore implements DynamicEntityStore, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TypeOrmDynamicEntityStore.name);
  private dataSource!: DataSource;
  // 등록된 동적 엔티티들 — EntitySchema 와 매핑 상태를 이름으로 찾는다(프로세스 메모리 상태).
  private readonly schemas = new Map<string, EntitySchema>();
  private readonly registry = new Map<string, RegisteredDynamicEntity>();

  constructor(
    private readonly poolSize: number,
    private readonly tenant: TenantContext,
    private readonly principals: CurrentPrincipal,
    private readonly fileCommit: CommitReferences,
  ) {}

  async onModuleInit(): Promise<void> {
    // 같은 PG DB·분리 풀 — 동적 메타 재빌드(전역)가 메인 DataSource 와 경합하지 않게 격리한다.
    // DDL 은 게이트(runDdl)로만 실행하므로 synchronize 는 환경과 무관하게 항상 끈다.
    this.dataSource = new DataSource({
      ...buildDataSourceOptions([]),
      synchronize: false,
      extra: { max: this.poolSize },
    });
    await this.dataSource.initialize();
    this.logger.log(`동적 엔티티 전용 DataSource 연결 (pool=${this.poolSize})`);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.dataSource?.isInitialized) await this.dataSource.destroy();
  }

  async register(def: EntityDef, columns: EntityColumnDef[]): Promise<void> {
    // private API 가 버전업으로 사라지면 등록 자체가 또렷이 실패한다(조용한 오동작 금지).
    const rebuild = (this.dataSource as unknown as { buildMetadatas?: () => Promise<void> })
      .buildMetadatas;
    if (typeof rebuild !== 'function') {
      throw new Error(
        'TypeORM private API buildMetadatas() 가 없어요 — 버전업으로 내부가 바뀌었습니다. typeorm-dynamic-entity-store 를 수선하세요.',
      );
    }

    // 기존 테이블(편입·재부팅 재등록) 판별 — 표준 컬럼은 실제 존재하는 것만 매핑한다(강제 부착 없음).
    const shape = await this.existingTableShape(def.tableName);
    const specs = composeColumnSpecs(def, columns, shape?.columnNames);

    const schemaColumns: Record<string, EntitySchemaColumnOptions> = {};
    for (const spec of specs) schemaColumns[spec.name] = toSchemaColumn(spec);

    // 기존 테이블의 unique 제약·인덱스는 실제 이름 그대로 미러링한다 — 스키마 빌더가 "메타에 없는
    // 인덱스"를 drop 으로 계획하는 것을 막는다(편입 DDL 0·재부팅 무변경). 단 매핑 안 된 컬럼(메타에서
    // 빠진 컬럼)을 참조하는 제약은 미러링할 수 없다 — 빼면 그 제약·컬럼이 drop 계획으로 드러난다(정상).
    const mappedNames = new Set(specs.map((spec) => spec.name));
    const mirrorable = <T extends { columns: string[] }>(items: T[]) =>
      items.filter((item) => item.columns.every((column) => mappedNames.has(column)));
    const mirroredUniques = shape ? mirrorable(shape.uniques) : [];
    const mirroredIndices = shape ? mirrorable(shape.indices) : [];
    const mirroredSets = [
      ...mirroredUniques,
      ...mirroredIndices.filter((index) => index.unique),
    ].map((u) => u.columns);
    const sameSet = (a: string[], b: string[]) =>
      a.length === b.length && [...a].sort().join(',') === [...b].sort().join(',');
    const freshGroups = composeUniqueGroups(columns).filter(
      (group) => !mirroredSets.some((set) => sameSet(set, group)),
    );
    const schema = new EntitySchema({
      name: def.name,
      tableName: def.tableName,
      columns: schemaColumns,
      uniques: [
        ...mirroredUniques.map((u) => ({ name: u.name, columns: u.columns })),
        ...freshGroups.map((group) => ({ columns: group })),
      ],
      indices: mirroredIndices.map((index) => ({
        name: index.name,
        columns: index.columns,
        unique: index.unique,
      })),
    });

    // 같은 이름은 교체(재등록) — setOptions 는 메타를 다시 안 만들므로 buildMetadatas 를 명시 호출.
    this.schemas.set(def.name, schema);
    this.dataSource.setOptions({ entities: [...this.schemas.values()] });
    await rebuild.call(this.dataSource);
    this.registry.set(def.name, {
      def,
      columns,
      mappedColumnNames: specs.map((spec) => spec.name),
    });
  }

  registered(name: string): RegisteredDynamicEntity | null {
    return this.registry.get(name) ?? null;
  }

  async planDdl(): Promise<string[]> {
    // 계획만 뽑는다(미실행) — 전용 DataSource 에는 동적 엔티티만 있어 정적 테이블이 안 나온다.
    const planned = await this.dataSource.driver.createSchemaBuilder().log();
    return planned.upQueries.map((query) => query.query);
  }

  async runDdl(statements: string[]): Promise<void> {
    // 한 트랜잭션으로 실행 — PG DDL 은 트랜잭션이 가능해 부분 실행 잔재가 없다.
    await this.dataSource.transaction(async (em) => {
      for (const sql of statements) await em.query(sql);
    });
    this.logger.log(`동적 DDL 실행 (문장 ${statements.length})`);
  }

  async countRows(tableName: string): Promise<number> {
    try {
      // 식별자는 등록 시 검증된 안전 패턴만 들어온다(따옴표 주입 불가).
      const [row] = await this.dataSource.query(
        `SELECT count(*)::int AS n FROM "${tableName}"`,
      );
      return row.n as number;
    } catch {
      return 0; // 테이블이 아직 없으면 소실 추정 0.
    }
  }

  async findPage(
    entityName: string,
    spec: QuerySpec<Record<string, unknown>>,
  ): Promise<GridPage<Record<string, unknown>>> {
    const entry = this.require(entityName);
    // 정적 repo 와 동일한 실행기 — getRepository 경유라 같은 코드가 돈다. 스코프는 자체 테넌트.
    const repo = this.dataSource.getRepository<Record<string, unknown>>(entityName);
    return queryPage(repo, spec, this.accessScope(entry), this.buildRefSpecs(entry));
  }

  /**
   * 참조 메타가 선언된 컬럼을 범용 RefSpec[] 으로 조립한다(shared 는 entity_columns 를 모름 — 여기서 주입).
   * 참조 대상 엔티티명을 등록 레지스트리로 실 테이블명으로 푼다 — 미등록 대상은 표시를 생략한다(원본값 폴백).
   * 갈래는 본 컬럼 col_type 으로 가른다 — array 면 다값(JSON 배열), 그 밖은 단일 식별자.
   */
  private buildRefSpecs(entry: RegisteredDynamicEntity): RefSpec[] {
    const refs: RefSpec[] = [];
    for (const column of entry.columns) {
      if (!column.refEntity || !column.refValueField || !column.refDisplayField) continue;
      const target = this.registry.get(column.refEntity);
      if (!target) continue;
      refs.push({
        column: column.name,
        kind: isArrayColType(column.colType) ? 'array' : 'single',
        refTable: target.def.tableName,
        valueField: column.refValueField,
        displayField: column.refDisplayField,
        displayAlias: `${column.name}__display`,
      });
    }
    return refs;
  }

  async findPageJoined(
    entityName: string,
    join: DynamicJoinSpec | DynamicJoinSpec[],
    spec: JoinQuerySpec,
  ): Promise<GridPage<Record<string, unknown>>> {
    const entry = this.require(entityName);
    const repo = this.dataSource.getRepository<Record<string, unknown>>(entityName);
    // join 대상 동적 엔티티명을 등록 레지스트리로 실 테이블명으로 푼다(미등록은 require 가 행동 가능 에러로 던짐).
    const specs = Array.isArray(join) ? join : [join];
    const joins: JoinSpec[] = specs.map((j) => ({
      table: this.require(j.entity).def.tableName,
      as: j.as,
      type: j.type,
      on: j.on,
      select: j.select,
    }));
    // 스코프는 A 최상위 where + 각 join ON 에 병합된다(테넌트 격리). join 대상이 domain_id 를 공유한다고 본다.
    return queryJoinPage(repo, joins, spec, this.accessScope(entry));
  }

  async findById(entityName: string, id: string | number): Promise<Record<string, unknown> | null> {
    const entry = this.require(entityName);
    return this.dataSource
      .getRepository<Record<string, unknown>>(entityName)
      .findOne({
        // 스코프 값은 등호/FindOperator 맵 — TypeORM where 형으로 좁힌다(경계 캐스팅).
        where: { [entry.def.idField]: id, ...this.accessScope(entry) } as FindOptionsWhere<Record<string, unknown>>,
      });
  }

  async distinctValues(entityName: string, column: string): Promise<unknown[]> {
    const entry = this.require(entityName);
    const repo = this.dataSource.getRepository<Record<string, unknown>>(entityName);
    // groupBy=[column]·집계 0 이 곧 distinct(중복 제거) — 정렬 오름차순, 테넌트 스코프 자체 주입.
    const rows = await queryAggregate(
      repo,
      { groupBy: [column], aggregates: [], orderBy: [{ ref: column, dir: 'asc' }] },
      this.accessScope(entry),
    );
    return rows.map((row) => row[column]);
  }

  async applyBulk(entityName: string, changes: DynamicBulkChanges): Promise<void> {
    const entry = this.require(entityName);
    const scope = this.accessScope(entry);
    const mapped = new Set(entry.mappedColumnNames);
    // 감사 컬럼에 기록할 현재 요청의 principal(인증 미도입·익명이면 null — 현행 그대로).
    const principalId = this.principals.get()?.userId ?? null;
    // file 콜타입 컬럼들 — 저장될 행값에서 참조 fileId 를 모아 같은 트랜잭션에서 커밋한다.
    const fileColumns = entry.columns.filter((column) => column.colType === 'file').map((column) => column.name);
    // created/updated/deleted 를 한 트랜잭션으로 — 부분 성공이 데이터를 어중간하게 남기지 않는다.
    await this.dataSource.transaction(async (em) => {
      const repo = em.getRepository<Record<string, unknown>>(entityName);
      if (changes.deleted.length > 0) {
        await repo.delete({ [entry.def.idField]: In(changes.deleted), ...scope } as FindOptionsWhere<Record<string, unknown>>);
      }
      for (const { id, values } of changes.updated) {
        // 감사 컬럼은 서버 권위 — 수정자를 현재 principal 로 덮는다(존재할 때만). updated_at 은 자동.
        const audited = mapped.has('updater_id') ? { ...values, updater_id: principalId } : values;
        await repo.update({ [entry.def.idField]: id, ...scope } as FindOptionsWhere<Record<string, unknown>>, audited);
      }
      if (changes.created.length > 0) {
        // 생성분은 표준 컬럼을 서버 값으로 채워 모아서 한 번에 insert 한다(batch).
        const rows = changes.created.map((values) => ({
          ...values,
          // uuid 는 앱 생성·bigint 는 DB 자동증가라 키를 아예 안 넣는다.
          ...(entry.def.idType === 'uuid' && mapped.has('id') ? { id: randomUUID() } : {}),
          ...(mapped.has('domain_id') ? { domain_id: this.tenant.domainId() } : {}),
          ...(mapped.has('creator_id') ? { creator_id: principalId } : {}),
          ...(mapped.has('updater_id') ? { updater_id: principalId } : {}),
        }));
        await repo.save(rows);
      }
      // 참조된 파일을 같은 트랜잭션에서 committed 로 — 롤백 시 파일은 temp 로 남아 GC 가 회수한다.
      const fileIds = collectReferencedFileIds(changes, fileColumns);
      if (fileIds.length > 0) await this.fileCommit.commitReferences(fileIds, em);
    });
  }

  /** 등록 안 된 이름 접근은 코드 결함(유스케이스가 등록을 보장) — 즉시 던져 드러낸다. */
  private require(entityName: string): RegisteredDynamicEntity {
    const entry = this.registry.get(entityName);
    if (!entry) {
      throw new Error(`동적 엔티티 '${entityName}' 가 등록돼 있지 않아요 — register 가 먼저 호출돼야 합니다.`);
    }
    return entry;
  }

  /**
   * 접근 스코프 — 테넌트 조건에 현재 principal 의 행 수준 scope(권한 row_scope 합성)를 AND 병합한다.
   * 행 scope 가 비면(미인증·미도입·행 제한 없는 권한) 기존 테넌트 스코프와 완전히 같다(파리티).
   * domain_id 가 없는 편입 테이블은 빈 조건(현행 그대로). 테넌트 키는 행 scope 가 덮을 수 없게 뒤에 둔다.
   */
  private accessScope(entry: RegisteredDynamicEntity): Scope {
    return entry.mappedColumnNames.includes('domain_id')
      ? { ...this.principals.rowScope(), domain_id: this.tenant.domainId() }
      : {};
  }

  /**
   * 실 테이블의 형상(컬럼 이름·unique 제약·인덱스) — 테이블이 없으면 undefined(생성 케이스).
   * 등록 시 1회만 도는 카탈로그 조회다(요청 경로 아님).
   */
  private async existingTableShape(tableName: string): Promise<
    | {
        columnNames: string[];
        uniques: { name: string; columns: string[] }[];
        indices: { name: string; columns: string[]; unique: boolean }[];
      }
    | undefined
  > {
    const columns: { column_name: string }[] = await this.dataSource.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = $1`,
      [tableName],
    );
    if (columns.length === 0) return undefined;

    // unique 제약(uniques 옵션으로 만든 것) — 이름 그대로 미러링해야 drop 계획이 안 나온다.
    const uniques: { name: string; columns: string[] }[] = await this.dataSource.query(
      `SELECT c.conname AS name, array_agg(a.attname::text ORDER BY x.ord) AS columns
         FROM pg_constraint c
         JOIN pg_class t ON t.oid = c.conrelid
         JOIN pg_namespace n ON n.oid = t.relnamespace
         JOIN unnest(c.conkey) WITH ORDINALITY AS x(attnum, ord) ON true
         JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = x.attnum
        WHERE c.contype = 'u' AND t.relname = $1 AND n.nspname = current_schema()
        GROUP BY c.conname`,
      [tableName],
    );
    // 인덱스(@Index 류) — PK·제약 동반 인덱스는 제외하고 unique 여부와 함께 미러링한다.
    const indices: { name: string; columns: string[]; unique: boolean }[] =
      await this.dataSource.query(
        `SELECT i.relname AS name, ix.indisunique AS "unique", array_agg(a.attname::text ORDER BY x.ord) AS columns
           FROM pg_index ix
           JOIN pg_class t ON t.oid = ix.indrelid
           JOIN pg_class i ON i.oid = ix.indexrelid
           JOIN pg_namespace n ON n.oid = t.relnamespace
           JOIN unnest(ix.indkey) WITH ORDINALITY AS x(attnum, ord) ON true
           JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = x.attnum
          WHERE t.relname = $1 AND n.nspname = current_schema()
            AND NOT ix.indisprimary
            AND ix.indexrelid NOT IN (SELECT conindid FROM pg_constraint WHERE conrelid = t.oid)
          GROUP BY i.relname, ix.indisunique`,
        [tableName],
      );
    return { columnNames: columns.map((row) => row.column_name), uniques, indices };
  }
}
