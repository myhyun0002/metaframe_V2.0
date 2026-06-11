import { randomUUID } from 'crypto';
import { CommonCode, CommonCodeDetail } from '../../../domain/model/common-code';
import { NewCommonCode, NewCommonCodeDetail } from '../../../domain/port/out/common-code-repository';
import { CommonCodeOrmEntity } from './common-code.orm-entity';
import { CommonCodeDetailOrmEntity } from './common-code-detail.orm-entity';

/**
 * 공통코드 도메인↔ORM 엔티티 변환 매퍼 — 영속 모델과 순수 도메인을 잇는 경계.
 *
 * 무엇: common_codes/common_code_details 행을 도메인 타입으로 복원(toX)하고, 신규 입력을 기본값·uuid 를
 * 채운 ORM 엔티티로 만든다(fromNewX).
 * 운영: uuid 는 앱이 생성해 넣어 DB uuid 확장 의존을 없앤다. 테넌트(domainId)는 호출측(리포지토리)이
 *       TenantContext 에서 받아 넘긴다 — 도메인 타입에는 없는 영속 전용 값이라 toX 복원에는 나타나지
 *       않는다(HTTP 로도 안 나간다). data_1~5·감사 컬럼도 영속 전용이라 도메인에 올리지 않는다.
 */
export const CommonCodeMapper = {
  toGroup(orm: CommonCodeOrmEntity): CommonCode {
    return {
      id: orm.id,
      name: orm.name,
      description: orm.description,
      bundle: orm.bundle,
    };
  },

  fromNewGroup(input: NewCommonCode, domainId: number, principalId: string | null): CommonCodeOrmEntity {
    const orm = new CommonCodeOrmEntity();
    orm.id = randomUUID();
    orm.domainId = domainId;
    orm.name = input.name;
    orm.description = input.description ?? null;
    orm.bundle = input.bundle ?? null;
    // 감사 컬럼 — 현재 요청의 principal(인증 미도입·익명이면 null)을 기록한다.
    orm.creatorId = principalId;
    orm.updaterId = principalId;
    return orm;
  },

  toDetail(orm: CommonCodeDetailOrmEntity): CommonCodeDetail {
    return {
      id: orm.id,
      parentId: orm.parentId,
      name: orm.name,
      description: orm.description,
      rank: orm.rank,
    };
  },

  fromNewDetail(
    input: NewCommonCodeDetail,
    parentId: string,
    domainId: number,
    principalId: string | null,
  ): CommonCodeDetailOrmEntity {
    const orm = new CommonCodeDetailOrmEntity();
    orm.id = randomUUID();
    orm.domainId = domainId;
    orm.parentId = parentId;
    orm.name = input.name;
    orm.description = input.description;
    orm.rank = input.rank ?? 0;
    orm.data1 = null;
    orm.data2 = null;
    orm.data3 = null;
    orm.data4 = null;
    orm.data5 = null;
    orm.creatorId = principalId;
    orm.updaterId = principalId;
    return orm;
  },
};
