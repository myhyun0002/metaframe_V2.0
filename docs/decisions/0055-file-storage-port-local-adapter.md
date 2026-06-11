# 0055 — 파일 스토리지 포트(StoragePort) + 로컬 디스크 baseline 어댑터 [L1]

> 상태: 채택·구현 완료(2026-06-12) · 날짜: 2026-06-11 · 스펙: [2026-06-11-file-upload](../specs/2026-06-11-file-upload.md) §3
> 관련: [0007 크레덴셜 스토어](0007-credential-store.md)(포트 본보기) · [0056 files 메타·HTTP](0056-files-meta-http-access.md) · [0057 web file 필드타입](0057-web-file-field-type-instant-upload.md)

## 1. 맥락

파일 업로드의 바이트 저장 위치는 사이트마다 다르다(로컬·S3·오브젝트 스토리지). L1 은 저장 위치를 몰라야 하고(헥사고날), 소비 서비스(L2)는 L1 수정 0 으로 자기 스토리지를 붙여야 한다(§8.2·§8.4).

## 2. 결정

### ① StoragePort — credential 동형 out-포트(Symbol 토큰)

`packages/backend/src/file/domain/port/out/storage-port.ts` 에 `STORAGE_PORT = Symbol(…)` + 인터페이스:

- `put(key, data: Buffer, meta: {mime, sizeBytes})` — 같은 키 재호출=덮어쓰기(멱등)
- `get(key) → Promise<Readable>` — 없는 키=도메인 에러
- `delete(key)` — 없는 키=조용히 통과(멱등 — GC 재실행 안전·§3.11)

### ② 키는 코드가 생성 — `{domainId}/{fileId}`

사용자 입력이 키/경로에 들어가는 경로 0(원본 파일명은 DB 메타로만). domain 디렉터리 분리=테넌트 물리 격리. 어댑터는 키 형식(`^\d+/[0-9a-f-]+$`)을 추가 검증(방어).

### ③ 로컬 디스크 baseline 어댑터

`LocalDiskStorage`(adapter/out/storage) — `node:fs/promises`·`UPLOAD_STORAGE_DIR` 루트(기본 `var/uploads`). put=디렉터리 보장 후 쓰기·get=`createReadStream`·delete=`rm(force)`.

### ④ L2 재정의 = 1-슬롯 교체 레지스트리 (AuthStrategy 레지스트리 관용구 동형)

`STORAGE_PORT` 의 제공체는 "등록된 어댑터(없으면 LocalDiskStorage)"로 **호출 시점 위임**하는 단일 위임체. FileModule 이 교체 지점을 export 하고 L2 가 부팅 시 자기 어댑터(S3 등)를 등록 — L1 수정 0·부팅 순서 무관·유스케이스는 STORAGE_PORT 만 주입(교체를 모름).

## 3. 기각

| 안 | 기각 사유 |
|---|---|
| S3/오브젝트 스토리지 baseline | AWS SDK 의존이 모든 L2 에 전파(§3.20 가장 보수적)·자격증명/버킷 전제가 로컬 개발·데모 하니스와 충돌. 로컬 디스크는 의존 0·즉시 동작 — S3 는 L2 어댑터 교체로 |
| DB bytea(파일을 Postgres 에) | DB 부담(§3.8 정신 위배)·백업 비대·스트리밍 응답 우회 필요. 메타(DB)와 바이트(스토리지) 분리가 표준 |
| 키에 원본 파일명 포함 | 경로 주입·인코딩(한글/특수문자)·충돌 처리 전부 떠안음 — uuid 키 + DB 메타가 단순·안전 |
| Nest DynamicModule(forRoot 옵션)로 어댑터 주입 | DynamicEntityModule 이 FileModule 을 정적 import(커밋 in-포트 소비)하는 구조와 충돌(이중 등록·라우트 중복 위험) — 기존 레지스트리 관용구가 검증된 경로 |

## 4. 계약 영향 · L2 통보 메모 (발송 보류)

- 공개 표면 **순수 추가**: `STORAGE_PORT`·`StoragePort`·FileModule·어댑터 교체 지점이 backend 루트 export 에 추가. 기존 export 불변.
- L2 메모(도메인 중립): "파일 저장 위치는 StoragePort 어댑터 교체로 재정의할 수 있다 — 기본은 로컬 디스크(UPLOAD_STORAGE_DIR). 교체 등록 예시는 구현 후 README 참조." — 0055~0057 묶음으로 구현 완료 시 발송.
