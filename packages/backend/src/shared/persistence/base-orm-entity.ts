import { CreateDateColumn, UpdateDateColumn } from 'typeorm';

/**
 * 모든 ORM 엔티티가 상속하는 감사 타임스탬프 베이스.
 * id 는 포함하지 않는다 — 엔티티마다 PK 가 다르다(복합 자연키 vs 단일 id).
 * 값 채움은 TypeORM 기본 동작에 맡긴다: insert 시 둘 다, update 시 updated_at 만 갱신.
 * 운영: 앱은 이 두 값을 직접 세팅하지 않는다 — TypeORM 이 save 시점에 채운다. 어느 엔티티든
 * "이 행이 언제 처음 들어왔고 마지막으로 언제 손댔나"를 코드 변경 없이 추적하는 공통 감사 축이다.
 */
export abstract class BaseOrmEntity {
  // 행이 처음 insert 된 시각. 한 번 박히면 이후 update 로 바뀌지 않는다(생성 시점 고정 기록).
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  // 행이 마지막으로 update 된 시각. upsert 반복 시 이 값으로 "가장 최근 갱신"을 가린다.
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
