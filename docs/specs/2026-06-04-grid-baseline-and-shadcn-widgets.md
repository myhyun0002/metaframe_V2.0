# 그리드 표준능력 baseline(v1) + 위젯 네이티브→shadcn 전환

> 상태: 설계 완료(코드 0) · 결정 기록: [ADR 0029](../decisions/0029-grid-baseline-shadcn-widgets.md)
> 출발점: [STATUS 이슈 원장](../STATUS.md) 그리드 baseline 트랙 **I-1~I-9** (사용자 보고 4 + 코디네이터 발견 5)

## 1. 목적

그리드 프레임워크(ADR 0025~0028)가 가동된 지금, "표준 그리드라면 당연한 것"의 빠진 조각을 한 트랙으로 닫는다.
근본원인 확정: **위젯이 전부 네이티브**(`web/lib/grid/field-types/defs.tsx`의 `<select>`·`<input type=checkbox|date>`) →
① select 드롭다운 위치점프(macOS) ② 체크박스 각짐(토큰 무시) ③ US식 달력. shadcn(radix) 전환이 셋을 한 방에 해결하고,
이후 단축키·정합 수정으로 baseline 을 완성한다.

## 2. 범위

**포함** (3슬라이스 — 각각 별도 `/next`·단계별 커밋·헤드리스 게이트):
- **P0** — 위젯 shadcn 전환(I-1) + 헤더 드래그 재정렬 시각 단서(I-2)
- **P1** — 핵심 단축키(I-3: cmd+A·Tab/Shift+Tab·Home/End·Ctrl+화살표·cmd+X) + 페이지 clamp 일치(I-5) + 빌더 rank 검증(I-6)
- **P2** — 고급 단축키(I-4: undo/redo·fill·행 insert) + range 검증 안내(I-7) + variant 옵션셋 검증(I-8) + 검색 위젯 a11y 라벨(I-9)

**제외** (불변): 동적 lookup(ref_*)·save_url 도메인 행 쓰기·master-detail = ADR 0022 Phase 4 / 내보내기 트랙(I-10~12) / 가상화·서버 페이지 단축키(현재 페이지 행 범위만).

**협상불가 — 회귀 0 경계**: 정렬·검색·페이저·리사이즈·범위선택/복붙·편집 진입/커밋(엑셀 2단계 §7.5)·빌더 CRUD/저장/검증 보류·/brands·/demo·/overview·/settings/menus·콘솔 에러 0. 단일 출처 `defs.tsx`·그리드/검색폼 타입 분기 grep 0 유지. 색 §7.3·실패 §7.6.

## 3. P0 — 위젯 shadcn 전환 (I-1)

### 3.1 의존·공통 컴포넌트

- **신규 의존 4종**: `@radix-ui/react-select` · `@radix-ui/react-checkbox` · `@radix-ui/react-popover` · `react-day-picker`(v9).
  date-fns 직접 의존 0 — RDP v9 의 `react-day-picker/locale` ko 재export 사용. (보유: radix-dialog/dropdown-menu·cmdk·lucide·cva)
- **`web/components/ui/` 4파일 신설**: `select.tsx`·`checkbox.tsx`·`popover.tsx`·`calendar.tsx` — shadcn 표준을 우리 토큰으로 흡수·소유(ADR 0018 방식, 기존 8파일과 같은 폴더·패턴).

### 3.2 defs.tsx 전환 매핑 (단일 출처 유지 — 소비자 화면 코드 0)

| 현재(네이티브) | 전환 | 해소 |
|---|---|---|
| `EditSelect` `<select>` | shadcn Select — 트리거=셀 안 컨트롤(`cellControl` 룩), content `position="popper"` 셀 앵커, 편집 진입 시 open(picker 규약), 선택=onChange+커밋, Esc=onCancel, 바깥 클릭=커밋 | 위치점프·§7.5 ④ 앵커 고정 |
| `SearchSelect`·`SearchBoolean` `<select>` | shadcn Select(검색폼 높이 h-10 룩) — **'전체'=센티널 상수**(radix item 빈 value 금지 → `defs.tsx` 한 곳에 `ALL_VALUE` 정의, onChange 에서 `''` 환원=URL 키 제거 동작 불변) | 위치점프 |
| `BooleanToggle`·`SearchMultiSelect` 의 `<input type=checkbox>` | shadcn Checkbox — radius 토큰+primary 체크, disabled+title·토글 동작(모드 전이 없음) 불변 | 각짐 |
| `EditInput type="date"` | 편집 진입 시 Popover(셀 앵커)+Calendar(**ko locale·년/월 드롭다운 캡션**), 날짜 클릭=onChange+커밋, Esc=취소. `tryShowPicker` 경로는 date 가 마지막 소비자면 같이 정리 | US달력 |
| `SearchDate`·`SearchRangePair type="date"` | 버튼형 트리거(선택값 or placeholder)+Popover Calendar. **dateRange=기존 2칸 구조 유지**(각 칸 single 달력 — URL `_gte/_lte` 2키 계약 불변) | US달력 |
| text·number input, `SearchRangePair type="number"` | **그대로**(네이티브 문제 없음) | — |

- 값 계약 전부 불변: date=ISO `YYYY-MM-DD` 문자열(표시·paste 정규식·URL·서버 epoch extract 그대로), select=메타 value, boolean=true/false.
- §7.5 엑셀 2단계 불변: 첫 클릭=선택만, **피커(Select open·달력 Popover)는 편집 진입 시에만** 자동으로 연다. §7.3: 선택 항목 표시=연한 틴트+또렷한 포인트(솔리드 큰 채움 금지), 팝업 완전 불투명.

### 3.3 헤더 드래그 재정렬 시각 단서 (I-2)

기능은 작동(실측) — 발견성만 보강: 드래그 가능한 헤더 라벨에 **hover 시 grip 아이콘(lucide `GripVertical`, muted)** + `cursor-grab`(드래그 중 `grabbing`) + title 툴팁(messages 단일 출처, 예: "드래그해서 순서 변경"). 기존 드롭 경계 표시·클릭=정렬·우측 핸들=리사이즈 공존 불변. `data-grid.tsx` 헤더 렌더만.

## 4. P1 — 핵심 단축키 + 정합 2건

### 4.1 단축키 (I-3) — `use-range-selection.ts` 훅 확장(읽기/편집 그리드 공통 상속, additive)

| 키 | 동작 |
|---|---|
| Cmd/Ctrl+A | 셀 선택이 있고 컨테이너 포커스일 때 전체 셀 선택(preventDefault). 입력칸 포커스 중=네이티브 |
| Tab / Shift+Tab (표시 모드) | 활성 셀 좌/우 이동(행 끝=다음/이전 행 래핑). **ADR 0027 "표시 모드 Tab=네이티브" supersede** — 트랩 방지: 선택 없으면 네이티브 통과, Esc=선택 해제 후 Tab 으로 이탈 |
| Home / End | 행 첫/끝 셀. Cmd+Home/End=그리드 첫/끝 셀 |
| Cmd/Ctrl+화살표 | 데이터 에지로 점프(현재 페이지 행 범위). +Shift=범위 확장 |
| Cmd/Ctrl+X | **EditGrid 만**: TSV 복사 후 범위 비우기(기존 Delete 경로 재사용 — 잠금 스킵·dirty 마커·에러 해제). 읽기 그리드=미배선(복사는 Cmd+C) |

### 4.2 페이지 clamp 일치 (I-5 — high)

현상: 표시는 clamp(`data-grid.tsx:263`), fetch 는 raw page(`src/shared/query/grid-query.ts:142`) → 범위초과 page URL 에서 데이터가 있는데 "결과 없음".
설계: **표시와 fetch 가 같은 clamp 를 쓴다** — 응답 total 기준 page>totalPages 면 마지막 페이지로 자동 정정(URL replace→재조회). 가짜 빈결과 제거(§7.6 "빈 결과≠에러"의 전제). 백엔드 grid-query 변경 없이 프론트 정정 우선, 구현 중 백엔드 clamp 가 더 단순하면 공유 프리미티브 1곳 수정으로 대체 가능(어느 쪽이든 단일 출처 1곳).

### 4.3 빌더 rank 검증 (I-6 — med)

빌더 저장 전 드래프트 검증(기존 경로)에 추가: `gridRank`/`searchRank`/`sortRank` **음수 금지·(>0 값) 중복 금지**(0/null=제외 규약이라 중복 허용은 0만). 위반=해당 셀 인라인 에러+저장 보류(기존 검증 UX 동형 §3.10). 비결정 컬럼순서·무음 제외 소멸.

## 5. P2 — 고급 단축키 + 검증·a11y 3건

### 5.1 undo/redo (I-4) — 드래프트 스냅샷 스택

- **방식**: EditGrid 드래프트 `rows` 배열 **불변 스냅샷 스택**(커맨드/역연산 기각 — §3.2 단순). 변이 1동작=1스냅샷 push: 셀 커밋·boolean 토글·붙여넣기·범위 비우기(Delete/cmd+X)·행 추가/복제/삭제·행 재정렬·fill.
- Cmd+Z=undo · Cmd+Shift+Z=redo. 깊이 상수 `UNDO_DEPTH=50`(외부 제약 아닌 튜닝값이지만 화면 상수 — defs 아닌 EditGrid 한 곳). 편집 모드 중 Cmd+Z=네이티브(입력칸 텍스트 undo). 저장 성공=스택 초기화. 에러맵·dirty 는 rows 에서 재파생(스냅샷에 동반).
- fill: Ctrl/Cmd+D(범위 첫 행 값을 아래로)·Ctrl/Cmd+R(첫 열 값을 오른쪽으로) — 기존 paste 경로 재사용(타입 강제·잠금 스킵).
- 행 insert: Cmd+Enter=활성 행 아래 새 드래프트 행(allowAdd 탭만·파생 탭=기존 §7.6 토스트).

### 5.2 검증·안내 (I-7·I-8·I-9)

- **I-7**: range/dateRange 검색에서 gte>lte 또는 숫자 아님 → 그 칸 인라인 에러(무엇이·왜·어떻게 §7.6, messages 단일 출처)+에러 동안 조회 차단. 현행 "무음 빈결과" 제거.
- **I-8**: 빌더 조회셋업에서 `variant="{widget}:{set}"` 의 set 이 option-sets 레지스트리에 미등록이면 그 셀 인라인 경고(비차단 warn — ADR 0027 후속 ⑧ 동형, 판정은 option-sets 한 곳). 런타임 "준비 중" 死박스 사전 차단.
- **I-9**: multiSelect/range 그룹 위젯=`role="group"`+`aria-labelledby` 로 라벨 연결(label htmlFor 가 div 를 가리키는 끊김 정리, 첫 입력 id 유지).

## 6. 성공 기준 (각 슬라이스 헤드리스 Playwright 게이트 — 작성·실행 후 삭제)

- **P0**: select 팝업이 셀/트리거에 앵커 고정(스크롤·재오픈에도 점프 0)·완전 불투명 / 체크박스 radius+primary 체크 computed 실측 / 달력 한국어(년/월 표기·요일 일~토) / 편집 첫 클릭=선택만·재클릭/Enter=진입+피커 자동 open(§7.5 불변 실측) / 헤더 hover grip+cursor-grab / 회귀 0 목록 전부.
- **P1**: 단축키 5종 실키 이벤트 실측(cmd+A 전체·Tab 래핑·Home/End·Ctrl+화살표 에지·cmd+X 복사+비움+잠금 스킵) / 범위초과 page URL→마지막 페이지 자동 정정·"결과 없음" 미출현 / 빌더 rank 중복·음수→셀 에러+저장 보류.
- **P2**: undo/redo 시나리오(커밋·붙여넣기·삭제·재정렬 각 1회→cmd+Z 역순 원복→redo 재적용·깊이 한도) / fill D/R / 행 insert / I-7 에러 문구+조회 차단 / I-8 셀 경고 / I-9 aria 연결 실측.
- 공통: web tsc 0·`npm run build` 실산출(`.next/BUILD_ID`)·백엔드 `src/` diff 0(I-5 프론트 정정 채택 시)·콘솔 에러 0·종료 시 재시드 원복.

## 7. 리스크

- radix Select 빈 value 금지 → 센티널 상수로 설계 단계에서 해소(§3.2).
- RDP v9+Tailwind v4 스타일 통합 — shadcn calendar 표준 채택으로 완화, P0 게이트가 실측.
- Tab 셀 이동의 키보드 트랩 — "선택 없으면 네이티브 통과+Esc 해제" 경로로 완화(§4.1).
- 번들 증가(RDP) — 측정 후 필요 시에만 분리 로딩(YAGNI, 지금 안 함).
- 스냅샷 undo 메모리 — 빌더 드래프트는 수십 행이라 무시 가능, `UNDO_DEPTH` 상한이 안전망.

## 8. 다음 단계

`/next` 3회: **P0**(의존+ui 4종+defs 전환+I-2) → **P1**(단축키+I-5/I-6) → **P2**(undo 등+I-7~9). 각 슬라이스 끝 WRITE-BACK(PROGRESS·STATUS 이슈 ✅·OVERVIEW)+커밋·push.
