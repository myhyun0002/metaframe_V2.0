import { randomUUID } from 'crypto';
import { EntityColumnDef, EntityDef, IdType, ColType } from '../../../domain/model/entity-def';
import {
  NewEntityColumnDef,
  NewEntityDef,
} from '../../../domain/port/out/entity-def-repository';
import { EntityColumnDefOrmEntity } from './entity-column-def.orm-entity';
import { EntityDefOrmEntity } from './entity-def.orm-entity';

/**
 * 동적 엔티티 메타 도메인↔ORM 변환 매퍼 — 영속 모델과 순수 도메인을 잇는 경계.
 *
 * 무엇: entities/entity_columns 행을 도메인 타입으로 복원하고(toX), 신규 입력을 기본값·uuid 를 채운
 *       ORM 엔티티로 만든다(fromNewX — 관리 화면 bulk·시드가 쓴다).
 * 운영: 테넌트(domainId)·감사 컬럼은 영속 전용이라 도메인에 올리지 않는다(HTTP 로도 안 나간다).
 */
export const EntityDefMapper = {
  toDef(orm: EntityDefOrmEntity): EntityDef {
    return {
      id: orm.id,
      name: orm.name,
      tableName: orm.tableName,
      description: orm.description,
      resourceUrl: orm.resourceUrl,
      saveUrl: orm.saveUrl,
      idField: orm.idField,
      idType: orm.idType as IdType,
      extEntity: orm.extEntity,
      clearPlatformCacheOnSave: orm.clearPlatformCacheOnSave,
    };
  },

  fromNewDef(input: NewEntityDef, domainId: number, principalId: string | null): EntityDefOrmEntity {
    const orm = new EntityDefOrmEntity();
    orm.id = randomUUID();
    orm.domainId = domainId;
    orm.name = input.name;
    orm.tableName = input.tableName;
    orm.description = input.description ?? null;
    orm.resourceUrl = input.resourceUrl;
    orm.saveUrl = input.saveUrl;
    orm.idField = input.idField ?? 'id';
    orm.idType = input.idType ?? 'uuid';
    orm.extEntity = null;
    orm.clearPlatformCacheOnSave = input.clearPlatformCacheOnSave ?? false;
    // 감사 컬럼 — 현재 요청의 principal(인증 미도입·익명이면 null)을 기록한다.
    orm.creatorId = principalId;
    orm.updaterId = principalId;
    return orm;
  },

  toColumn(orm: EntityColumnDefOrmEntity): EntityColumnDef {
    return {
      id: orm.id,
      entityId: orm.entityId,
      name: orm.name,
      description: orm.description,
      colType: orm.colType as ColType,
      colSize: orm.colSize,
      nullable: orm.nullable,
      pk: orm.pk,
      rank: orm.rank,
      uniqRank: orm.uniqRank,
      term: orm.term,
      refEntity: orm.refEntity,
      refValueField: orm.refValueField,
      refDisplayField: orm.refDisplayField,
    };
  },

  fromNewColumn(
    input: NewEntityColumnDef,
    entityId: string,
    domainId: number,
    principalId: string | null,
  ): EntityColumnDefOrmEntity {
    const orm = new EntityColumnDefOrmEntity();
    orm.id = randomUUID();
    orm.domainId = domainId;
    orm.entityId = entityId;
    orm.name = input.name;
    orm.description = input.description ?? null;
    orm.colType = input.colType;
    orm.colSize = input.colSize ?? null;
    orm.nullable = input.nullable ?? true;
    orm.pk = input.pk ?? false;
    orm.rank = input.rank ?? 0;
    orm.uniqRank = input.uniqRank ?? null;
    orm.term = input.term ?? null;
    orm.refEntity = input.refEntity ?? null;
    orm.refValueField = input.refValueField ?? null;
    orm.refDisplayField = input.refDisplayField ?? null;
    orm.creatorId = principalId;
    orm.updaterId = principalId;
    return orm;
  },
};
