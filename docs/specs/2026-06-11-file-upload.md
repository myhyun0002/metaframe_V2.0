# 범용 파일 업로드 — 스토리지 포트·files 메타·HTTP·file 필드타입·즉시 업로드 (2026-06-11)

> 상태: s1+s2 구현 완료(2026-06-12·데모 시각 검증 대기) · 관련 ADR: [0055 스토리지 포트·로컬 어댑터](../decisions/0055-file-storage-port-local-adapter.md) · [0056 files 메타·HTTP·접근제어](../decisions/0056-files-meta-http-access.md) · [0057 web file 필드타입·즉시 업로드](../decisions/0057-web-file-field-type-instant-upload.md)
> 선행: 인증/권한 백엔드(0052~0054 — domain_id·creator 기록·Guard 가 이 설계의 접근제어 베이스)

## 1. 목적

어떤 사이트든 쓰는 **범용 파일 업로드 능력**을 L1 에 추가한다 — 그리드 셀에서 파일을 골라 즉시 업로드하고, 행 저장으로 참조를 확정하고, 도메인 격리된 다운로드로 소비한다. 특정 서비스 개념(증빙·콘텐츠 등) 0 — 저장 위치·허용 타입·크기는 전부 설정/어댑터로 소비측이 재정의한다(§8.4).

## 2. 범위

**포함(능력 5종)**
1. **스토리지 포트** — `StoragePort`(put/get/delete) + 로컬 디스크 baseline 어댑터. S3 등은 L2 가 어댑터 교체(L1 수정 0).
2. **files 메타 테이블** — 업로드 1건의 원장(원본명·MIME·크기·storage_key·status). StandardOrmEntity 상속(domain_id·creator/updater 베이스가 채움).
3. **HTTP 3종** — `POST /files`(multipart 업로드) · `GET /files/:id`(다운로드) · `DELETE /files/:id`(삭제). 공개 계약 §8.3 순수 추가.
4. **file 필드타입(web)** — 레지스트리 신규 등록. 편집=업로드 위젯(즉시 업로드), 표시=이미지면 썸네일/아니면 파일명 다운로드 링크. 기존 image 필드타입 불변.
5. **빌더 체인** — 백엔드 `ColType` + `'file'`·시드 `ENTITY_FIELD_TYPE` + file → 엔티티 빌더 드롭다운에서 선택 → DDL → 그리드 편집까지 死메타 0 전 경로.

**제외(YAGNI — 필요 시 후속)**
- 썸네일 리사이즈/변환(표시=원본 직접) · 멀티파일 셀(1셀=1파일) · 청크/재개 업로드 · 이미지 편집
- 파일별 RBAC permission(접근제어 baseline=domain 격리+creator 기록 — 권한 키는 후속)
- GC 스케줄러 내장(@nestjs/schedule 의존 추가 금지 — 트리거는 호스트 소유, §8 결정)
- committed 파일 자동 회수(행 삭제 추적) — 명시 DELETE 만(§8 리스크)

## 3. 스토리지 포트와 어댑터 (ADR 0055)

### 3.1 포트 (credential `CREDENTIAL_STORE` 동형 — Symbol 토큰·도메인은 저장 위치 모름)

```ts
export const STORAGE_PORT = Symbol('STORAGE_PORT');

export interface StoragePort {
  /** 키 위치에 바이트를 저장한다 — 같은 키 재호출은 덮어쓴다(멱등). */
  put(key: string, data: Buffer, meta: { mime: string; sizeBytes: number }): Promise<void>;
  /** 키의 내용을 스트림으로 돌려준다 — 없는 키는 도메인 에러로 던진다. */
  get(key: string): Promise<Readable>;
  /** 키를 삭제한다 — 이미 없는 키는 조용히 통과한다(멱등 — GC 재실행 안전). */
  delete(key: string): Promise<void>;
}
```

- 위치: `packages/backend/src/file/domain/port/out/storage-port.ts` (헥사고날 out-포트 — credential 모듈 구조 그대로).
- `Readable`/`Buffer`는 node 런타임 타입 — 프레임워크 의존 0(도메인 순수성 유지).

### 3.2 storage_key — 코드가 생성, 사용자 입력 경로 0

```
{domainId}/{fileId}
```

- `fileId` = files.id(uuid·앱 생성) — 키 전체가 숫자/uuid 라 경로 주입·인코딩 문제 원천 차단(원본 파일명은 DB 메타로만 — 키에 불포함).
- domain 디렉터리 분리로 테넌트별 물리 격리·운영 점검 용이.
- 로컬 어댑터는 `UPLOAD_STORAGE_DIR` 아래에서만 해석하고, 키 형식(`^\d+/[0-9a-f-]+$`)을 검증한다(방어 — 키는 어차피 코드 생성).

### 3.3 로컬 디스크 어댑터 + L2 재정의

- `LocalDiskStorage`(adapter/out/storage) — `node:fs/promises` 기반. put=디렉터리 보장 후 쓰기, get=`createReadStream`, delete=`rm(force)`(없어도 통과).
- **L2 재정의 = 1-슬롯 교체 레지스트리**(AuthStrategy/RowScopeContributor 레지스트리 관용구 동형): `STORAGE_PORT` 의 기본 구현은 등록된 어댑터(없으면 LocalDiskStorage)로 **호출 시점 위임**하는 단일 위임체. L2 는 FileModule 이 export 하는 교체 지점에 부팅 시 자기 어댑터(S3 등)를 등록한다 — L1 수정 0·부팅 순서 무관.

## 4. files 메타 테이블 (ADR 0056)

`StandardOrmEntity` 상속(id uuid·domain_id·creator_id·updater_id 베이스 — 인증이 채움) + 아래 컬럼. ORM 엔티티는 컬럼별 운영 주석 필수(§3.1).

| 컬럼 | 타입 | 의미(운영) |
|------|------|-----------|
| original_name | varchar | 사용자가 올린 원본 파일명 — 다운로드 Content-Disposition·셀 표시용. 경로/키에는 절대 안 쓴다 |
| mime | varchar | 업로드 시 검증·확정된 MIME — 다운로드 Content-Type·web 썸네일/링크 분기 기준 |
| size_bytes | bigint | 파일 크기(바이트) — 업로드 검증 후 확정값 |
| storage_key | varchar | 스토리지 포트 키(`{domainId}/{fileId}`) — 실제 바이트의 위치. 비면 깨진 행 |
| status | varchar | `temp`(업로드됨·행 저장 전) → `committed`(행 저장으로 참조 확정). temp 가 TTL 지나면 고아 GC 대상 |

- created_at(베이스) + TTL 로 고아 판정 — 별도 만료 컬럼 불필요.
- 멱등 시드 영향 0(이 테이블은 시드가 만들 데이터가 없음 — dev synchronize 가 스키마 생성).

## 5. HTTP 표면 (공개 계약 §8.3 — 순수 추가)

| 라우트 | 동작 | 응답 |
|--------|------|------|
| `POST /files` | multipart 필드 `file` 1개 수신 → 크기·MIME 검증 → files insert(status=temp) + `StoragePort.put` → 반환 | `201 { fileId, url, name, mime, sizeBytes }` |
| `GET /files/:id` | 같은 domain_id 행만(아니면 404) → `StoragePort.get` 스트림 응답. Content-Type=mime·Content-Disposition(inline=이미지/attachment=그 외·filename* RFC 5987 한글 안전) | 파일 스트림 |
| `DELETE /files/:id` | 같은 domain_id 행만 → 스토리지 삭제 + 행 삭제(멱등 — 이미 없으면 통과) | `200 { ok: true }` |

- `url` = `/files/{fileId}`(상대 경로) — web 은 기존 `/api/*` same-origin 프록시로 그대로 소비(0054 배선 재사용).
- 검증 실패 응답(§7.6 3요소·messages 단일 출처): 크기 초과=413(한도 명시)·비허용 MIME=415(허용 목록 명시)·파일 누락=400.
- 인증/CSRF: AuthModule 도입 시 전역 가드 체인(AuthGuard 401→CsrfGuard 403)이 자동 적용 — POST/DELETE 는 기존 `X-CSRF-Token` 단일 지점(0054 ④)을 그대로 탄다. 미도입 호스트는 기존 /data 와 동일하게 무인증 동작(opt-in 일관).
- 접근제어 baseline = **domain_id 격리(타 도메인=404·존재 비노출) + creator 기록(베이스 자동)**. permission 키는 YAGNI 후속.

### 5.1 multipart 수신 (실측 고정 — §10 ①)

- `FileInterceptor('file', { limits: { fileSize }, fileFilter })` — `@nestjs/platform-express` 표준. storage 미지정=메모리 스토리지(`file.buffer`) → 그대로 `StoragePort.put`. MAX_UPLOAD_SIZE 한도가 메모리 사용도 함께 캡 — 스트리밍 업로드는 YAGNI.
- **신규 런타임 의존성 0**: multer 는 platform-express 가 번들(직접 의존)·호스트(데모 service)가 platform-express 를 이미 보유. @metaframe/backend 는 `@nestjs/platform-express` 를 **peerDependency 로 선언**(호스트가 소유 — web 의 react peer 와 같은 원칙·devDep 은 이미 있음).
- 업로드 파일 형상은 **자체 interface 로 명시**(fieldname·originalname·mimetype·size·buffer — §3.13 외부 경계 타입). @types/multer 도입 불요.

## 6. web file 필드타입 + 즉시 업로드 UX (ADR 0057)

### 6.1 셀 값 = JSON envelope 문자열 (array 필드타입 선례 동형)

```json
{"fileId":"<uuid>","name":"원본명.pdf","mime":"application/pdf"}
```

- `CellValue = string` 계약 유지 → **dirty(sameCellValue 문자열 비교)·undo·TSV copy/paste·bulk save 가 전부 기존 경로 그대로**(실측 §10 ②). 표시가 자급(fileId 만 저장하면 이름·MIME 표시에 행마다 조회 필요 — 기각).
- ColType `'file'` → PG `text`(array 동형). files 행이 권위 원장이고 envelope 는 표시 캐시 — 다운로드는 항상 `GET /files/:id`(접근제어 통과)로만.

### 6.2 file 필드타입 정의 (registerFieldType — 화면 코드 수정 0)

| 표면 | 동작 |
|------|------|
| display | envelope 파싱 → mime 이 `image/*` 면 `/files/:id` 썸네일(기존 image 렌더와 동일 마크업 헬퍼 공유) / 아니면 파일명 다운로드 링크. 깨진 값=원문 폴백(array 선례) |
| displayText | 원본 파일명(name) — truncate title·검증 표시 |
| edit.render | 업로드 위젯(§6.3). `picker: true`(재클릭·Enter 시 파일 다이얼로그 자동 오픈 — 첫 클릭은 선택만·§7.5 2단계 불변) · `emptyValue: ''` |
| paste | envelope JSON 검증(fileId 있으면 수용·아니면 null 스킵) — 같은 파일을 여러 행이 참조 가능 |
| copy | 기본(String) — envelope 원시 문자열 |
| validate | 빈 값 OK·비면 envelope 형상 검증 |

- 기존 image 필드타입 **불변**(URL 문자열 표시 전용 유지 — 비파괴).
- 빌더 드롭다운 노출은 공통코드 `ENTITY_FIELD_TYPE` + `file`(시드 — array 선례 동형·계약 §8.3).

### 6.3 즉시 업로드 흐름 (합의 ⓒ)

```
셀 재클릭(편집 진입) → 파일 다이얼로그 → 선택 즉시 POST /files(multipart)
  → 업로드 중: 스피너+비활성("업로드 중…" — 100ms 피드백)
  → 성공: {fileId,url,…} → onChange(envelope JSON) → onCommit(null) → 셀 dirty
  → 실패: 3요소(무슨 일·왜[413 한도/415 타입/연결]·재시도 버튼) — messages.ts 단일 출처
행 저장(bulk) 성공 → 참조 파일 status=committed (서버가 같은 트랜잭션에서)
행 저장 안 함/이탈 → temp 잔존 = 고아 → GC 회수
```

- 셀 비움(Delete)·다른 파일 재선택 시 이전 temp 는 즉시 삭제하지 않는다 — 고아 처리를 GC 한 곳에 일원화(§3.5)·undo 로 셀 값이 돌아와도 안전.

## 7. 행 저장 커밋 (status temp→committed)

- 동적 엔티티 bulk save 유스케이스가 **file colType 컬럼 값에서 fileId 를 수집**(envelope 파싱·실패 값 스킵) → FileModule 의 in-포트 `commitReferences(fileIds, manager)` 를 **행 저장과 같은 트랜잭션**에서 호출 → `UPDATE files SET status='committed' WHERE id IN (…) AND domain_id=현재` batch 1방(§3.8).
- 멱등: 이미 committed 인 행도 같은 결과(재실행 안전). 트랜잭션 실패=전체 롤백 → 파일은 temp 유지 → GC 가 회수(어중간한 상태 0 — §3.11).
- 모듈 경계: files 테이블은 file 모듈 소유 — dynamic-entity 는 공개 in-포트로만 호출(ID 참조·ARCHITECTURE §10). manager 전달은 같은 DB 트랜잭션 합류용(모놀리스 단일 DataSource).

## 8. 고아 GC (자결정 — 합의 범위 내)

- **대상**: `status='temp' AND created_at < now()-TTL`(기본 24h·`UPLOAD_TEMP_TTL_SECONDS`). committed 는 절대 자동 회수 안 함(안전 — 행 삭제로 생기는 committed 고아는 명시 DELETE/후속 과제).
- **방식**: 멱등 유스케이스 `cleanupOrphanFiles()` — 대상 조회 → chunk 루프(스토리지 delete[없는 키 통과] → 행 delete). 한 건 실패는 격리·로그 후 계속(§3.12)·재실행 안전(§3.11).
- **트리거 = 호스트 소유**: 스케줄러 의존성(@nestjs/schedule)을 L1 에 넣지 않는다 — GC 유스케이스를 export 하고(호스트가 cron/액션으로 호출), TTL 이 24h 라 즉시성 불요. 주기 실행 내장은 기각(ADR 0056).

## 9. 설정 (env — auth-config 동형 `FILE_CONFIG` 토큰 + `buildFileConfigFromEnv`)

| 키 | 기본값 | 의미 |
|----|--------|------|
| MAX_UPLOAD_SIZE_BYTES | 10485760 (10MB) | multer limits.fileSize — 초과=413 |
| ALLOWED_MIME_TYPES | `image/*,application/pdf` | 콤마 구분 허용 목록(`type/*` 접두 와일드카드) — 불일치=415 |
| UPLOAD_STORAGE_DIR | `var/uploads` | 로컬 디스크 어댑터 루트(어댑터 교체 시 무시됨) |
| UPLOAD_TEMP_TTL_SECONDS | 86400 (24h) | temp 고아 판정 TTL |

- `.env.example` 등록은 구현 슬라이스에서(§3.17). L2 는 env 또는 어댑터 교체로 재정의(§8.4).

## 10. 실측 고정 (스파이크 결과 — 추측 0)

| # | 검증 | 결과 |
|---|------|------|
| ① | NestJS multipart 표준·의존성 | 설치본 실측: `@nestjs/platform-express@11.1.24` 의 `FileInterceptor(fieldName, MulterOptions)` 가 표준 — `limits.fileSize`(초과 시 413)·`fileFilter`(MIME 거부)·storage 미지정=메모리(`file.buffer`) 전부 타입 정의로 확인. multer 2.1.1 은 platform-express **번들 직접 의존** → 신규 런타임 의존성 0(peer 선언만). 데모 호스트는 platform-express 기보유 |
| ② | 즉시 업로드 ↔ draft-grid 2단계·dirty·bulk 정합 | draft-grid 실측: `CellValue=string|boolean`·dirty=`sameCellValue` 문자열 비교·copy 기본 `String(value)`·paste 는 필드타입 `paste()` 위임·bulk 는 행 전체 values 전송. **array 필드타입이 이미 JSON 문자열 셀 값 선례** — envelope 문자열은 전 경로(선택/편집/undo/복붙/저장)에 추가 분기 0. picker:true 관용구(`autoFocusOpen`)로 재클릭=다이얼로그 자동 오픈도 기존 배선(date/select 동형) |
| ③ | 로컬 어댑터·GC 멱등(§3.11) | put=덮어쓰기·delete=force(없어도 통과)·GC=temp+TTL 조회→삭제 루프 — 같은 입력 재실행=같은 결과. 커밋은 같은 트랜잭션 batch UPDATE(부분 상태 0). domain 경로 분리는 키 생성 규칙(`{domainId}/{fileId}`)이 보장 — 사용자 입력 키 경로 0 |
| ④ | file 표시의 image 렌더 재사용·참조 형식 | image 필드타입은 **URL 문자열** 기대(`<img src={text}>` 8×8 썸네일) — file 셀 값은 envelope 라 def 직접 재사용 불가 → **마크업 헬퍼 공유**(같은 썸네일 컴포넌트·src=`/files/:id`)로 재사용·image def 불변. displayText 는 name 으로 분리 |

## 11. 死메타 0 체인 (구현 게이트 — 설정 칸≠깡통 증명)

```
빌더 colType 드롭다운 'file'(시드 ENTITY_FIELD_TYPE+file)
→ entity_columns.col_type='file' → DDL text 컬럼 생성
→ 그리드 편집: fieldType('file') 업로드 위젯 → POST /files 실동작
→ 행 저장 → status committed (it 실측)
→ 표시: 썸네일/다운로드 링크 → GET /files/:id 실스트림
```

전 단계가 it/데모로 실측돼야 완료 — 한 칸이라도 런타임 소비 0 이면 결함.

## 12. 계약 영향 (§8.3 — 전부 순수 추가·비파괴)

| 표면 | 변경 |
|------|------|
| HTTP | `/files` 3종 신규 — 기존 라우트 불변 |
| ColType(메타 타입) | + `'file'` — 기존 멤버 불변 |
| 시드 | `ENTITY_FIELD_TYPE` + file 1코드 — 시드 헬퍼 시그니처 불변 |
| web 필드타입 레지스트리 | + `'file'` 등록 — image 포함 기존 타입 불변 |
| backend exports | FileModule·STORAGE_PORT·GC 유스케이스 추가 — 기존 export 불변 |
| package.json | `@nestjs/platform-express` peerDependency 선언(런타임 의존 추가 0) |

L2 통보: 설계 확정 후 구현 완료 시점에 0055~0057 묶음 발송(이번 아님 — 각 ADR §L2 메모 참조).

## 13. 기능 × 테스트 매트릭스

| 기능 | 테스트(단위 `npm test` / 통합 `npm run test:it` / 데모 §5.2) |
|------|------|
| StoragePort 로컬 어댑터 put/get/delete·멱등 delete | it — 실 디스크 임시 디렉터리 |
| storage_key 생성·키 형식 가드 | 단위 — 순수 함수 |
| POST /files 성공(temp insert+put)·413·415·400 | it — supertest multipart |
| GET /files/:id 스트림·Content-Type/Disposition·타 도메인 404 | it |
| DELETE /files/:id 멱등·타 도메인 404 | it |
| bulk save→commitReferences 같은 트랜잭션·멱등·롤백 시 temp 유지 | it |
| cleanupOrphanFiles TTL 판정·멱등 재실행·부분 실패 격리·committed 불가침 | it |
| FILE_CONFIG env 파싱(기본값·와일드카드 MIME) | 단위 |
| file 필드타입 display/displayText/paste/validate(envelope·깨진 값 폴백) | 단위(.mjs — 기존 필드타입 테스트 동형) |
| 업로드 위젯 3상태·즉시 업로드·2단계 진입·dirty | 데모 시각 검증(§5.2 — 화면 본질) |
| 빌더 file 콜타입 → DDL → 편집 → 저장 → 표시 전 체인(死메타 0) | it + 데모 |
| 기존 파리티(test 200·test:it 156·image/array 불변) | 전체 재실행 불변 |

## 14. 구현 슬라이스 (게이트 단위 — 잘게 쪼개지 않는다)

| 슬라이스 | 내용 | 게이트 |
|---------|------|--------|
| s1 백엔드 전체 | FileModule(StoragePort·LocalDiskStorage·교체 레지스트리)·files 엔티티·HTTP 3종(multipart 검증)·commitReferences in-포트+bulk save 합류·cleanupOrphanFiles·ColType+file·시드+file·FILE_CONFIG+.env.example·peer 선언 | build·test·test:it(매트릭스 백엔드 전부)·depcruise·파리티 불변 |
| s2 web | file 필드타입 등록·업로드 위젯(3상태)·썸네일 헬퍼 공유·데모 시드에 file 컬럼 샘플 | web 단위(.mjs)·데모 시각 검증(§5.2)·死메타 0 체인 확인 |

## 15. 리스크

- **committed 고아**(행 삭제·셀 교체 후 옛 참조) — 자동 회수 없음(안전 우선). 운영 누적 시 후속 설계(참조 스캔 GC).
- **메모리 업로드** — 한도(10MB 기본)×동시 업로드 수만큼 힙 사용. 대용량 요구가 생기면 스트리밍/디스크 스토리지 전환(어댑터 내 변경 — 포트 불변).
- **로컬 디스크 = 단일 노드 전제** — 다중 인스턴스 배포는 공유 볼륨 또는 L2 오브젝트 스토리지 어댑터 필요(어댑터 교체로 해소·문서화).
- **화면 검증 한계** — 업로드 위젯은 데모 수동 확인 필수(§5.2) — 구현 보고에 "데모 확인함/안 함" 명시.
