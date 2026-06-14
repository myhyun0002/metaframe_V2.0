# file 필드타입 모달 팝업화 — 셀 인라인 위젯 → 중앙 모달 편집 (2026-06-14)

> 상태: 설계 완료(코드 0·구현 전 사용자 검토) · 관련 ADR: [0101 file 필드타입 모달 편집](../decisions/0101-file-upload-modal-edit.md)
> 기반: [2026-06-11 파일 업로드](2026-06-11-file-upload.md)·[0057 web file 필드타입·즉시 업로드](../decisions/0057-web-file-field-type-instant-upload.md)·[0090 공용 ActionModal](../decisions/0090-shared-action-modal-and-assignment-list.md)

## 1. 목적

그리드 file 셀의 편집 UX 를 **셀 안 인라인 위젯**(좁은 셀에 썸네일+[변경][삭제]·OS 파일창)에서 **중앙 모달 팝업**으로 바꾼다 — 편집 진입 시 팝업이 자동으로 열려 그 안에서 **큰 미리보기·업로드·교체·삭제**를 한다. 셀 폭 제약으로 작던 미리보기·버튼이 넉넉한 모달 공간에서 또렷해지고, 드래그앤드롭처럼 셀에선 어색하던 동작이 자연스러워진다.

**UX 만 바꾼다.** 셀 값 JSON envelope·즉시 업로드·HTTP `/files`·temp/committed 커밋 계약·필드타입 키(`'file'`)는 전부 불변. 표시 셀(read displayMode)의 썸네일/아이콘 미리보기도 불변.

## 2. 범위

**포함**
1. **편집 진입 → 모달 자동 오픈** — 기존 `picker:true`/`autoFocusOpen` 배선 재사용(편집 진입 = 셀 재클릭·Enter·더블클릭·타이핑). 첫 클릭은 선택만(§7.5 2단계 비협상 불변). 자동 오픈 대상이 OS 파일창에서 **모달**로 바뀐다.
2. **모달 내용** — 큰 미리보기(이미지=큰 프리뷰·비이미지=종류 아이콘+파일명+크기)·파일 선택/교체·삭제·닫기(취소=값 유지)·드래그앤드롭 드롭존.
3. **`FileUploadCell` 모달 기반 재작성** — 셀 안 미리보기/버튼 인라인 조립을 폐기하고, 공용 `ActionModal`(ADR 0090) 위에 file 전용 본문을 올린다.
4. **메시지 키 추가**(messages.ts 단일 출처) — 모달 타이틀·교체·드롭 안내 등.

**제외(YAGNI / 불변)**
- 멀티파일 셀(1셀=1파일)·청크/재개 업로드·이미지 편집·라이트박스 줌 — 기존 기각 유지.
- 표시 셀(`display`) 변경 0 — 썸네일/아이콘+다운로드 링크 그대로.
- image 필드타입 불변(URL 문자열 표시 전용).
- 백엔드·HTTP·envelope·시드·ColType 변경 0(이 스펙은 web 편집 UX 한정).

## 3. 트리거 — 편집 진입 시 모달 자동 오픈 (§7.5 2단계 준수)

`edit.picker: true` 인 file 필드타입은 이미 그리드가 **편집 진입 시점에** `autoFocusOpen=true` 를 넘긴다(date/select 동형). 첫 클릭은 어느 타입이든 선택만 하고, 둘째 클릭·Enter·더블클릭·타이핑이 편집 진입이다 — 이 진입 시점에 팝업을 연다. 사용자 확정 "셀 클릭 → 바로 팝업"을 이 2단계 자동 오픈으로 구현한다(첫 클릭 강제 오픈 금지).

- **그리드 엔진 변경 0.** `FileUploadCell` 이 `autoFocusOpen` 을 받아 OS 파일창 대신 **모달 open 상태**를 켠다.
- **빈 셀·값 있는 셀 모두 모달 자동 오픈.** 인라인 위젯은 "값 있으면 자동 오픈 금지"(실수 덮어쓰기 방지) 분기가 있었지만, 모달은 **미리보기를 먼저 보이고 교체는 명시 클릭을 요구**하므로 자동 오픈해도 덮어쓰기 위험이 없다 → 빈/값있음 분기가 사라져 단순해진다(§3.2).
- **빈 셀: OS 파일창 자동 연쇄 없음.** 모달이 열리면 빈 상태(드롭존 + 또렷한 [파일 선택] 버튼·버튼 자동 포커스)를 보인다. 모달 자동 오픈 위에 OS 파일창까지 이중 자동 오픈하는 것은 브라우저 제스처 제약으로 깨지기 쉽고 어수선하다 — 의도된 한 번의 클릭으로 고른다(인라인의 "빈 셀 즉시 파일창"에서 바뀌는 미세 UX·의도적).

## 4. 모달 — 공용 `ActionModal` 재사용 (ADR 0090)

셀 앵커 자체 div 팝업이 아니라 **중앙 모달**을 쓴다 — ADR 0090 이 "콘텐츠가 큰 팝업은 중앙 Modal 이 표준(vben 정합)·셀 앵커 팝업은 회귀"로 확정했고, file 모달은 큰 미리보기를 담는 콘텐츠 리치 팝업이므로 정확히 그 부류다. §7.5 ④의 "셀 앵커 고정"은 콤보/피커 드롭다운 대상이고, 큰 미리보기 모달엔 적용되지 않는다(ADR 0090 선례).

| ActionModal 슬롯 | file 모달 매핑 |
|---|---|
| `open`/`onOpenChange` | `FileUploadCell` 로컬 state. 바깥 클릭·ESC·닫기 X·[닫기] = 닫힘 → **값 유지한 채 편집 종료**(`onCommit(null)`). |
| `title` | `messages.grid.upload.modalTitle`("파일"). `titleNote` = 현재 파일명(값 있을 때). |
| `status` | 업로드 중 = `'loading'`(셸이 스피너+"업로드 중…" 그림·본문 비활성). 그 외 = `'ready'`. |
| `footer` | [삭제](값 있을 때만·`destructive-outline`) · [닫기](`destructive-outline`). |
| `children`(본문) | 미리보기 + [파일 선택/교체] 1차 버튼 + 드롭존 + 실패 안내(아래 §4.1). |
| `size` | `lg`(기본) — 미리보기 여유 폭. |

### 4.1 본문 3상태(§7.5·§7.6) — 한 본문 안에서

- **값 있음(미리보기)**: 이미지면 큰 프리뷰(`fileUrl(env.fileId)` · 모달 폭에 맞춰 확대·`object-contain`·로딩 실패 = `GridThumbnail` 과 같은 폴백 아이콘+`imageError` 안내, 깨진 이미지 금지 §7.6) / 비이미지면 큰 종류 아이콘(`fileIconFor(env.mime)`)+파일명+크기(`humanFileSize(env.sizeBytes)`). 아래 [교체] 1차 버튼.
- **빈 값**: 점선 드롭존 + 또렷한 [파일 선택] 1차 버튼(자동 포커스)·"여기로 파일을 끌어다 놓거나 선택하세요" 안내.
- **업로드 중**: `status='loading'`(셸이 대신 그림).
- **실패**: 본문에 실패 3요소(무슨 일·왜[413 한도/415 타입/연결]·재시도 버튼) — `messages.grid.upload.failTooLarge|failType|failGeneric`·[다시 시도]=`retry`. status='error' 대신 본문 인라인(재시도 버튼이 본문에 있어야 하므로)·기존 인라인 위젯과 같은 문구 단일 출처.

### 4.2 드래그앤드롭 (드롭존 — 신규·의존성 0)

모달 본문에 드롭존을 둔다. 셀 안에선 공간 부족으로 어색해 보류했으나(ADR 0057 §6.2), 모달은 넉넉해 자연스럽다. **네이티브 HTML5 `onDragOver`/`onDragLeave`/`onDrop`** 으로 구현 — 라이브러리 도입 0(§3.20). drop 시 `dataTransfer.files[0]` 을 기존 업로드 경로(`onPick` 동형)로 흘려보낸다(파일 1개·여러 개면 첫 파일·드래그 중 테두리 강조 §7.3). 빈 셀·값 있는 셀(교체) 양쪽에서 동작.

## 5. 업로드/교체/삭제 흐름 (계약 불변 — 인라인과 동일 엔진)

```
편집 진입 → 모달 자동 오픈
  [파일 선택]/[교체]/드롭 → POST /api/files(multipart·apiFetch 가 CSRF 동봉)
    업로드 중: status='loading'(스피너+"업로드 중…")
    성공: {fileId,name,mime,sizeBytes} → onChange(envelope JSON) → 모달 닫고 onCommit(null) → 셀 dirty
    실패: 본문 3요소(413/415/연결)+[다시 시도]
  [삭제] → onChange('') → 모달 닫고 onCommit(null)  (temp 는 서버 GC 회수·undo 안전)
  [닫기]/ESC/바깥 = onCommit(null)  (값 유지·편집 종료)
행 저장(bulk) → status temp→committed (서버·기존 트랜잭션)
```

- 업로드·교체·삭제·커밋·고아 GC 는 전부 기존 경로 그대로 — `POST /files` 응답 형상·envelope·`onChange`/`onCommit` 시그니처 불변. 모달은 같은 호출을 더 큰 화면에서 트리거할 뿐이다.
- 셀 비움·재선택 시 이전 temp 즉시 DELETE 안 함(GC 일원화·undo 안전·ADR 0057 ④ 불변).

## 6. 死메타 0 (구현 게이트 — 설정 칸 ≠ 깡통)

```
빌더 colType 'file' → entity_columns.col_type='file' → DDL text 컬럼(불변)
→ 그리드 편집 진입(2단계) → 모달 자동 오픈
→ [파일 선택]/[교체]/드롭 → POST /files 실업로드 → envelope dirty
→ [삭제] → 빈 값 dirty
→ 행 저장 → status committed
→ 표시 셀: 썸네일/다운로드 링크(불변) → GET /files/:id 실스트림
```

모달의 미리보기·교체·삭제·업로드·드롭이 **전부 런타임 실동작**해야 완료 — 한 동작이라도 칸만 있고 안 먹으면 결함. 모달 UX 는 화면 본질이라 **데모 시각 검증 필수(§5.2)**, 보고에 "데모 확인함/안 함" 명시.

## 7. 계약 영향 (§8.3)

| 표면 | 변경 |
|---|---|
| 필드타입 레지스트리 `'file'` — `edit.render`(`FileUploadCell`) | **편집 UX 동작 변경**(인라인 → 모달). 키·`picker`·`emptyValue`·`display`·`displayText`·`paste`·`validate` 전부 불변 |
| envelope·`POST /files`·시드·ColType·메타 타입 | 불변 |
| `ActionModal`·`GridThumbnail`·`fileIconFor`·`file-envelope` | 기존 공개/내부 표면 그대로 소비(변경 0) |
| `messages.grid.upload` | 키 추가(`modalTitle`·`replace`·`dropHint` 등) — 기존 키 불변 |
| 의존성 | 추가 0(ActionModal 기존·DnD 네이티브) |

- **L2 관점 비파괴**: L2 는 `edit.render`(L1 소유)를 커스텀하지 않는다 — 빌더 colType `file` 선택 → 업로드 셀이 생기는 경로·envelope·HTTP 가 그대로라 L2 코드/메타 변경 0. 바뀌는 건 편집 화면 모양뿐.
- **UX 동작 변경이라 계약(§8.3)으로 다룬다**: ADR 0101 에 ① 왜 바꾸나 ② 영향 범위 ③ L2 이전법(= 자동 반영·조치 0)을 명시하고, **미발송 통보 묶음(파일 업로드 0055~0057 + 진행 중 묶음)에 합류**(발송은 사용자 지시 후).

## 8. 기능 × 테스트 매트릭스

| 기능 | 테스트 |
|---|---|
| envelope 파싱·이미지/비이미지 분기·크기 표시(순수) | 단위(.mjs — 기존 file-envelope 테스트 동형·변경 0) |
| 모달 자동 오픈(빈/값있음 둘 다·편집 진입에서만) | 데모 시각(§5.2) — 첫 클릭=선택만·둘째=모달 |
| 큰 미리보기(이미지 프리뷰·비이미지 아이콘+이름+크기) | 데모 시각 |
| 파일 선택/교체/드롭 → 즉시 업로드·dirty | 데모 시각 |
| 삭제 → 빈 값 dirty·행 저장 시 참조 끊김 | 데모 시각 |
| 닫기/ESC/바깥 = 값 유지 | 데모 시각 |
| 실패 3요소(413/415/연결)+재시도·업로드 중 비활성 | 데모 시각 |
| 표시 셀·image 필드타입·envelope/HTTP/커밋 파리티 | 전체 재실행 불변(백엔드 test:it·web .mjs 회귀 0) |

업로드 위젯은 화면 본질이라 핵심 검증이 데모 시각(§5.2)이다 — 순수 모듈(file-envelope)은 변경이 없어 기존 .mjs 가 파리티를 지킨다.

## 9. 구현 슬라이스 (게이트 단위)

| 슬라이스 | 내용 | 게이트 |
|---|---|---|
| s1 web | `FileUploadCell` 모달 재작성(ActionModal 위 file 본문·자동 오픈=모달·빈/값있음 통합·드롭존·3상태)·`messages.grid.upload` 키 추가·셀 안 인라인 미리보기/버튼 조립 폐기(死 코드 0) | build·web .mjs(file-envelope 파리티)·depcruise·demo:check(next build)·死메타0 grep(인라인 조립 잔재 0) |
| s2 데모 시각 | 데모에서 file 셀 편집→모달→업로드/교체/삭제/드롭/닫기·실패·2단계·표시 셀 불변 확인 | §5.2 사용자 시각 검증(fresh seed 불요·web-only) |

## 10. 리스크

- **화면 검증 한계(§5.2)** — 모달 UX 는 데모 수동 확인 필수. 게이트 green = "안 깨짐"이지 "동작"이 아니다(死메타 점검은 데모에서).
- **2단계 자동 오픈 회귀** — `autoFocusOpen` 의미를 OS 파일창에서 모달로 바꾸므로, 첫 클릭이 모달을 강제로 열지 않는지(§7.5) 데모로 확인한다.
- **빈 셀 한 번 더 클릭** — 인라인은 빈 셀 편집 진입 시 OS 파일창이 바로 떴는데, 모달 경유로 [파일 선택] 클릭 한 번이 추가된다(의도적·교체 안전과 일관). 드롭존이 그 비용을 상쇄한다.
