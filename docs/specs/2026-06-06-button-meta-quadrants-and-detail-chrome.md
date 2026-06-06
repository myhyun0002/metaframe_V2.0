# 버튼 전면 메타화 + 4분면 배치 + detail 동형 크롬 [L1] (2026-06-06 · 구현 완료)

> ADR: [0022 개정 1](../decisions/0022-metadata-driven-platform-enhancement.md)(버튼)·[0036 개정 1](../decisions/0036-master-detail-engine.md)(detail 동형). 한 사이클로 구현·검증 완료.

## 목표 (사용자 확정)

1. **그리드 레벨 버튼 전부 menu_buttons 메타** — add·delete·save·export·refresh 핸들러를 그리드 동작에 연결, DraftGrid 내장 버튼(allowAdd/allowDelete·자동 저장버튼) 제거. 메타 0 = 버튼 0(행추가 막힌 읽기 전용 그리드가 DB 로 표현).
2. **위치 = 4분면**(top-left·top-right·bottom-left·bottom-right, 같은 위치 rank 순) — 코드그룹 BUTTON_POSITION 신설. `target`('toolbar'|'row') 폐기 — **'row' 제거(사용자 확정)**: 죽은 설정값, 실수요 시 별도 차원으로 재설계.
3. **detail = master 완전 동형** — DetailGridSection 이 공용 크롬(GridChrome)을 재사용(검색폼·정렬·페이저·버튼·4분면). 자식 검색·정렬·페이징 = **클라이언트 쿼리(사용자 확정·백엔드 의미 동형)**. section.buttons 흐름 복구.
4. 기존 화면 시드(brands·demo·codes·test) 새 체계로 이전 — 기존 보이던 버튼 회귀 0.

## 구현 형상

- **백엔드**: `ButtonPosition` 4값 union(`ButtonTarget` 폐기)·`menu_buttons.position`·`menu_detail_buttons` + `action/position/rank`(마스터 동형)·screen 메타 상세 버튼도 rank 정렬·BUTTON_POSITION 코드그룹+전 화면 버튼 시드(`GRID_BUTTONS` 묶음: add/delete=top-left·save=top-right·export=bottom-right)·codes 자식 컬럼 검색 설정(name·description like).
- **웹 버튼 체계**(`web/lib/grid/buttons.ts`): 핸들러 레지스트리(add/delete/duplicate/save/refresh/export — GridApi=그리드 내부 동작·ScreenApi=크롬 주입) + `ACTION_UI` 노출/비활성/로딩 룩업(분기 0) + `toGridButtons`(메타 정규화) + `draftGridButtons`(손수 화면 코드 스펙). 4분면 바 = `grid-action-bar.tsx`(저장 옆 "변경 N건").
- **DraftGrid**: allow* props 폐기 → buttons 의 action 유무에서 파생. 내장 툴바 제거 → 상/하단 GridActionBar + footer 슬롯(페이저).
- **GridChrome**(`grid-chrome.tsx`, server-grid-controls 에서 추출): 쿼리 상태(query/setQuery/isPending)·데이터 동작(fetchAllRows/refresh/persistColumnRank)을 주입받는 공용 크롬. `ServerGridControls` = nuqs/URL+RSC 어댑터(마스터), `DetailGridSection` = 로컬 상태+`client-query.ts` 순수 함수(자식·node 테스트 5).
- **빌더**: 버튼셋업 위치 드롭다운 = BUTTON_POSITION DB 코드(A2 패턴·`CODE_GROUP.buttonPosition`)·detail 버튼 그리드 = 마스터 동형+logic·빌더 셋업 그리드 버튼 = draftGridButtons.

## 검증 (전부 green)

- 백엔드: lint 0·unit 238·it 54·build dist 실산출·depcruise 0(204) / 웹: tsc 0·eslint 0·node 테스트 10(클라 쿼리 5 신규).
- DB: platform 10테이블만 drop→synchronize→seed 2회 멱등(버튼 13+상세 3·중복 0·target 컬럼 0·position 4값 외 0).
- HTTP: /settings/codes·/demo 메타 shape(position 노출·target/domain 누출 0·detail 버튼 action/position/rank·detail 검색 컬럼).
- 헤드리스 49체크: 4분면 위치·rank 순·메타 0=버튼 0(/overview)·행추가 드래프트·**export 실다운로드(export.csv)**·codes 자식 **추가→저장→영속→삭제→저장 왕복**·자식 검색(무매칭 골격 유지)·정렬 토글·save=writeContract 게이트(마스터 선택 후 등장)·빌더 버튼셋업(위치 DB 한국어 드롭다운·**위치 변경→저장→/demo 4분면 반영→원복**)·빌더 5탭 회귀·전 7라우트 200/⚠0/콘솔 0·/brands·/test 버튼 회귀 0.

## 범위 밖

- detail→master 역조회(동반 조회) — 별도 사이클.
- refresh 버튼 시드(핸들러는 연결됨 — 필요 화면에서 메타 행만 추가하면 동작).
