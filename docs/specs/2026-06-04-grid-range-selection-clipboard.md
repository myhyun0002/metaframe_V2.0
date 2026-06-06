# 스펙 — 그리드 엑셀형 셀 범위 선택 + 클립보드 복사/붙여넣기 (모든 그리드 공통)

- 날짜: 2026-06-04 · 단계: 1 (어드민 플랫폼 공통 기능)
- 결정 근거: [ADR 0026](../decisions/0026-grid-range-selection-clipboard.md) · 토대: [ADR 0025(GridShell·EditGrid)](../decisions/0025-builder-edit-grid-redesign.md)
- 변경 범위: **전부 `web/` — 백엔드 `src/`·admin-api·데이터 모델 변경 0**

## 1. 목적

모든 그리드에 엑셀형 기본기를 공통 레이어 한 곳으로 넣는다(§3.5):

- **읽기 그리드**(/brands·/demo 등 DataGrid): 마우스 드래그 셀 사각 범위 선택 → Cmd/Ctrl+C → **TSV 복사**(엑셀·시트에 그대로 붙음).
- **편집 그리드**(빌더 셋업 탭 EditGrid): 위 + **엑셀/시트 TSV 붙여넣기**(Cmd/Ctrl+V) — 활성 셀부터 채우고 **행이 모자라면 자동 추가**.

## 2. 범위

**포함**: 범위 선택(드래그·Shift+클릭·Shift+화살표)·TSV 복사(읽기+편집)·TSV 붙여넣기(편집만, 행 자동추가·타입 강제)·드래그 중 자동 스크롤·선택 표시(토큰)·토스트 피드백·메시지 단일출처.

**제외(YAGNI·ADR 0026 기각안)**: 그리드 라이브러리 교체, 엑셀식 클릭=선택 모드, 읽기 그리드 붙여넣기, undo 스택, text/html 클립보드, 가상화, 행/열 헤더 통째 선택, 채우기 핸들(fill handle).

## 3. 공통 레이어 (신설 위치·책임)

| 파일 | 종류 | 책임 |
|------|------|------|
| `web/lib/grid/clipboard.ts` (신설) | 순수 함수 | `toTsv(cells: string[][])`·`parseTsv(text): string[][]`(엑셀 호환 이스케이프·말미 빈 행 제거)·`rawCellValue(value): string`(원시 값 추출 — CSV 내보내기 `buttons.ts` 와 공유, 같은 규칙 한 곳) |
| `web/components/data-grid/use-range-selection.ts` (신설) | client 훅 | 선택 상태 `{anchor:{row,col}, focus:{row,col}} \| null`·드래그(임계 옵션)·Shift+클릭/화살표 확장·Esc 해제·에지 자동 스크롤·`onCopy` 배선·행 집합 변경 시 해제. DataGrid·EditGrid 공용 |
| `web/components/data-grid/grid-shell.tsx` (additive) | 기존 확장 | optional props: `onCellMouseDown(rowIdx,colIdx,e)`·`onCellMouseEnter(rowIdx,colIdx)`·`cellState(rowIdx,colIdx): 'selected'\|'active'\|null`(td 클래스). **미전달 시 현행 DOM·동작 그대로** |

배선 측: `data-grid.tsx`(선택+복사), `edit-grid.tsx`(선택+복사+붙여넣기). 문구는 `messages.grid.clipboard.*` 단일출처(§7.1).

## 4. 동작 — 읽기 그리드 (DataGrid)

- 셀(td) mousedown=선택 시작(네이티브 텍스트 선택 억제), 클릭=1×1 범위, 드래그=사각 확장, Shift+클릭=앵커에서 확장, Shift+화살표=키보드 확장, Esc=해제.
- Cmd/Ctrl+C(컨테이너 포커스) → 선택 범위를 **원시 값 TSV** 로 클립보드에. 토스트 `N개 셀을 복사했어요`.
- 헤더(정렬 버튼·리사이즈 핸들)는 th — 본문 td 만 배선하므로 무충돌. link 셀 클릭=이동 유지.
- 페이지/정렬/검색 변경으로 rows 가 바뀌면 선택 해제. 붙여넣기 없음.

## 5. 동작 — 편집 그리드 (EditGrid)

- **클릭(이동<4px) = 현행 그대로** input 포커스·캐럿(클릭 즉시 편집 회귀 0). **드래그(≥4px) = 범위선택**(포커스 해제). **편집 중(포커스된) 셀 안 드래그 = 네이티브 텍스트 선택 유지**.
- 복사: 범위 활성 시 Cmd/Ctrl+C → 셀 현재 드래프트 값 TSV(checkbox=`true`/`false`). input 포커스 중(범위 없음)엔 네이티브.
- **붙여넣기(Cmd/Ctrl+V)**:
  - 앵커 = 포커스 셀 또는 범위 좌상단. 없으면 가로채지 않음.
  - 단일 값(탭·줄바꿈 없음) = 네이티브 input 붙여넣기(가로채지 않음).
  - TSV: 앵커부터 아래·오른쪽으로 채움. 열 매핑=편집 컬럼 순(선택 체크박스 열 제외)·초과 열 버림.
  - **타입 강제**: text/number=문자열 그대로(저장 시 검증) · checkbox=`true/1/y/예`→true · select=value→label 매칭, 불일치 셀 건너뜀+카운트.
  - **잠금 셀**(저장 행 name 등) 건너뜀. 신규 행 name 은 채워짐(엑셀 명세 통째 부어넣기 성립).
  - **행 자동 추가**: `allowAdd`+`newRow` 탭(마스터 컬럼셋업·버튼셋업)만 `newRow()` 기본값으로 추가, 1회 한도 `PASTE_MAX_ROWS=200`(이름 붙은 상수). 파생 탭(조회/그리드셋업)=남은 행까지만+§7.6 토스트("이 탭은 행을 추가할 수 없어요. 새 컬럼은 컬럼셋업에서").
  - 붙여넣은 행/셀 = **드래프트** — 저장 시 기존 일괄 검증(중복·패턴)→보류/유효 분류→per-row CRUD(ADR 0025 ⑤ 그대로). 서버 직접 호출 0.
  - 토스트 요약: `N행 × M열 붙여넣음(행 K개 추가)` + 건너뜀 사유 카운트(된 것·안 된 것 구분).
- 행 추가/삭제/복제/저장으로 행 집합이 바뀌면 선택 해제.

## 5.5 편집 가능 범위·readonly 판정 (일반 원칙 — ADR 0026 ⑧)

- **셀=기본 편집 가능, readonly=opt-out**: readonly 인 경우는 ① 컬럼 readonly 지정(현재는 `lockWhenSaved` 키 잠금이 유일) OR ② 그리드에 **쓰기 계약**(save_url + 백엔드 쓰기 API)이 없음(→그리드 전체 자동 readonly) 둘뿐.
- **복사는 전부, 편집은 쓰기계약 그리드만**: 범위선택+복사는 readonly 여부 무관 모든 그리드(프론트 전용). 편집·행 추가·붙여넣기의 영속은 쓰기 계약이 있을 때만 — 저장할 곳 없는데 편집되는 척 금지(§7.6).
- **현 매핑**: /brands(계산된 추천 읽기모델)·/demo=save_url 없음→readonly(복사만, §4). 빌더 셋업 탭=admin-api 쓰기계약→기본 편집(§5, name 만 lockWhenSaved). 미래 CRUD 화면=save_url 주는 순간 같은 공통 그리드로 편집·붙여넣기 자동 상속.
- **per-컬럼 readonly 메타 필드 신설 안 함**(YAGNI·백엔드 0) — 필요해지면 별도 결정. 데이터 화면 편집화(쓰기 계약 수립)=ADR 0022 Phase 4 별개.

## 6. TSV 규칙 (엑셀 호환 — clipboard.ts 한 곳)

- **직렬화**: 셀 `\t`·행 `\r\n`. 탭/줄바꿈/`"` 포함 셀은 `"` 감싸기+내부 `""`. 헤더 행 미포함(엑셀 범위 복사 동형). 값=원시(`String(value)`·null='')— 천단위 포맷·예/아니오 금지(CSV 내보내기와 같은 규칙·함수 공유 §3.10).
- **파싱**: `\r\n|\n` 행·`\t` 셀 분리, 따옴표 셀(내장 줄바꿈·`""`) 해석, 말미 빈 행 1개 제거.

## 7. 상태·피드백·접근성 (§7.5·§7.6)

- 선택 표시 = 배경(primary 계열 토큰 옅게) + 활성 셀 링(색+테두리 이중, 색만 금지). 임의 hex 금지.
- 복사/붙여넣기 = 토스트(보이지 않는 동작의 즉각 피드백). 부분 건너뜀은 사유+다음 행동 포함(§7.6), 침묵 금지.
- 키보드 대안: 클릭→Shift+화살표→Cmd+C (마우스 없이 가능). Esc 해제. 컨테이너 포커스 가능(읽기 tabIndex=0·편집 -1).
- 드래그 중에만 user-select 억제(평시 무영향)·에지 자동 스크롤.
- 3상태: 기존 그리드 3상태 그대로(이 기능은 상태 추가 없음 — 빈/로딩/에러 화면에선 선택할 셀이 없을 뿐).

## 8. 성공 기준 (게이트 — 실 브라우저 Playwright :3001, `gate-grid-clipboard.mjs`)

정적: web `tsc` 0 · `npm run build`(`.next/BUILD_ID` 실산출) · 백엔드 `src/` diff 0.

실측(클립보드 권한 부여한 컨텍스트):

1. **읽기 드래그 범위선택**: /brands 셀 (0,0)→(2,1) 드래그 → 6셀 하이라이트(클래스 검증).
2. **읽기 복사**: Cmd/Ctrl+C → 클립보드 텍스트 = 탭·`\r\n` 구분 TSV·원시 값(천단위 콤마 없음)·헤더 미포함.
3. **편집 클릭 즉시 편집 회귀 0**: 빌더 컬럼셋업 셀 클릭 → input 포커스·캐럿(드래그 아님).
4. **편집 범위선택+복사**: 셀 드래그(≥4px) → 범위 하이라이트 → 복사 → TSV.
5. **엑셀 TSV 붙여넣기+행 자동추가**: 기존 행 수보다 2행 많은 TSV 를 클립보드에 넣고 마스터 첫 셀에서 Cmd/Ctrl+V → 셀 채움+**행 2개 자동 추가**(드래프트) → [저장] → 서버 반영(fetchScreenMeta 행 수 증가) → 게이트 정리(DELETE).
6. **단일 값 붙여넣기**: input 포커스에 단일 텍스트 붙여넣기 → 네이티브(그 칸만).
7. **타입 강제·잠금·파생**: checkbox 열에 `true`/`예`→체크, select 불일치 값→건너뜀 카운트 토스트, 저장된 행 name 셀 미변경, 조회셋업(파생)에 초과 행 TSV→행 추가 안 됨+§7.6 토스트.
8. **읽기 회귀 0**: /brands·/demo 정렬 클릭→URL·검색·페이저·헤더 리사이즈·내보내기 CSV·sticky/내부 스크롤 현행 동작. /overview(커스텀) 무영향. page/console 에러 0.

## 9. 리스크

- **브라우저 클립보드 권한**: copy/paste 이벤트(`clipboardData`) 기반이라 사용자 제스처(Cmd+C/V) 안에서 동작 — 권한 팝업 없음. Playwright 는 권한 부여로 실측.
- **드래그 임계 체감**: 4px 가 어색하면 상수 하나로 조정(이름 붙은 상수).
- **input 위 mousedown 후 드래그 전환**: 포커스가 잠깐 갔다 해제되는 깜빡임 가능 — 게이트 3·4로 실측, 어색하면 td 캡처 단계에서 조정.
- **대량 붙여넣기**: `PASTE_MAX_ROWS=200` 으로 폭주 차단(초과분 토스트 안내).

## 10. 단일 구현 계획 (슬라이스 쪼개지 않음 — 다음 `/next` 1회)

1. `web/lib/grid/clipboard.ts` 신설(TSV 직렬화/파싱·원시 값 추출) + `buttons.ts` CSV 내보내기가 같은 추출 함수를 쓰도록 공유화(동작 동일).
2. `grid-shell.tsx` additive props(셀 마우스 배선·cellState 클래스) — 미전달 경로 무변경.
3. `use-range-selection.ts` 훅(상태·드래그 임계·Shift 확장·Esc·자동 스크롤·copy 배선·행 변경 해제).
4. `data-grid.tsx` 배선(읽기: 선택+복사+토스트).
5. `edit-grid.tsx` 배선(편집: 임계 분리 선택+복사+붙여넣기 — 열 매핑·타입 강제·잠금 스킵·행 자동추가·토스트).
6. `messages.ts` `grid.clipboard.*` 문구 추가(§7.1 단일출처).
7. 정적 게이트(tsc·build) → 실 브라우저 게이트 `gate-grid-clipboard.mjs` §8 전 항목 → 게이트 데이터 정리(재시드/DELETE).
8. WRITE-BACK: PROGRESS 추가·OVERVIEW 상태 갱신·커밋·main push.

## 11. 다음 단계

이 기능 뒤 백로그 복귀: ADR 0022 Phase 4(룩업 ref_*·공통코드 select·master-detail·행 쓰기 `save_url`). 클립보드 확장 후보(필요 실증 시): text/html 동시 기록·채우기 핸들·Cmd/Ctrl+A 전체 선택.
