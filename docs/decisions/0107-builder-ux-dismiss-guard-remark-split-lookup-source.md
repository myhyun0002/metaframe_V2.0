# 0107 — 빌더 UX 보강: 모달 닫힘 가드 · 컬럼 설명 · 분리 비율 UI · lookup 소스 UI

> 상태: 채택(구현 완료) · 날짜: 2026-06-20
> 선행: [0090](0090-shared-action-modal-and-assignment-list.md)(ActionModal)·[0101](0101-file-upload-modal-edit.md)(file 편집 모달)·[0104](0104-common-lookup-modal-and-reserved-ref-meta.md)(공통 lookup 팝업·refUrl 소생)·[0105](0105-master-detail-split-ratio-and-setup-layout-containment.md)(splitRatio 엔진)·[0106](0106-ref-display-join-type-cast-uuid-id.md)(참조 표시 조인·I-60)·[0043](0043-entity-reference-join.md)(엔티티 참조 조인 — entity_columns 가 buildRefSpecs 단일 출처)

## 배경

그리드 셋업 고도화(0102~0106·스펙 2026-06-20) 이후 남은 빌더 UX 갭 4종을 한 묶음으로 메운다. 전부 **additive·도메인 중립(§8.1)**.

## 결정

### ① 파일 모달 focus-outside 닫힘 가드(ActionModal 패스스루)

`FileUploadCell` 의 ActionModal(Radix Dialog) 안에서 [파일 선택]→OS 파일창이 뜨면 모달이 포커스를 잃어 Radix 가 `focus-outside` 로 모달을 닫아버린다. `ActionModal` 에 **옵셔널 dismiss 가드 패스스루**(`onFocusOutside`·`onInteractOutside`·`onPointerDownOutside`)를 추가해 Radix `Dialog.Content` 의 해당 이벤트를 그대로 소비 화면에 넘긴다. `FileUploadCell` 은 파일창이 떠 있는 동안(`pickingRef`)만 `preventDefault` 하고, 파일창이 닫혀 창이 포커스를 돌려받으면(window `focus`·input `change`) 가드를 해제한다. **미전달이면 Radix 기본 닫힘(바깥클릭·ESC·X·[닫기]) 불변**.

### ② 컬럼 설명(description) 입력·표시

`menu_columns`·`menu_detail_columns` ORM 에 이미 있던 `description` 컬럼(정의만·소비처 0)을 살린다 — **신규 DB 컬럼 0**. 도메인 `MenuColumn.description`·매퍼(toColumn/fromNewColumn)·`NewMenuColumn.description`·web `MenuColumn.description`·`ColumnInput.description` 에 노출하고, 빌더 컬럼셋업(master 모드)에 설명 입력칸을 더한다. 표시는 **읽기 그리드 헤더 title 툴팁**(description→read GridColumn.hint→draft-grid headerTitle 우선)과 **검색폼 라벨 title 힌트**(SearchFilter.hint)로 노출해 "이 컬럼/조회가 무엇인지"를 보인다(§7.4 스캔 가능·메시지 단일 출처). 입력→저장(PATCH)→재조회→표시 한 체인.

### ③ master-detail 분리 비율 설정 UI

splitRatio 엔진은 0105 에서 완성(`menus.split_ratio`·`masterGrow`/`detailGrow`). 이번엔 **설정 UI**만 — 상세 셋업(detail-setup)의 배치(detailLayout) 드롭다운 옆에 비율 입력칸(1~99·비우면 기본 50)을 두고, blur·Enter 에 `updateMenu` PATCH(`splitRatio`)로 즉시 저장한다(detailLayout 패턴 동형·실패 원복 §7.6). `MenuInput.splitRatio` 추가(백엔드 `MenuPatch`=Partial<NewMenu> 이미 수용).

### ④ lookup 소스 설정 UI + entity_columns 동기화 경로 정리

빌더 컬럼셋업(grid 모드)에 lookup 소스 입력칸(`refEntity`·`refValueField`·`refDisplayField`)을 더한다(refType/refName 패턴 동형·텍스트 입력). 저장 시 menu_columns 에 참조를 박아 **web lookup 팝업(0104 LookupModal)** 이 소비한다.

**★死메타 재발 방지(I-60/0106 교훈) — 두 소비 경로의 정리:**
- 참조 메타엔 소비처가 둘이다 — **web lookup 팝업/표시**는 menu_columns(화면 메타 bake-in)를, **백엔드 표시 조인 `buildRefSpecs`**(`{col}__display`)은 **entity_columns**(0043·동적 store 가 entity_columns 만 읽음)를 본다.
- 따라서 menu_columns 에만 참조를 박으면 표시 조인이 안 떠 raw 식별자가 보인다(I-60 재발).
- **정리**: 빌더 컬럼셋업 저장(grid 모드·master 스코프)에서 화면이 엔티티 화면(`entityOfMenu(menu)≠null`)이면, web 가 같은 참조를 엔티티 컬럼에도 반영한다 — 신규 진입점 `PUT /entities/by-name/:name/columns/:column/ref`(엔티티/컬럼 없으면 조용히 no-op=시스템 화면 컬럼·미동기화 컬럼). web 가 menu↔entity 매핑을 이미 아는 단일 출처(`entityOfMenu`)라 오케스트레이션은 web 가 맡고 **백엔드 모듈 경계(platform↔dynamic-entity)는 불변**. 재동기화는 기존 컬럼을 덮지 않으므로(빌더 편집 우선) 충돌 0.

> 자율 결정: `refEntity` 를 등록 엔티티 드롭다운으로 띄우려면 엔티티 목록을 빌더 페이지 RSC→여러 단계 prop drill 해야 해, 이번엔 **텍스트 입력**(value/display 도 텍스트 — 스펙 §6 "텍스트 또는 컬럼 드롭다운" 중 텍스트 허용)으로 둔다. 드롭다운 승격은 별도 후속.

## 계약 영향 (§8.3 — 전부 additive)

| 표면 | 변경 | 파괴? |
|---|---|---|
| web `ActionModal` props | `onFocusOutside`·`onInteractOutside`·`onPointerDownOutside`(옵셔널) | 비파괴(미전달=기본 동작) |
| 도메인 `MenuColumn`·`NewMenuColumn`·web `MenuColumn`·`ColumnInput` | `description` 노출 | 비파괴(순수 추가·ORM 컬럼 기존) |
| web `ColumnInput` | `refEntity`·`refValueField`·`refDisplayField`(옵셔널) | 비파괴 |
| web `MenuInput` | `splitRatio`(옵셔널) | 비파괴(MenuPatch 이미 수용) |
| HTTP `PUT /entities/by-name/:name/columns/:column/ref` | 신규 진입점 | 비파괴(추가) |
| 입력 포트 `ManageEntityDefsUseCase.setColumnRef` | 신규 메서드 | 비파괴(추가) |
| 백엔드 메뉴 메타 HTTP 응답 | 컬럼에 `description` 필드 | 비파괴(필드 추가) |

**L2 통보**: 전부 additive — 미발송 묶음(0052~0106)에 합류(발송은 사용자 지시 후). 호환 불가 변경 없음.

## 死메타0 점검

- ① 가드 prop 미전달=기존 닫힘 불변·전달 시 파일창 중 닫힘만 차단(headless 한계로 화면 본질은 데모 시각).
- ② description: 입력→PATCH→재조회→읽기 헤더 툴팁/검색 라벨 힌트 표시 한 체인.
- ③ splitRatio: 입력→PATCH→master-detail flex 반영(0105 엔진 재사용).
- ④ lookup 소스: menu_columns(팝업) + entity-backed 화면이면 entity_columns(표시 조인 buildRefSpecs)에도 반영 — `setColumnRef` 단위(ok/no-entity/no-column). 표시 조인 자체는 0043·0106 int 가 못박음.

화면 실동작(모달 유지·헤더 툴팁·비율 변경·lookup 소스 표시명)은 web-gate-blindspot 라 **데모 시각은 사용자**(§5.2).
