# 0057 — web file 필드타입 + 그리드 즉시 업로드 [L1]

> 상태: 채택·구현 완료(2026-06-12) · 날짜: 2026-06-11 · 스펙: [2026-06-11-file-upload](../specs/2026-06-11-file-upload.md) §6·§10
> 관련: [0055 스토리지 포트](0055-file-storage-port-local-adapter.md) · [0056 files 메타·HTTP](0056-files-meta-http-access.md) · [0049 web 표시(array 선례)](0049-web-display-reference-and-array.md)

## 1. 맥락

그리드 셀에서 파일을 올리는 UX 가 필요하다 — 2단계 편집(§7.5 협상 불가)·dirty/undo/복붙·bulk 저장 등 기존 편집 경로와 충돌 없이, 레지스트리 등록 1회로(화면 코드 수정 0·§3.10).

## 2. 결정

### ① 셀 값 = JSON envelope 문자열 — `{"fileId","name","mime"}` (array 선례 동형)

`CellValue = string` 계약 유지가 핵심 — **실측(2026-06-11)**: draft-grid 의 dirty 는 `sameCellValue` 문자열 비교·copy 기본 `String(value)`·paste 는 필드타입 위임·bulk 는 행 values 전송이라, JSON 문자열 셀 값은 **선택/편집/undo/복붙/저장 전 경로에 추가 분기 0**(array 필드타입이 동일 형식의 검증된 선례). 표시 자급(이름·MIME 가 셀 안에) — 행마다 files 조회 0. files 행이 권위·envelope 는 표시 캐시·다운로드는 항상 `GET /files/:id`(접근제어 통과).

### ② file 필드타입 신규 등록 (registerFieldType — image 불변·비파괴)

- display: mime `image/*` → `/files/:id` 썸네일 / 그 외 → 파일명 다운로드 링크. 깨진 값=원문 폴백.
- displayText: 원본 파일명. paste: envelope 검증(불일치 null 스킵). validate: envelope 형상. `emptyValue: ''`.
- **image 필드타입 재사용은 def 가 아니라 마크업 헬퍼 공유** — 실측: image def 는 URL 문자열 기대(`<img src={text}>`)라 envelope 셀 값과 형식이 달라 def 직접 호출 불가. 같은 썸네일 컴포넌트를 공유하고 image def 는 불변.
- 빌더 노출 = 공통코드 `ENTITY_FIELD_TYPE`+file(0056) — 레지스트리 키와 colType 동일 키(`'file'`).

### ③ 즉시 업로드 — picker 형 편집 진입

`edit.picker: true` → 기존 배선(`autoFocusOpen` — date/select 동형)으로 **재클릭·Enter·더블클릭 시 파일 다이얼로그 자동 오픈, 첫 클릭은 선택만**(2단계 불변·§7.5). 선택 즉시 `POST /files`(multipart·기존 fetch 공통 지점이 CSRF 헤더 동봉 — 0054 ④) → 성공 시 `onChange(envelope)`+`onCommit(null)` → 셀 dirty. 상태 3종 필수: 업로드 중(스피너+비활성)·실패(무슨 일·왜[413/415/연결]·재시도 — messages.ts 단일 출처·§7.6)·성공.

### ④ 고아는 만들고 GC 에 맡긴다

셀 비움·재선택 시 이전 temp 를 즉시 DELETE 하지 않는다 — undo 로 셀 값이 돌아올 수 있고, 회수 책임을 GC(0056 ⑥) 한 곳에 일원화(§3.5).

## 3. 기각

| 안 | 기각 사유 |
|---|---|
| 행 저장 시 일괄 업로드(즉시 업로드 대신) | 파일(바이너리)을 드래프트에 들고 있어야 해 undo/복붙/직렬화 전부 특수 분기·실패를 저장 시점에야 알게 됨(피드백 지연·§7.5 위배). 즉시 업로드+temp/GC 가 단순·즉각 |
| 셀 값 = fileId 만 | 표시(이름·썸네일 분기)에 행마다 files 조회 필요(N+1·§3.8 위배) — envelope 가 표시 자급 |
| 셀 값 = 객체(비문자열) | `CellValue=string` 계약 파괴 — dirty/copy/paste/undo 전 경로 특수 분기 발생(실측 근거 ①) |
| image 필드타입 확장(file 통합) | 기존 image 소비 화면 회귀 위험 — 비파괴 원칙(§3.9). 별도 키 신규 등록이 레지스트리 확장 관용구(§3.10) |
| 첫 클릭에 파일 다이얼로그 | 2단계 편집 위반(§7.5 협상 불가 — 사용자 명시 반려 이력) |

## 4. 死메타 0 (구현 게이트)

빌더에서 file 콜타입 선택 → 그리드 편집·업로드·저장·표시까지 전 경로 실동작(스펙 §11). 업로드 위젯은 화면 본질 — **데모 시각 검증 필수(§5.2)**·보고에 "데모 확인함/안 함" 명시.

## 5. 계약 영향 · L2 통보 메모 (발송 보류)

- **순수 추가**: web 필드타입 레지스트리에 `'file'` 신규(기존 타입·image 불변)·공개 컴포넌트 props 불변.
- L2 메모(도메인 중립): "그리드에 file 필드타입이 추가됐다 — 빌더에서 콜타입 file 선택만으로 업로드 셀이 생긴다(코드 0). 기존 필드타입 동작 불변." — 0055~0057 묶음 구현 완료 시 발송.

## 6. 후속(2026-06-12) — 편집 셀 미리보기 + 값 있으면 자동오픈 금지 분기

편집 진입 셀이 텍스트만 보이던 것을 보정한다(순수 편집 UX·계약 불변).

- **편집 셀 미리보기**: `FileUploadCell` 이 envelope 를 보유하면 이미지=썸네일·그 외=파일명 + [변경] 버튼을 보인다. 표시 셀과 **단일 썸네일 컴포넌트 공유** — 기존 def-private `thumbnail` 헬퍼를 공통 `GridThumbnail`(`components/data-grid/grid-thumbnail.tsx`)로 추출(②의 "마크업 헬퍼 공유"를 컴포넌트로 승격·중복 0·§3.5). 이미지 로딩 실패=onError 폴백 아이콘+안내(깨진 이미지 금지·§7.6) — image/file 표시 셀에도 동일 적용(테두리·폴백 = 순수 개선·표시 render 시그니처 불변).
- **자동오픈 분기**: `autoFocusOpen`(=picker)을 file 셀 안에서 **빈 값일 때만**으로 가른다 — 빈 셀 편집 진입=파일창 자동 오픈(바로 고르는 게 자연스러움·§7.5), 값 있으면 자동 오픈 금지→미리보기 먼저·[변경]을 눌러야만 파일창(실수 덮어쓰기 방지·사용자 명시). 깨진 값(비-envelope·비빈)도 "값 있음"으로 보아 자동 오픈하지 않는다.
- **팝업 보장**: [파일 선택]/[변경] onClick=openDialog 직접 제스처(자동 오픈이 브라우저에 막혀도 클릭=반드시 열림).
- **계약 파리티**: envelope 형상·paste·validate·표시 render·`POST /files` 흐름·상태 3종(업로드/실패 3요소/성공) 전부 불변. `messages.grid.upload` +`change`·`imageError`(단일 출처).

## §6.2 후속 — 삭제·타입 아이콘·썸네일/크기 다듬기(2026-06-12·구현 완료)

L2 요청 갭(삭제·비이미지 타입 아이콘)과 UI/UX 다듬기를 묶어 구현한다. file 업로드 UX 완성.

- **파일 삭제**: 값이 있는 file 셀의 미리보기에 `[변경]`+`[삭제]` 2버튼. **삭제 = 셀 값을 빈 값(`''`)으로**
  두고 편집 종료(dirty)·행 저장 때 참조를 끊는다. temp 파일은 **즉시 DELETE 하지 않고 서버 고아 GC 가
  한곳에서 회수**(GC 일원화·undo 안전 — 셀 값 undo 로 되돌릴 수 있음). `messages.grid.upload.remove`.
- **비이미지 타입 아이콘**: MIME → lucide 아이콘 단일 출처 헬퍼 `file-icon.tsx`(`fileIconFor`)+분류
  `fileCategory`(file-envelope·순수·.mjs). 표시 셀(file display)·편집 미리보기(FileUploadCell)가 **같은
  아이콘 공유**(§3.5). 분기 사다리 대신 카테고리→아이콘 룩업 맵(데이터 주도·§3.2). FileText·FileSpreadsheet·
  FileCode·FileArchive·FileAudio·FileVideo·FileImage·File.
- **썸네일 크기**: `GridThumbnail` 8(32px)→10(40px)·폴백 아이콘 동반 확대(단일 출처라 image/file 동시 적용).
- **파일 크기 표시**: `FileEnvelope` +`sizeBytes?`(옵셔널)·`humanFileSize`(순수 — `2.3 MB` 식). 업로드 응답의
  `sizeBytes`(이미 반환되던 값)를 envelope 에 담아 비이미지 미리보기에 표시. **옛 envelope(size 없음)와 호환**
  — 옵셔널 파싱이라 없으면 미표시, paste/validate 는 fileId 만 보므로 영향 0.
- **버튼 또렷**: [변경]=primary 테두리·[삭제]=destructive 테두리(솔리드 채움 금지·§7.3)·파일명 truncate+title.

### 계약 영향(비파괴 additive)

- envelope **`sizeBytes?` 옵셔널 추가** — 형상 확장(옛 envelope 유효·paste/validate 불변). 삭제=빈 값(기존
  검증이 빈 값 허용). 표시 render·즉시 업로드·`POST /files` 흐름·상태 3종 전부 불변. `file-icon` 은 web 내부
  순수 추가. **L2 통보: 파일 업로드 묶음(0055~0057)에 §6 후속(삭제·타입 아이콘)이 합류 = 묶음 완성**
  (전부 비파괴 additive·발송은 사용자 지시 후).
- **드래그앤드롭·진행률 보류**: 그리드 편집 셀은 공간 제약이 커 셀 안 DnD/진행 바가 어색하다 — 후속(YAGNI,
  0056/0057 의 멀티파일·라이트박스 기각과 같은 근거). 즉시 업로드는 작은 파일이라 진행률 가치도 낮다.
