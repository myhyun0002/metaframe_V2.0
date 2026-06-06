# 0029 — 그리드 표준능력 baseline(v1): 위젯 네이티브→shadcn 전환 + 단축키·정합 3슬라이스

> 상태: **구현 완료** (2026-06-05 — 11 사이클·P0+P1+P2·코디네이터 무한 루프·사이클마다 fresh agent+독립검증·전부 green·main clean. 상세 STATUS 변경로그·PROGRESS·각 커밋) · 스펙: [2026-06-04-grid-baseline-and-shadcn-widgets.md](../specs/2026-06-04-grid-baseline-and-shadcn-widgets.md)
> 출발점: [STATUS 이슈 원장](../STATUS.md) I-1~I-9 · 선행: ADR 0025~0028(그리드 프레임워크)

## 1. 맥락 — 무엇이 문제인가

ADR 0028 로 필드 타입 레지스트리(`defs.tsx` 단일 출처)가 완성됐지만, 레지스트리가 등록하는 **위젯 구현이 전부 네이티브 DOM**(`<select>`·`<input type=checkbox|date>`)이다. 그 결과 사용자 보고 3건이 한 뿌리에서 나온다: ① select 드롭다운 위치점프(macOS 네이티브 팝업은 앵커 제어 불가) ② 체크박스 각짐(디자인 토큰 미적용) ③ US식 달력(네이티브 date picker 는 locale 제어 불가). 더해 헤더 드래그 재정렬은 작동하나 시각 단서 0(발견성), 표준 그리드 단축키 미구현, 코디네이터 발견 정합 결함 5건(I-5~I-9)이 원장에 쌓였다.

## 2. 결정 ① — 위젯 전환은 shadcn(radix), select 는 radix-select (콤보박스 기각)

- **shadcn Select(radix-select)·Checkbox(radix-checkbox)·Calendar(react-day-picker v9)+Popover** 채택. 신규 의존 4종(`@radix-ui/react-select`·`react-checkbox`·`react-popover`·`react-day-picker`), `components/ui/` 에 4파일 흡수·소유(ADR 0018 방식). date-fns 직접 의존 0 — RDP v9 `react-day-picker/locale` ko 재export.
- **select/combo 택1: radix-select** — 지금 옵션은 전부 짧은 정적 세트(option-sets)라 검색칸 불필요. radix-select 가 앵커 고정·키보드·select 시맨틱 표준이고 코드 최소. **cmdk+Popover 콤보박스 단일 패턴 기각**: 짧은 리스트에 검색 UI 과함·시맨틱 손수 구현·코드량 큼. 콤보박스는 ADR 0022 Phase 4 동적 lookup(ref_*, 검색 필요한 긴 리스트) 때 도입해 둘이 공존(짧은=Select·검색=Combobox).
- **전환 위치는 `defs.tsx` 한 곳**(+공용 `components/ui/`) — 레지스트리 단일 출처·소비자 화면 코드 0·타입 분기 grep 0 불변. radix item 빈 value 금지는 '전체'=센티널 상수 1곳으로 해소.
- 달력=한국어(ko locale·년/월 드롭다운), 값 계약(ISO `YYYY-MM-DD`·URL 2키·서버 epoch extract) 전부 불변.

## 3. 결정 ② — 단축키 baseline=P1 전부, undo=P2 스냅샷 스택

- **baseline 필수(P1)**: Cmd+A 전체선택·Tab/Shift+Tab 셀 이동·Home/End·Ctrl+화살표 에지 점프(+Shift 확장)·Cmd+X(EditGrid=복사+비우기). 전부 `use-range-selection.ts` 훅 additive 확장 — 읽기/편집 공통 상속.
- **Tab 셀 이동은 ADR 0027 "표시 모드 Tab=네이티브" 를 supersede** — 엑셀 동형이 우선. 트랩 방지: 선택 없으면 네이티브 통과·Esc=해제 후 이탈.
- **undo/redo(Cmd+Z)=P2, 방식=드래프트 rows 불변 스냅샷 스택**(변이 1동작=1push·깊이 50·저장 성공 시 초기화·편집 모드 중=네이티브). **커맨드/역연산 패턴 기각** — 빌더 드래프트는 수십 행이라 스냅샷 비용 무시 가능, 단순(§3.2)이 이긴다. fill(Ctrl+D/R)·행 insert(Cmd+Enter)도 P2.

## 4. 결정 ③ — 신규 발견 수정 배치: I-5·I-6=P1, I-7~9=P2

- **I-5(페이지 clamp 불일치→가짜 "결과 없음", high)·I-6(빌더 rank 중복/음수 무검증, med)** 는 데이터 정합 — P1. I-5=표시·fetch 동일 clamp(초과 page→마지막 페이지 자동 정정), I-6=저장 전 검증(음수 금지·>0 중복 금지, 셀 인라인 에러).
- **I-7(range gte≤lte·NaN §7.6 안내)·I-8(variant 옵션셋 미등록 빌더 경고)·I-9(검색 그룹 위젯 aria 라벨)** 은 low — P2. 원장 심각도와 일치.

## 5. 결정 ④ — 3슬라이스 P0→P1→P2, 각각 별도 /next

**P0**(위젯 shadcn+헤더 드래그 단서 — 사용자 보고 결함 즉시 해소) → **P1**(핵심 단축키+I-5/I-6) → **P2**(undo 등 고급+I-7~9). 슬라이스마다 단계별 커밋·헤드리스 Playwright 게이트·회귀 0(정렬·검색·페이저·리사이즈·복붙·진입/커밋·빌더 CRUD·전 화면·콘솔 0) 확인 후 push — 변경 안전성(§3.9) 단계 분리. P0+P1 압축안 기각(변경 면적 과대).

## 6. 범위 밖 (불변)

동적 lookup·save_url 도메인 행 쓰기·master-detail=ADR 0022 Phase 4 / 내보내기 트랙(I-10~12)·버튼 死 config(I-12)=별도 / 가상화·서버 페이지 넘는 단축키 범위(현재 페이지 행만).

## 7. 트레이드오프

- 의존 4종 추가(번들 증가, 특히 RDP) ↔ 네이티브 위젯의 OS 종속 결함 3종 영구 해소+토큰 일관(§7.3). 분리 로딩은 측정 후(YAGNI).
- Tab 셀 이동은 a11y 표준(grid 패턴=화살표 이동·Tab 이탈)과 어긋남 ↔ 엑셀 동형이 이 제품 사용자 모델 — 통과 경로로 완화.
- 스냅샷 undo 는 큰 그리드에서 비효율 ↔ 현 드래프트 규모(수십 행)에선 무관, 깊이 상한이 안전망. 필요해지면 그때 교체.

## 8. 구현 결과

(구현 `/next` 가 기록)
