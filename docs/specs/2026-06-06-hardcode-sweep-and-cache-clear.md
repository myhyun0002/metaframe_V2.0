# 스펙 — 하드코딩 잔재 일소(버튼 action/style·아이콘·템플릿 공통코드화) + 캐시 초기화 + 자식 조회셋업 4탭 동형 [L1]

> 2026-06-06 · 구현 완료(한 사이클) · ADR: [0022 개정 2](../decisions/0022-metadata-driven-platform-enhancement.md) · [0023 개정](../decisions/0023-terminology-registry.md) · [0036 개정 2](../decisions/0036-master-detail-engine.md)

## 원칙

**선택지 목록·표시 라벨 = DB 공통코드 / 실제 동작·렌더·컴포넌트 매핑 = 코드.** 코드는 구현 게이트 — 동작/구현 없는 선택지는 빌더에서 제외(hasHandler·template-registry 키·STYLE_VARIANT 폴백).

## A. 하드코딩 잔재 일소

1. **BUTTON_ACTION** 코드그룹 신설(add·delete·save·refresh·export·cache-clear·custom) — 빌더 action 드롭다운=DB 열거 × hasHandler 게이트. messages actionLabels 삭제·action union→string 완화(백/프론트).
2. **BUTTON_STYLE** 코드그룹(primary·default·danger) — 빌더 드롭다운=DB. STYLE_VARIANT(코드값→shadcn variant)는 코드 유지(미지정 키=중립 폴백).
3. **ICON** 코드그룹(name=lucide 키 14종·description=한국어) + `icon-combo` 필드 타입(옵션마다 lucide 미리보기+라벨) + 폼용 `IconCombo`(form-kit). 렌더=`DynamicIcon`(정적 매핑→lucide 전체 지연 로드 kebab→Pascal 해석) — **새 아이콘=ICON 행 추가만으로 선택·표시**. 미등록 키=셸 기본 아이콘·버튼/콤보 생략·셀 원시값+title. 소비처(사이드바·⌘K·버튼 바) 전부 DynamicIcon 으로 통일·iconFor/iconKeys 제거.
4. **SCREEN_TEMPLATE** 코드그룹(grid) — 메뉴 폼 템플릿 드롭다운=DB × BUILTIN_TEMPLATES(레지스트리 키) 게이트. **menuType 은 공통코드화 안 함(사용자 확정)** — 구조 enum(셋째 값이 데이터만으로 동작 불가).
5. **자식 조회셋업** 서브탭 신설 — 자식 셋업이 상위와 4탭 동형(자식 컬럼셋업·자식 조회셋업·자식 그리드셋업·자식 버튼셋업). ColumnSetup search 모드 detail 스코프 재사용(신규 컴포넌트 0).

## B. 캐시 초기화

- 백엔드: `ManagePlatformUseCase.clearCaches()`(메뉴/화면·용어·공통코드 캐시 전부 — 기존 invalidate 재사용·§3.5) + `POST /platform/cache/clear`(PlatformCacheController).
- 프론트: buttons.ts `cache-clear` 핸들러(POST→screen.refresh+토스트)·`ButtonContext.grid` 옵셔널화(그리드 없는 화면의 화면 버튼 — 그리드 액션은 ACTION_UI 게이트가 닫음)·`/settings/menus` 헤더에 menu_buttons 메타 버튼 바(시드 cacheClear 행·하드코딩 0).
- 용도: DBeaver 등 DB 직접 변경을 재기동 없이 화면에 반영.

## 검증(전부 green)

백엔드 tsc·lint 0 / unit 239(+1: clearCaches) / it 55(+1: DB 직접 UPDATE→clearCaches→반영) / build dist 실산출 / depcruise 0. 웹 tsc 0·node 10. 재시드 2회 멱등(코드그룹 12·스키마 변경 0). 헤드리스 54체크: ①회귀(6라우트 200·⚠0·콘솔0) ②action/style/icon/template 드롭다운=DB 한국어·custom 게이트 ③icon-combo 미리보기 15옵션 ④캐시 초기화(psql UPDATE→옛값→버튼→새값→원복) ⑤동적 아이콘(ICON rocket psql 추가→캐시 초기화→콤보 노출(svg)→선택·저장→사이드바 lucide-rocket→원복) ⑥자식 4탭+조회셋업 ⑦자식 검색 실동작(코드값 like→1행) ⑧자기참조(/settings/codes 에서 BUTTON_STYLE ghost 추가→빌더 드롭다운 '고스트' 노출→정리) ⑨/demo 4분면·export 실다운로드.
