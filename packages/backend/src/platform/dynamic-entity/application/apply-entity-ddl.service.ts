import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { pgErrorCode, pgUserMessage } from '../../../shared/persistence/pg-user-message';
import {
  classifyDdl,
  isTypeConversionFailure,
  scopePlanToTable,
  summarizeDdl,
} from '../domain/model/ddl-plan';
import {
  DYNAMIC_ENTITY_STORE,
  DynamicEntityStore,
} from '../domain/port/out/dynamic-entity-store';
import {
  ApplyDdlResult,
  ApplyEntityDdlUseCase,
} from './port/in/apply-entity-ddl.use-case';
import {
  REGISTER_ENTITY_USE_CASE,
  RegisterEntityUseCase,
} from './port/in/register-entity.use-case';

// DDL 실행 맥락의 23502 — INSERT 값 누락이 아니라 "기존 행이 있는 테이블에 NOT NULL 컬럼 추가" 실패다.
const DDL_PG_OVERRIDES: Record<string, string> = {
  '23502':
    "기존 데이터가 있는 테이블엔 'NULL 비허용' 컬럼을 바로 추가할 수 없어요. " +
    "그 컬럼의 'NULL 허용'을 켜고 적용한 뒤 값을 채우거나, 기존 행의 값을 먼저 정리하고 다시 시도해 주세요.",
};

/**
 * 동적 엔티티 DDL 적용 유스케이스 — 계획(log)→스코프→분류→게이트 순서로 스키마를 안전하게 바꾼다.
 *
 * 역할: 가산적 변경(CREATE/ADD)은 즉시 실행, 파괴적 변경(DROP/타입 변경)은 행 수 추정과 함께
 *       차단했다가 confirm 재호출로만 실행한다 — 타입 변경은 값 변환 보존형(USING)으로 실행되고
 *       변환 불가 값이 있으면 전체 롤백 후 복구 행동을 안내한다(§7.6). rename 의심(서로 다른 이름의
 *       drop+add 동시)은 confirm 으로도 실행하지 않고 데이터 보존 절차를 안내한다.
 *       DDL 은 절대 직접 실행하지 않는다 — 항상 이 게이트.
 * 운영: [엔티티 생성/적용] 버튼(S3)이 부른다. 적용 전 재등록으로 메타 최신화가 보장되므로,
 *       관리 화면에서 컬럼을 고친 직후 눌러도 그 변경이 계획에 반영된다.
 */
@Injectable()
export class ApplyEntityDdlService implements ApplyEntityDdlUseCase {
  private readonly logger = new Logger(ApplyEntityDdlService.name);

  constructor(
    @Inject(REGISTER_ENTITY_USE_CASE) private readonly register: RegisterEntityUseCase,
    @Inject(DYNAMIC_ENTITY_STORE) private readonly store: DynamicEntityStore,
  ) {}

  async apply(entityId: string, confirm: boolean): Promise<ApplyDdlResult | null> {
    // 적용 전 재등록 — 방금 고친 메타(컬럼 추가 등)가 계획에 반영되게 한다(예약 이름 검증 포함).
    const def = await this.register.registerById(entityId);
    if (!def) return null;

    // 전용 DataSource 전체 diff 에서 이 테이블 문장만 골라 분류한다(정적 테이블은 애초에 안 나온다).
    const scoped = scopePlanToTable(await this.store.planDdl(), def.tableName);
    const plan = classifyDdl(scoped);

    // 계획과 같은 순서의 평이한 변경 요약 — 확인 다이얼로그가 SQL 대신 이걸 먼저 보여준다.
    const summary = summarizeDdl(plan.statements);

    if (plan.statements.length === 0) {
      return {
        plan: [],
        summary: [],
        destructive: false,
        applied: false,
        lossEstimate: null,
        guidance: '적용할 변경이 없어요 — 테이블이 정의와 일치합니다.',
      };
    }

    // rename 의심(drop+add 동시) — 자동 실행은 곧 데이터 소실이라 confirm 으로도 막는다.
    if (plan.renameSuspected) {
      return {
        plan: plan.statements,
        summary,
        destructive: true,
        applied: false,
        lossEstimate: await this.store.countRows(def.tableName),
        guidance:
          '컬럼 이름 바꾸기로 보여요 — 자동 실행하면 옛 컬럼 데이터가 사라집니다. ' +
          '새 이름 컬럼을 추가해 적용 → 데이터를 옮긴 뒤 → 옛 컬럼을 삭제하는 순서로 진행해 주세요.',
      };
    }

    if (plan.destructive.length > 0 && !confirm) {
      const lossEstimate = await this.store.countRows(def.tableName);
      // 타입 변경은 소실형 재생성이 아니라 값 변환 보존(USING)으로 재작성돼 있다 — 그 차이를 알려준다.
      const conversionNote =
        plan.typeChanged.length > 0
          ? ` 타입 변경(${plan.typeChanged.join(', ')})은 기존 값을 새 타입으로 변환해 보존을 시도해요 — 변환 불가 값이 있으면 전체 되돌리고 데이터는 그대로 둡니다.`
          : '';
      return {
        plan: plan.statements,
        summary,
        destructive: true,
        applied: false,
        lossEstimate,
        guidance:
          `데이터 ${lossEstimate}건이 있는 테이블에 파괴적 변경(컬럼 삭제·타입 변경)이 포함돼 있어요. ` +
          `변경 내용을 확인한 뒤 적용해 주세요.` +
          conversionNote,
      };
    }

    try {
      await this.store.runDdl(plan.statements);
    } catch (error) {
      // 변환 불가 값 = PG 가 트랜잭션 전체를 되돌렸으므로 데이터는 무사하다 — 복구 행동을 안내한다.
      if (plan.typeChanged.length > 0 && isTypeConversionFailure((error as { code?: unknown }).code)) {
        this.logger.warn(
          `동적 엔티티 타입 변환 실패 (table=${def.tableName}, columns=${plan.typeChanged.join(',')})`,
        );
        return {
          plan: plan.statements,
          summary,
          destructive: true,
          applied: false,
          lossEstimate: null,
          guidance:
            '타입 변경을 실행했지만 기존 데이터 중 새 타입으로 변환할 수 없는 값이 있어 전체 되돌렸어요(데이터는 그대로). ' +
            '값을 새 타입에 맞게 정리한 뒤 다시 적용하거나, 새 컬럼 추가 → 데이터 이사 → 옛 컬럼 삭제 순서로 진행해 주세요.',
        };
      }
      // 그 밖의 PG 거부(NOT NULL 추가 실패 등)는 raw 500 대신 행동 가능한 4xx 안내로 바꾼다(§7.6).
      const userMessage = pgUserMessage(error, DDL_PG_OVERRIDES);
      if (userMessage) {
        this.logger.warn(
          `동적 엔티티 DDL 거부 (table=${def.tableName}, code=${pgErrorCode(error) ?? '?'})`,
        );
        throw new BadRequestException(userMessage);
      }
      throw error;
    }
    this.logger.log(
      `동적 엔티티 DDL 적용 (table=${def.tableName}, 문장 ${plan.statements.length}, 파괴적 ${plan.destructive.length})`,
    );
    return {
      plan: plan.statements,
      summary,
      destructive: plan.destructive.length > 0,
      applied: true,
      lossEstimate: null,
      guidance: null,
    };
  }
}
