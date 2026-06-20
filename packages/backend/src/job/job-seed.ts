import { INestApplicationContext, Logger } from '@nestjs/common';
import {
  ButtonSpec,
  ColumnSpec,
  GRID_BUTTONS,
  MenuSpec,
  NewEntityColumnDef,
  seedAdoptEntity,
  seedScreen,
} from '../platform/platform-seed';
import { JOB_ENTITY_NAME, JOB_RUN_ACTION_KEY } from './job-bootstrap';

const logger = new Logger('JobSeed');

// jobs 편입(adopt) 엔티티 정의 — 코드 소유 jobs 테이블(JobOrmEntity·synchronize 생성)을 제네릭 엔진에
// DDL 0 으로 등록해 /data/jobs 표준 그리드 경로를 그대로 타게 한다(terminology 편입과 동형). 표준 컬럼
// (id uuid·domain_id·감사)은 엔진이 실존 컬럼만 자동 매핑하고, insert 가 서버 권위로 채운다.
const JOB_ENTITY = {
  name: JOB_ENTITY_NAME,
  tableName: 'jobs',
  description: '잡 스케줄러',
  resourceUrl: `/data/${JOB_ENTITY_NAME}`,
  saveUrl: `/data/${JOB_ENTITY_NAME}/bulk`,
  idField: 'id',
  idType: 'uuid' as const,
  clearPlatformCacheOnSave: false,
};

// /data/jobs 읽기·쓰기·검색 화이트리스트(entity_columns) — 비즈니스 컬럼만 선언한다(표준은 엔진 합성).
// col_type 이 셀 직렬화/역직렬화를 정한다: 카운터=number, 활성=boolean, 나머지=string.
const JOB_ENTITY_COLUMNS: NewEntityColumnDef[] = [
  { name: 'service', description: '호출 서비스', colType: 'string', nullable: false, rank: 1 },
  { name: 'method', description: '호출 메서드', colType: 'string', nullable: false, rank: 2 },
  { name: 'method_param', description: '메서드 인자', colType: 'string', nullable: true, rank: 3 },
  { name: 'description', description: '설명', colType: 'string', nullable: true, rank: 4 },
  { name: 'ok_count', description: '성공 횟수', colType: 'number', nullable: false, rank: 5 },
  { name: 'ng_count', description: '실패 횟수', colType: 'number', nullable: false, rank: 6 },
  { name: 'is_active', description: '활성', colType: 'boolean', nullable: false, rank: 7 },
  { name: 'schedule_type', description: '주기 종류', colType: 'string', nullable: false, rank: 8 },
  { name: 'sched_value', description: '주기 값', colType: 'string', nullable: false, rank: 9 },
  { name: 'last_result', description: '최근 결과', colType: 'string', nullable: true, rank: 10 },
];

// 잡 스케줄러 화면(menus) — 표준 그리드 템플릿이 /data/jobs 를 읽고 쓴다(신규 커스텀 화면 0).
const JOB_MENU: MenuSpec = {
  name: JOB_ENTITY_NAME,
  label: '잡 스케줄러',
  path: '/jobs',
  menuType: 'SCREEN',
  icon: 'clock',
  template: 'grid',
  resourceUrl: JOB_ENTITY.resourceUrl,
  idField: 'id',
  pageSize: 20,
  rank: 7,
  visible: true,
  gridSaveUrl: JOB_ENTITY.saveUrl,
};

// 화면 컬럼(menu_columns) — 렌더/편집/검색 위젯. schedule_type=공통코드 코드콤보·is_active=불리언 토글·
// 카운터/최근결과=읽기 전용·검색 3칸(설명/Service/Method). run=행 ▶ 수동 실행 버튼(cell-action·가상 컬럼).
const JOB_COLUMNS: ColumnSpec[] = [
  { name: 'description', term: 'label.jobDescription', label: '설명', colType: 'string', gridEditor: 'text', gridRank: 1, gridAlign: 'left', searchRank: 1, searchEditor: 'text', searchOper: 'like' },
  { name: 'service', term: 'label.jobService', label: 'Service', colType: 'string', gridEditor: 'text', gridRank: 2, gridAlign: 'left', searchRank: 2, searchEditor: 'text', searchOper: 'like' },
  { name: 'method', term: 'label.jobMethod', label: 'Method', colType: 'string', gridEditor: 'text', gridRank: 3, gridAlign: 'left', searchRank: 3, searchEditor: 'text', searchOper: 'like' },
  { name: 'method_param', term: 'label.jobMethodParam', label: '파라미터', colType: 'string', gridEditor: 'text', gridRank: 4, gridAlign: 'left' },
  { name: 'schedule_type', term: 'label.jobScheduleType', label: '주기 종류', colType: 'string', gridEditor: 'code-combo', gridRank: 5, gridAlign: 'center', refType: 'CommonCode', refName: 'SCHEDULE_TYPE' },
  { name: 'sched_value', term: 'label.jobSchedValue', label: '주기 값', colType: 'string', gridEditor: 'text', gridRank: 6, gridAlign: 'left' },
  { name: 'is_active', term: 'label.jobIsActive', label: '활성', colType: 'boolean', gridEditor: 'boolean', gridRank: 7, gridAlign: 'center' },
  { name: 'ok_count', term: 'label.jobOkCount', label: '성공', colType: 'number', gridEditor: 'readonly', gridRank: 8, gridAlign: 'right' },
  { name: 'ng_count', term: 'label.jobNgCount', label: '실패', colType: 'number', gridEditor: 'readonly', gridRank: 9, gridAlign: 'right' },
  { name: 'last_result', term: 'label.jobLastResult', label: '최근 결과', colType: 'string', gridEditor: 'readonly', gridRank: 10, gridAlign: 'left' },
  // 행 ▶ 수동 실행 — button 필드타입이 행 식별자(id)로 cell-action(job.run)을 부른다. 데이터에 안 묶인
  // 가상 컬럼이라 저장에서 제외한다(virtualField·ignoreOnSave). gridFormat='액션키:라벨'.
  { name: 'run', term: 'label.jobRun', label: '실행', colType: 'string', gridEditor: 'button', gridFormat: `${JOB_RUN_ACTION_KEY}:실행`, gridRank: 11, gridAlign: 'center', virtualField: true, ignoreOnSave: true },
];

// 화면 버튼 — 표준 그리드(추가/삭제/저장). 저장이 /data/jobs/bulk 로 가면 쓰기 후속(EntityWriteNotifier)이
// 스케줄러를 재동기화한다(토글·주기 변경·추가/삭제가 즉시 반영). 수동 실행은 행 ▶ 버튼(컬럼)이 담당한다.
const JOB_BUTTONS: ButtonSpec[] = [GRID_BUTTONS.add, GRID_BUTTONS.delete, GRID_BUTTONS.save];

/**
 * 잡 스케줄러를 멱등하게 시드한다 — jobs 편입(entity_defs/entity_columns·DDL 0) + 화면(menus/컬럼/버튼).
 *
 * 무엇: 코드 소유 jobs 테이블을 제네릭 엔진에 adopt 해 /data/jobs 로 읽고 쓰게 하고, 표준 그리드 화면을
 *       메타 행만으로 만든다(신규 커스텀 화면 0). 도메인 중립 — 잡 행(어떤 service/method 를 도느냐)은
 *       시드하지 않는다(소비 서비스가 자기 @Schedulable 과 함께 넣는다).
 * 운영: 부팅 컨텍스트(시드 스크립트)에서 호출한다. 엔티티/컬럼은 name 기준 수렴 upsert, 화면은 seedScreen
 *       의 멱등 규칙을 따른다 — 반복 실행해도 중복이 안 쌓인다. JobModule 이 올라간 호스트에서만 의미가 있다.
 *       menuOverrides 로 부모 메뉴·순서 등을 호스트가 재정의한다(예: 설정 그룹 하위로 묶기).
 */
export async function seedJobs(
  app: INestApplicationContext,
  menuOverrides: Partial<MenuSpec> = {},
): Promise<void> {
  // jobs 편입(entity_defs/entity_columns·DDL 0) — 코드 소유 테이블을 /data 경로에 올린다.
  await seedAdoptEntity(app, { entity: JOB_ENTITY, columns: JOB_ENTITY_COLUMNS });

  // 화면(메뉴+컬럼+버튼) — 표준 그리드 메타로 시드(멱등).
  await seedScreen(app, { ...JOB_MENU, ...menuOverrides }, JOB_COLUMNS, JOB_BUTTONS);

  logger.log(`잡 스케줄러 시드 완료 (엔티티 adopt ${JOB_ENTITY.name}·컬럼 ${JOB_ENTITY_COLUMNS.length}·화면 ${JOB_MENU.path})`);
}
