# 0030 — 그리드 단일화: "조회 전용 그리드" 폐지, 단일 Grid (source × writeContract)

> 상태: 채택·구현 완료(S0~S4, 7b47eca) · 선행 설계: 코디네이터 B8 스코핑(2026-06-05)
> supersede: **ADR 0025 ④**(셸 공유·제어 각자 = DataGrid/EditGrid 2 호스트 분리). 0026⑧·0027·0028·0029 는 **유효·상속**(편집가능 범위·셀 편집모델·필드타입 레지스트리·단축키 그대로).

## 1. 맥락 — 무엇이 문제인가
사용자 요구: "'조회용 그리드' 개념을 없애라. 모든 그리드는 하나고, 셀이 readonly냐 / 편집(code-combo)이냐로 나뉜다. 일반 그리드(/demo·/brands)도 편집 가능해야." 현 구조는 호스트 2개(`DataGrid`=서버페이지+URL 읽기, `EditGrid`=메모리 드래프트 CRUD)로 갈려 소비처가 둘 중 하나를 골라야 한다. **렌더 계층은 이미 단일화**(ADR 0028 `field-types` 레지스트리·`grid-shell`·`use-range-selection`·`cell-state`·`clipboard` 공유) — 남은 분리는 두 호스트의 **상태 모델**(서버 vs 드래프트)뿐.

## 2. 결정
**단일 호스트 `Grid`** 로 통합. "읽기 vs 편집"이 아니라 **`source(server|draft) × writeContract(有|無)` 2×2**로 재정의:
- 현 DataGrid = `server×無`, 현 EditGrid = `draft×有`. 빈칸 `server×有` = 미래 CRUD 화면(자동 생성), `draft×無` = 무해.
- **행 = 항상 드래프트 봉투**(읽기도 `origin=values`로 감싸 분기 제거).
- **컬럼 = 단일 `GridColumn`**(EditColumn 흡수: +editor·validate·warn·readonly).
- **WriteContract**(옵셔널 prop): `commit(payload)→Row[]`·newRow·allowAdd/Delete/Duplicate·reorder. EditGrid.onCommit 일반화.

**편집성 = 셀/컬럼 단위 파생**(ADR 0026⑧ 승격):
- 복사·범위선택·정렬·검색·페이징·단축키 = **항상**(쓰기계약 무관·프론트 전용) → /demo·/brands 도 자동 획득.
- 편집·붙여넣기·행추가·undo·저장 = **writeContract 있을 때만** 활성(없으면 그 UI 표면 미표시 — "편집되는 척" 금지 §7.6).
- save_url 주어지는 순간 같은 Grid 가 편집을 자동 상속(Phase 4).

서버 소스 전용 제어(검색/정렬/페이징/nuqs URL/busy)는 `source==='server'`일 때만 마운트되는 내부 컴포넌트(`<ServerGridControls>`)로 격리(React 훅 규칙 — 조건부 마운트).

## 3. 마이그레이션 슬라이스 (회귀 0·단계별 게이트)
- **S0** 통합 타입 계약(GridColumn·Row 봉투·WriteContract) 확정 — 컴포넌트 미통합. ✅(48f07dd)
- **S1** 컬럼 모델 수렴(EditColumn→GridColumn superset, toGridColumns/columnsFor 동일 모델). ✅(48f07dd)
- **S2** 행 봉투 도입(DataGrid 쪽 읽기 봉투 어댑터). ✅(48f07dd)
- **S3 (최위험·단독 사이클)** 호스트 통합 — EditGrid 일반화→`Grid`(source·writeContract), DataGrid=얇은 래퍼. 전 화면 전 기능 게이트. ✅(9b3ba39) — `grid.tsx`(단일 호스트·DraftGrid 본체)·`server-grid-controls.tsx`(server 전용 제어 조건부 마운트). data-grid/edit-grid 는 기존 API 보존 얇은 래퍼(소비처 무수정). 헤드리스 28체크 green.
- **S4** 소비처 전환(grid-screen·column-setup·button-setup→Grid 직접) + 죽은 코드(래퍼·중복 EditColumn/EditRow 타입) 제거. ✅(7b47eca) — grid-screen=`Grid source="server"`(읽기), column-setup·button-setup=`Grid source="draft" writeContract`. validate/warn 시그니처를 GridRowEnvelope 로 직접 통일(EditRow 좁힘 브리지·toUnifiedColumn 가드·수렴 타입 삭제). 래퍼 data-grid.tsx·edit-grid.tsx(+EditColumn/EditRow 중복 타입) 제거. 헤드리스 38체크 green(읽기 전수 + 빌더 5탭 마운트·console0). **ADR 0030 완료.**
- (S5 선택·Phase 4) `server×有` 실증(save_url).

회귀 경계(협상불가): 정렬3단계·검색디바운스·페이저clamp·헤더재정렬·리사이즈·범위선택·복붙·undo/redo·fill·행재정렬·빌더 CRUD/저장/검증·미저장경고·busy오버레이·단축키 — 전부 보존. /brands·/demo·/test·/overview·빌더 5탭·콘솔0.

## 4. 트레이드오프·위험
- EditGrid(~1016줄)가 고급기능 단일 보유처 — 통합 시 기능별 게이트로 끄되 9개 시나리오 전부 검증. S3 최위험 → 단독 사이클. 서버소스+편집 페이지이동 충돌은 Phase 4 정책(현 두 화면은 충돌면 0).
- 대안 "한 방 통합" 기각(§3.9 — 회귀면적이 전 그리드 화면). 0029 의 다단계·독립검증 선례 따름.

## 5. 다음(N4 로드맵 — 이 단일화 산출물 재사용)
폼/디테일 화면 엔진(WriteContract·통합 컬럼 재사용·I-23 흡수) → 액션/버튼 프레임워크(menu_buttons 실체화) → 앱 셸·내비 메타화.
