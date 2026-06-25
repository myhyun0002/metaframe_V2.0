import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AuthModule,
  CredentialModule,
  DynamicEntityModule,
  JobModule,
  PlatformModule,
  QueryExposureModule,
  VisionModule,
} from '@metaframe/backend';
import { DemoActionRegistrar } from './demo-actions';
import { DemoHeartbeatJob } from './demo-jobs';
import { DEMO_QUERY_ENTITIES, DemoQueryRegistrar } from './demo-query';
import { buildDemoDataSourceOptions } from './demo-db';

/**
 * 데모 백엔드의 컴포지션 루트 — metaframe 공개 모듈을 켜는 최소 호스트(인증 포함).
 *
 * 역할: 설정(.env)·DB 연결과 프레임워크 모듈(platform·dynamic-entity·credential·auth)을 한곳에서 묶는다.
 * 자체 도메인 모듈이 0 이라는 점이 이 앱의 정체성이다 — 여기서 도는 모든 기능은 프레임워크 공개
 * 표면만으로 동작한다는 증명이 된다(소비 앱 배선의 살아있는 레퍼런스).
 * 운영: 부팅 1회 조립. 프레임워크 ORM 엔티티는 각 모듈의 forFeature 가 등록하고 autoLoadEntities 로
 * 연결에 합류한다. Redis 미가동이면 캐시 어댑터가 부팅을 명확히 실패시킨다. AuthModule 을 켜서(opt-in)
 * 전 라우트에 인증/권한 가드가 걸린다 — 로그인 전 접근은 401 이고, web 은 그 401 을 로그인으로 게이트한다.
 * SESSION_SECRET(.env)이 없으면 부팅이 명확히 실패한다(seedAuthAdmin 으로 초기 관리자를 만들어 로그인).
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // ConfigModule 이 .env 를 process.env 로 올린 뒤 옵션을 만들도록 비동기로 구성한다.
    TypeOrmModule.forRootAsync({
      useFactory: () => ({ ...buildDemoDataSourceOptions(), autoLoadEntities: true }),
    }),
    PlatformModule,
    DynamicEntityModule,
    CredentialModule,
    AuthModule,
    // 잡 스케줄러(opt-in) — DB 주도 동적 스케줄러. 데모 @Schedulable 샘플(DemoHeartbeatJob)이 화이트리스트에 든다.
    JobModule,
    // 쿼리 화면 노출(opt-in) — 등록된 (조인) 쿼리를 GET /query/:name 표준 그리드로. 데모 표본(sample_orders)이 등록된다.
    QueryExposureModule,
    // 비전 분석(opt-in) — POST /vision/analyze. anthropic 키가 있으면 실연동, 없으면 mock+키 안내(사진→AI 데모 화면).
    VisionModule,
    // 노출 쿼리 표본 엔티티(sample_order·sample_customer) — forFeature 로 메인 DataSource 합류(synchronize 가 테이블 생성).
    TypeOrmModule.forFeature(DEMO_QUERY_ENTITIES),
  ],
  // 서버 액션 핸들러 등록(에코) + @Schedulable 샘플 + 노출 쿼리 등록기(sample_order↔sample_customer join).
  providers: [DemoActionRegistrar, DemoHeartbeatJob, DemoQueryRegistrar],
})
export class AppModule {}
