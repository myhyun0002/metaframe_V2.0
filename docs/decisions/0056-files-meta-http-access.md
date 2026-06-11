# 0056 — files 메타 테이블 + HTTP /files 3종 + 접근제어·고아 GC [L1]

> 상태: 채택·구현 완료(2026-06-12) · 날짜: 2026-06-11 · 스펙: [2026-06-11-file-upload](../specs/2026-06-11-file-upload.md) §4~§5·§7~§8
> 관련: [0055 스토리지 포트](0055-file-storage-port-local-adapter.md) · [0052~0053 인증/RBAC](0052-auth-session-account.md)(domain_id·creator 베이스) · [0057 web 필드타입](0057-web-file-field-type-instant-upload.md)

## 1. 맥락

업로드된 파일의 원장(누가·무엇을·어디에·확정 여부)과 HTTP 표면이 필요하다. 즉시 업로드(0057) 특성상 "업로드됐지만 행 저장 안 된" 고아가 구조적으로 생긴다 — 수명주기(temp→committed→GC)를 서버가 소유해야 한다.

## 2. 결정

### ① files 테이블 — StandardOrmEntity 상속·중앙 단일 원장

`original_name`·`mime`·`size_bytes`·`storage_key`·`status(temp|committed)` + 베이스(id·domain_id·creator_id·updater_id — 인증이 채움). created_at+TTL 로 고아 판정(만료 컬럼 불요). 마이그레이션 없음(ADR 0034 — dev synchronize·시드 데이터 0).

### ② HTTP 3종 (공개 계약 §8.3 — 순수 추가)

- `POST /files` — multipart 필드 `file` → 크기·MIME 검증 → insert(temp)+`StoragePort.put` → `201 {fileId, url, name, mime, sizeBytes}` (`url`=`/files/{fileId}` 상대 경로 — web 은 기존 /api 프록시 소비)
- `GET /files/:id` — 스트림 다운로드. Content-Type=mime·Content-Disposition(이미지=inline·그 외=attachment·filename* RFC 5987)
- `DELETE /files/:id` — 스토리지+행 삭제(멱등)

검증 실패=§7.6 3요소: 413(한도 명시)·415(허용 목록 명시)·400(파일 누락).

### ③ multipart 수신 = FileInterceptor 표준 (실측 — 신규 런타임 의존성 0)

설치본 실측(2026-06-11): `@nestjs/platform-express@11.1.24` 의 `FileInterceptor(fieldName, MulterOptions)` — `limits.fileSize`(초과 413)·`fileFilter`(MIME 거부)·storage 미지정=메모리(`file.buffer`). **multer 2.1.1 은 platform-express 번들 직접 의존**이고 호스트(데모 service)가 platform-express 기보유 → 추가 설치 0. @metaframe/backend 는 `@nestjs/platform-express` 를 **peerDependency 로 선언**(호스트 소유 — web 의 react peer 원칙 동형). 업로드 파일 형상은 자체 interface(§3.13) — @types/multer 불요.

### ④ 접근제어 baseline = domain_id 격리 + creator 기록

GET/DELETE 는 `domain_id = TenantContext.domainId()` 행만 — 타 도메인은 **404(존재 비노출)**. creator/updater 는 StandardOrmEntity+CurrentPrincipal 베이스가 자동 기록(0053). AuthModule 도입 시 전역 가드(401/CSRF 403)가 자동 적용 — /data 와 동일한 opt-in 일관. 파일별 RBAC permission 키는 YAGNI 후속.

### ⑤ 커밋 = 행 저장과 같은 트랜잭션 (in-포트)

동적 엔티티 bulk save 가 file colType 컬럼 값에서 fileId 수집 → FileModule in-포트 `commitReferences(fileIds, manager)` 호출 → `UPDATE … SET status='committed' WHERE id IN(…) AND domain_id=현재` batch 1방(§3.8). 멱등(committed 재커밋=무해)·롤백 시 temp 유지(어중간 0·§3.11). files 테이블 접근은 file 모듈만(§3.7) — dynamic-entity 는 공개 in-포트·ID 참조(ARCHITECTURE §10). DynamicEntityModule → FileModule 단방향 import(순환 0).

### ⑥ 고아 GC = 멱등 유스케이스 export·트리거는 호스트 소유

`cleanupOrphanFiles()` — `temp AND created_at < now()-TTL`(기본 24h) 조회 → chunk 루프(스토리지 delete[없는 키 통과]→행 delete). 부분 실패 격리·로그 후 계속(§3.12)·재실행 안전. **committed 는 절대 자동 회수 안 함**(안전). 스케줄러는 내장하지 않는다 — 호스트가 cron/액션으로 호출.

## 3. 기각

| 안 | 기각 사유 |
|---|---|
| 파일 메타를 각 엔티티 테이블에 통합(컬럼 확장) | 엔티티마다 스키마 중복·수명주기(temp/GC)·접근제어가 흩어짐 — 중앙 files 원장 + 셀은 참조가 단일화(§3.5) |
| 파일 바이트 DB(bytea) 저장 | 0055 기각과 동일 — DB 부담·스트리밍 우회 |
| GC 주기 실행 내장(@nestjs/schedule) | 의존성이 전 L2 에 전파(§3.20)·TTL 24h 라 즉시성 불요 — 유스케이스 export + 호스트 트리거가 단순 |
| 행저장 실패 시점 즉시 회수(GC 대신) | 실패 경로마다 회수 분기가 흩어지고 브라우저 이탈 고아는 못 잡음 — TTL GC 한 곳이 전 고아를 커버 |
| 타 도메인 403 | 존재 여부 노출 — 404 로 비노출(보안) |
| 커밋을 트랜잭션 밖(후속 호출)으로 | 행 저장 성공+커밋 실패 시 참조된 파일이 temp 로 남아 GC 에 회수될 위험 — 같은 트랜잭션이 정합 유일 경로(§3.11) |

## 4. 死메타 0 (구현 게이트)

스펙 §11 체인 전체(빌더 file → DDL → 업로드 → 커밋 → 다운로드)를 it+데모로 실측 — 어느 칸도 런타임 소비 0 금지.

## 5. 계약 영향 · L2 통보 메모 (발송 보류)

- **순수 추가**: HTTP `/files` 3종 신규(기존 라우트 불변)·`ColType`+`'file'`·시드 `ENTITY_FIELD_TYPE`+file 1코드(헬퍼 시그니처 불변)·env 4키(MAX_UPLOAD_SIZE_BYTES·ALLOWED_MIME_TYPES·UPLOAD_STORAGE_DIR·UPLOAD_TEMP_TTL_SECONDS)·peerDependency `@nestjs/platform-express` 선언.
- L2 메모(도메인 중립): "파일 업로드 HTTP(/files)와 file 콜타입이 추가됐다 — 전부 순수 추가라 기존 소비 코드 변경 0. 허용 타입·크기·저장 경로는 env 로, 저장소는 어댑터로 재정의." — 0055~0057 묶음 구현 완료 시 발송.
