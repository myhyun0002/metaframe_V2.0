import { EntityDef } from '../../../domain/model/entity-def';

export const REGISTER_ENTITY_USE_CASE = Symbol('REGISTER_ENTITY_USE_CASE');

/**
 * 동적 엔티티 등록 입력 포트 — 메타를 읽어 런타임(전용 DataSource)에 EntitySchema 로 올리는 계약.
 *
 * 역할: 부팅 부트스트랩(전체 재등록)·DDL 게이트(적용 전 최신화)·제네릭 CRUD(지연 등록)가 같은
 *       검증(예약 이름 거부)+등록 경로를 공유한다.
 * 운영: 예약된 표준 컬럼 이름을 비즈니스 컬럼으로 정의한 메타는 여기서 거부된다(§7.6 안내).
 */
export interface RegisterEntityUseCase {
  /** id 의 엔티티 메타를 검증 후 등록(재등록)한다 — 없으면 null, 성공이면 정의를 돌려준다. */
  registerById(entityId: string): Promise<EntityDef | null>;
  /** name(경로 세그먼트)의 엔티티가 미등록이면 등록한다 — 없으면 null. */
  ensureRegistered(name: string): Promise<EntityDef | null>;
}
