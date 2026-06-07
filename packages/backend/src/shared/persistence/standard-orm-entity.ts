import { Column, PrimaryColumn } from 'typeorm';
import { BaseOrmEntity } from './base-orm-entity';
import { bigintNumberTransformer } from './bigint-number.transformer';

/**
 * 표준 데이터 테이블의 공통 컬럼을 한 곳에서 선언하는 추상 ORM 베이스 — BaseOrmEntity(타임스탬프) 확장.
 * id(uuid PK)·domain_id(테넌트 스코프)·creator_id/updater_id(감사)를 제공해, 상속 엔티티는
 * 비즈니스 컬럼만 선언한다. 컬럼명·타입은 동적 엔티티 엔진이 자동 합성하는 표준 컬럼과 동일하다 —
 * 정적 테이블과 동적 테이블이 같은 표준 형상을 갖는다.
 * 운영: 표준 형상(uuid id + 테넌트 스코프)이 맞는 테이블만 상속한다 — PK 형태가 다르거나
 * domain_id 가 없는 테이블은 BaseOrmEntity 직계로 남는다. 소비 서비스도 자기 테이블을
 * 이 베이스 상속으로 같은 표준에 올릴 수 있다(공개 표면).
 */
export abstract class StandardOrmEntity extends BaseOrmEntity {
  // 행 식별자(uuid PK). 앱이 생성해 넣는다(DB uuid 확장 비의존) — 제네릭 단건/bulk·ID 참조가 가리키는 값.
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;

  // 소속 테넌트(domains.id) ID 참조(FK 없음). 모든 조회·쓰기가 이 값으로 스코프된다.
  @Column({ name: 'domain_id', type: 'bigint', transformer: bigintNumberTransformer })
  domainId!: number;

  // 행 생성자(users.id) — 인증 도입 전까지 null 로 둔다(스키마만 준비).
  @Column({ name: 'creator_id', type: 'uuid', nullable: true })
  creatorId!: string | null;

  // 행 최종 수정자(users.id) — 인증 도입 전까지 null 로 둔다.
  @Column({ name: 'updater_id', type: 'uuid', nullable: true })
  updaterId!: string | null;
}
