import { buildDataSourceOptions as buildSharedDataSourceOptions } from '../../../../shared/persistence/data-source-options';
import { DomainOrmEntity } from './domain.orm-entity';
import { MenuOrmEntity } from './menu.orm-entity';
import { MenuColumnOrmEntity } from './menu-column.orm-entity';
import { MenuButtonOrmEntity } from './menu-button.orm-entity';
import { MenuDetailOrmEntity } from './menu-detail.orm-entity';
import { MenuDetailColumnOrmEntity } from './menu-detail-column.orm-entity';
import { MenuDetailButtonOrmEntity } from './menu-detail-button.orm-entity';
import { TerminologyOrmEntity } from './terminology.orm-entity';
import { CommonCodeOrmEntity } from './common-code.orm-entity';
import { CommonCodeDetailOrmEntity } from './common-code-detail.orm-entity';

/** platform 모듈이 영속화하는 ORM 엔티티 목록 (forFeature·DataSource 공유). */
export const PLATFORM_ENTITIES = [
  DomainOrmEntity,
  MenuOrmEntity,
  MenuColumnOrmEntity,
  MenuButtonOrmEntity,
  MenuDetailOrmEntity,
  MenuDetailColumnOrmEntity,
  MenuDetailButtonOrmEntity,
  TerminologyOrmEntity,
  CommonCodeOrmEntity,
  CommonCodeDetailOrmEntity,
];

/** platform 엔티티로 Postgres DataSource 옵션을 만든다(공유 빌더 위임, 통합 테스트용). */
export function buildPlatformDataSourceOptions() {
  return buildSharedDataSourceOptions(PLATFORM_ENTITIES);
}
