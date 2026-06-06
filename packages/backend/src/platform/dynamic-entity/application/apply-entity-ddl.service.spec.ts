import { BadRequestException } from '@nestjs/common';
import { DynamicEntityStore } from '../domain/port/out/dynamic-entity-store';
import { EntityDef } from '../domain/model/entity-def';
import { ApplyEntityDdlService } from './apply-entity-ddl.service';
import { RegisterEntityUseCase } from './port/in/register-entity.use-case';

const DEF: EntityDef = {
  id: 'e1', name: 'widgets', tableName: 'widgets', description: null,
  resourceUrl: '/data/widgets', saveUrl: '/data/widgets/bulk', idField: 'id',
  idType: 'uuid', extEntity: null, clearPlatformCacheOnSave: false,
};

function setup(plan: string[], rows = 7) {
  const register = {
    registerById: jest.fn().mockResolvedValue(DEF),
    ensureRegistered: jest.fn(),
  } as unknown as RegisterEntityUseCase;
  const store = {
    planDdl: jest.fn().mockResolvedValue(plan),
    runDdl: jest.fn().mockResolvedValue(undefined),
    countRows: jest.fn().mockResolvedValue(rows),
  } as unknown as DynamicEntityStore;
  return { register, store, service: new ApplyEntityDdlService(register, store) };
}

describe('ApplyEntityDdlService (DDL 안전 게이트)', () => {
  it('가산적 변경만이면 즉시 실행한다(대상 테이블 스코프 문장만)', async () => {
    const { store, service } = setup([
      'CREATE TABLE "widgets" ("id" uuid NOT NULL)',
      'ALTER TABLE "others" ADD "x" text', // 다른 테이블 — 스코프 밖.
    ]);
    const result = await service.apply('e1', false);
    expect(result?.applied).toBe(true);
    expect(result?.plan).toEqual(['CREATE TABLE "widgets" ("id" uuid NOT NULL)']);
    expect(store.runDdl).toHaveBeenCalledWith(['CREATE TABLE "widgets" ("id" uuid NOT NULL)']);
  });

  it('계획이 비면 실행 없이 "변경 없음" 안내를 돌려준다', async () => {
    const { store, service } = setup([]);
    const result = await service.apply('e1', false);
    expect(result?.applied).toBe(false);
    expect(result?.guidance).toContain('적용할 변경이 없어요');
    expect(store.runDdl).not.toHaveBeenCalled();
  });

  it('파괴적 변경은 confirm 없이 차단하고 계획+행 수 추정을 돌려준다', async () => {
    const { store, service } = setup(['ALTER TABLE "widgets" DROP COLUMN "memo"']);
    const result = await service.apply('e1', false);
    expect(result?.applied).toBe(false);
    expect(result?.destructive).toBe(true);
    expect(result?.lossEstimate).toBe(7);
    expect(store.runDdl).not.toHaveBeenCalled();
  });

  it('파괴적 변경도 confirm=true 면 실행한다', async () => {
    const { store, service } = setup(['ALTER TABLE "widgets" DROP COLUMN "memo"']);
    const result = await service.apply('e1', true);
    expect(result?.applied).toBe(true);
    expect(store.runDdl).toHaveBeenCalledTimes(1);
  });

  it('rename 의심(drop+add 동시)은 confirm 으로도 실행하지 않고 절차를 안내한다', async () => {
    const { store, service } = setup([
      'ALTER TABLE "widgets" DROP COLUMN "old_name"',
      'ALTER TABLE "widgets" ADD "new_name" character varying(255)',
    ]);
    const result = await service.apply('e1', true);
    expect(result?.applied).toBe(false);
    expect(result?.guidance).toContain('이름 바꾸기');
    expect(store.runDdl).not.toHaveBeenCalled();
  });

  it('없는 엔티티 id 면 null(컨트롤러가 404 로 바꾼다)', async () => {
    const { register, service } = setup([]);
    (register.registerById as jest.Mock).mockResolvedValue(null);
    expect(await service.apply('missing', false)).toBeNull();
  });

  it('차단 응답에 평이 요약(summary)이 계획과 같은 순서로 실린다(확인 다이얼로그 소비)', async () => {
    const { service } = setup(['ALTER TABLE "widgets" DROP COLUMN "memo"']);
    const result = await service.apply('e1', false);
    expect(result?.summary).toEqual(["'memo' 컬럼 삭제 — 그 컬럼의 데이터도 함께 삭제돼요"]);
  });

  it('NOT NULL 컬럼 추가가 기존 행 때문에 실패(23502)하면 raw 500 대신 안내 4xx 로 바뀐다', async () => {
    const { store, service } = setup(['ALTER TABLE "widgets" ADD "strict" text NOT NULL']);
    (store.runDdl as jest.Mock).mockRejectedValue(
      Object.assign(new Error('column "strict" of relation "widgets" contains null values'), {
        code: '23502',
      }),
    );
    await expect(service.apply('e1', false)).rejects.toThrow(BadRequestException);
    await expect(service.apply('e1', false)).rejects.toThrow(/NULL 허용/);
  });
});
