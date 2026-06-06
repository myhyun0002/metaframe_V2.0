# 그리드 셀 편집 모델 통일 — 표시 셀 + 엑셀식 진입 편집 (스펙)

날짜: 2026-06-04 · 근거 결정: [ADR 0027](../decisions/0027-grid-cell-edit-model.md) (supersede: [0026 ③](../decisions/0026-grid-range-selection-clipboard.md)·[0025 항상-input 셀](../decisions/0025-builder-edit-grid-redesign.md)) · 상태: **구현 완료**(2026-06-04 — 실 브라우저 게이트 26/26 PASS, sourceCount 조사=서버 4컬럼·중복 없음으로 종결)

## 1. 목적

편집 그리드(EditGrid·빌더 셋업 탭)의 셀을 **읽기 그리드와 동일한 룩**(값만 표시)으로 바꾸고, 편집은 **셀 진입**(더블클릭/Enter/F2/타이핑 → 그 셀만 input → 커밋 → 표시 복귀)으로 한다 = 엑셀 모델. 항상-input("입력칸 천지")을 폐기한다.

## 2. 범위

**포함**: `web/components/data-grid/edit-grid.tsx`(셀 2상태 렌더·편집 상태·키보드)·`use-range-selection.ts`(화살표 이동·임계 제거·선택 이동 API)·`messages.ts`(잠금 툴팁 문구)·sourceCount 중복 조사(§8).
**제외(변경 0)**: 백엔드 `src/`·admin-api·데이터 모델 / `grid-shell.tsx`·`lib/grid/columns.tsx`(읽기 렌더러)·`clipboard.ts` / 읽기 DataGrid 의 룩·동작(화살표 이동 additive 만) / column-setup·button-setup 의 컬럼 정의·커밋 로직 / 읽기 그리드의 편집화(쓰기계약 없음 — 0026 ⑧).

## 3. 상태 모델 (EditGrid)

```
editing: { pos: CellPos, original: CellValue } | null   // 편집 중인 셀 1개 + 원복용 원본
활성 셀 = useRangeSelection 의 anchor(1×1 선택)          // 별도 커서 상태 없음 (ADR ③)
```

- 진입: `editing` 설정(원본 보관). 커밋: `setCell`(이미 입력마다 반영돼 있으면 종료만)+`editing=null`+이동. 취소(Esc): 원본 복원+`editing=null`.
- 행 집합 변경(추가/삭제/붙여넣기/저장 갱신) 시 `editing=null`(선택 해제 resetKey 와 동일 시점 — 스테일 좌표 방지).
- 컨테이너 `tabIndex=0`(현행 -1 → 변경: 입력칸이 사라져 컨테이너가 키보드 진입점).

## 4. 셀 렌더 — 표시/편집 (editor 별)

| editor | 표시(평시) | 편집(진입 시) | 커밋/취소 |
|--------|-----------|--------------|----------|
| text | 드래프트 문자열 평문(읽기 기본 텍스트 셀과 같은 토큰·타이포) | `<input type=text>` 오토포커스 | Enter/Tab/blur 커밋 · Esc 원복 |
| number | 동일(원시 문자열 — 천단위 포맷 없음, ADR ②) | `<input type=number>` | 동일 |
| select | **옵션 label** 텍스트 | `<select>` 포커스(드롭다운) | change=즉시 커밋+표시 복귀 · Esc 원복 |
| checkbox | 체크박스 그대로(모드 전이 없음 — ADR ④) | (없음) 클릭/Space/Enter=토글 | 토글 즉시 반영 |

- 표시 셀: input 박스·테두리 0 — td 안 평문(정렬은 셸 align). 빈 값=빈 셀.
- **인라인 에러**: 표시 모드=값 destructive 색+에러 한 줄(현행 위치·문구), 편집 모드=input destructive ring+에러 줄(현행). 두 모드 모두 보인다(협상불가).
- **잠금 셀**(lockWhenSaved+serverId): 표시 전용 — 진입 무시, td/스팬 title="저장된 행의 키는 바꿀 수 없어요"(messages 단일출처).
- 레이아웃: td 높이(h-12) 불변 — 편집 진입/복귀 시 행 높이·열 폭이 안 움직인다(input h-9 는 셀 안에 들어옴).

## 5. 키보드 맵 (편집 그리드)

| 키 | 표시 모드(셀 선택 상태) | 편집 모드 |
|----|------------------------|----------|
| 화살표 | 활성 셀 이동(1×1) — 훅 additive | (네이티브 캐럿 이동) |
| Shift+화살표 | 범위 확장(현행) | (네이티브 텍스트 선택) |
| Enter | **편집 진입**(값 유지·전체 선택) · checkbox=토글 · 잠금=무시 | **커밋+아래 이동**(마지막 행=제자리) |
| F2 | 편집 진입(값 유지·전체 선택) | — |
| 문자/숫자 타이핑 | **편집 진입+값 대체**(엑셀 동형) · select=진입(포커스만) · checkbox/잠금=무시 | (네이티브 입력) |
| Space | checkbox=토글 · 그 외=타이핑으로 취급 | (네이티브) |
| Tab | 가로채지 않음(네이티브 — 키보드 트랩 금지) | **커밋+오른쪽**(Shift=왼쪽) |
| Esc | 선택 해제(현행) | **원복+표시 복귀**(셀 선택 유지) |
| Cmd/Ctrl+C | 범위/활성 셀 복사(현행) | (네이티브 복사) |
| Cmd/Ctrl+V | TSV=가로채기·단일 값=무시(현행) | 단일 값=네이티브 · TSV=커밋 후 그 셀 앵커로 적용 |

읽기 그리드: 화살표(Shift 없이)=활성 셀 이동만 추가(같은 훅) — 나머지 현행.

## 6. 마우스 상호작용 (편집 그리드)

- **클릭=셀 선택**(mousedown 즉시 — 읽기와 같은 0-임계 경로, `dragThreshold` 제거). 드래그=범위 확장·Shift+클릭=확장·에지 자동 스크롤(현행 훅).
- **더블클릭=편집 진입**(값 유지·캐럿 끝). 배선은 컨테이너 onDoubleClick → `closest('td[data-row]')` 좌표(GridShell 신규 prop 불요).
- **편집 중인 셀 안** 클릭/드래그=네이티브(캐럿·텍스트 선택 — 현행 activeElement 체크 유지). **편집 중 다른 셀 클릭**=blur 커밋+그 셀 선택.
- checkbox 클릭=토글+셀 선택. 드래그 직후 click 1회 무효화(MOVED_PX)가 드래그-토글/링크 누출 차단(현행 유지).
- 선택열(__sel__) 체크박스·헤더는 선택/편집 대상 아님(현행 colOffset).

## 7. 범위선택·클립보드 결합 (0026 회귀 0)

- 범위선택·Cmd+C 원시 값 TSV·토스트: 현행 그대로(훅·clipboard.ts 변경 없음 — 임계 옵션 제거만).
- 붙여넣기: 앵커=범위 좌상단, 편집 중이면 커밋 후 그 셀. `applyPaste`(타입 강제·잠금 스킵·행 자동추가 `PASTE_MAX_ROWS`·드래프트·토스트 요약) 불변.
- 행 자동추가·일괄 검증·중복 검사·per-row CRUD·보류·부분 실패 격리: 불변(EditGrid 저장 흐름 비변경).

## 8. sourceCount 2회 노출 이상 — 조사 절차 (구현 시작 시)

1. `GET /menus/screen?path=/brands` 실측 → `columns[]` 개수·`name` 중복 여부 확인(값 출력은 메타뿐 — 크레덴셜 무관).
2. **서버 메타에 sourceCount 행이 2개**(유력 가설 — /brands 그리드는 4컬럼인데 마스터 탭만 전체 컬럼[gridRank 0/null 포함]을 보이므로, gridRank 빈 중복 행이 숨어 있을 것): 중복 행 DELETE 로 정리 + **원인 추적**(시드 upsert 잔재·게이트 잔재·빌더 중복 생성 — git/DB 이력으로 판별, 빌더 버그면 수정).
3. **서버 정상·클라 렌더 중복**: `buildRows`/렌더 경로 버그 수정(현 코드는 단순 map 이라 가능성 낮음).
4. 원인·조치를 PROGRESS(필요시 ADR 0027 보강)에 기록. 정리 후 마스터 탭=/brands 컬럼과 정합 확인.

## 9. 구현 계획 (단일 — 슬라이스 쪼개지 않음)

1. **use-range-selection.ts**: `dragThreshold`/`onDragActivate` 옵션·관련 분기 제거(죽은 옵션) · 화살표(Shift 없이)=활성 셀 이동(1×1) 추가 · `select(pos)`(프로그램 선택 이동 — 커밋 후 이동용) 노출.
2. **edit-grid.tsx**: `editing` 상태 + 셀 렌더 2상태(표시 평문/편집 input — §4 표) + 키보드 맵(§5) + 마우스(§6: onCellMouseDown 단순화·컨테이너 onDoubleClick) + 컨테이너 tabIndex=0 + 붙여넣기 앵커 호환 + 잠금 title.
3. **data-grid.tsx**: 훅 옵션 정리 반영(코드 변화 0~수 줄).
4. **messages.ts**: 잠금 툴팁 문구 추가(단일출처).
5. **sourceCount 조사·조치**(§8).
6. **정적 게이트**: web `tsc` 0 · `npm run build`(`.next/BUILD_ID` 실산출 확인 — 가짜 green 금지).
7. **실 브라우저 게이트**(Playwright :3001, `gate-grid-cell-edit.mjs` — 실행 후 삭제, 게이트 데이터는 재시드+DELETE 원복):
   - **룩 통일**: 빌더 컬럼셋업 셀에 input/select 박스 0(체크박스 제외) — 텍스트만. select 셀=label 표시.
   - **진입/커밋/취소**: 더블클릭→input 포커스→수정→Enter=커밋+값 표시 복귀+아래 셀 활성 / Tab=커밋+오른쪽 / Esc=원복 / 타이핑=대체 진입 / F2 진입 / blur 커밋. 커밋 값이 [저장]→서버 반영(현행 흐름).
   - **키보드 이동**: 화살표 활성 셀 이동·Shift+화살표 범위 확장.
   - **checkbox/select/잠금**: 클릭 토글 유지·드래그가 토글 안 함·select change 즉시 커밋·잠금 셀 진입 무시+title.
   - **검증 에러**: 잘못된 값 저장 시도→표시 모드에서 인라인 에러 보임→셀 진입 후 수정→에러 소거.
   - **0026 회귀 0**: 드래그 범위+Cmd+C TSV 실측·엑셀 TSV 붙여넣기→행 자동추가→저장 반영·단일 값 네이티브·타입 강제/잠금/파생 토스트.
   - **빌더 회귀 0**: 추가/복제/삭제/저장·일괄 검증 보류·파생 탭 PATCH-only.
   - **읽기 회귀 0**: /brands 정렬·검색·페이저·리사이즈·내보내기·범위선택+복사·/demo·/overview — page/console 에러 0.
   - **백엔드 회귀 0**: `src/` diff 0.

## 10. 성공 기준

편집 그리드의 평시 룩이 읽기 그리드와 동일(셀=값만)하고, 엑셀 키보드/마우스 문법(클릭=선택·더블클릭/Enter/타이핑=편집·Enter/Tab/blur=커밋·Esc=원복)이 실 브라우저에서 성립하며, §9-7 게이트 전부 PASS + 0026/0025 기능(복붙·행 자동추가·저장·검증) 회귀 0 + 읽기 화면 회귀 0 + 백엔드 변경 0.

## 11. 리스크

- **편집 UX 재학습**: 클릭=즉시 편집에 익숙해진 흐름이 더블클릭으로 바뀜 — 의도된 변경(사용자 결정). 타이핑=즉시 입력이 보상.
- **포커스 경합**: blur 커밋 vs 다른 셀 mousedown 선택의 순서(blur 가 먼저 발화) — 게이트의 "편집 중 다른 셀 클릭" 시나리오로 실측 검증.
- **기존 게이트 무효화**: 0025/0026 게이트의 "클릭→input" 시나리오는 폐기·신규 게이트가 대체(이미 삭제된 일회성 게이트라 파일 충돌 없음).
