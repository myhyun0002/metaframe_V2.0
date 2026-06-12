import 'dotenv/config';

/**
 * 데모 환경 변수 셋업 — 다른 어떤 모듈보다 먼저 import 돼 DataSource 가 만들어지기 전에 실행된다.
 *
 * 왜: 데모 메타 DataSource 는 demoDatabaseName()(=DB_NAME ?? 'metaframe_demo')을, L1 동적 엔티티 store 는
 * buildDataSourceOptions([])(=DB_NAME ?? 'metaframe')을 각각 쓴다. DB_NAME 이 비어 있으면 메타와 동적
 * 데이터가 다른 DB 로 갈린다. 여기서 DB_NAME 을 데모 컨텍스트에 못 박아 둘을 한 DB(metaframe_demo)로
 * 수렴시킨다(ADR 0075 — L1 store 비침투·중립 유지). 사용자가 명시한 DB_NAME 은 존중한다(미설정 시에만 기본).
 */
process.env.DB_NAME ??= 'metaframe_demo';
