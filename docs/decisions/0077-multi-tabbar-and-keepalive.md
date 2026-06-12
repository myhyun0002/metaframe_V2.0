# 0077 — 다중 탭바(chrome) + Next App Router keep-alive 전략

> 상태: 채택(설계·코드 0·★React 캐시 전략은 구현 슬라이스 s5 착수 시 실측 스파이크로 고정) · 날짜: 2026-06-13
> 스펙: [2026-06-13 vben UI/UX 이식](../specs/2026-06-13-vben-uiux-port.md) §1.3·§3(s5)·§6

## 맥락

vben은 chrome 스타일 다중 탭바(스펙 §1.3 실측)를 가진다 — 38px·gap 7px·드래그 정렬(SortableJS)·9개 우클릭 컨텍스트 메뉴·휠 스크롤·고정(affix)탭·그리고 **Vue `<KeepAlive>` 기반 탭 페이지 상태 캐시**(cachedTabs:Set·cachedRoutes:Map(markRaw VNode)·excludeCachedTabs). 현 metaframe엔 탭바가 없다.

**최대 리스크**: metaframe은 Next App Router다. Vue `<KeepAlive>`의 등가물이 React/Next에 없다 — 라우트 전환 시 컴포넌트가 언마운트되어 페이지 상태(스크롤·폼 입력·그리드 상태)가 사라진다. vben의 keep-alive를 "동작 동일"로 옮기려면 React 전략을 실측해야 한다(메모 [[design-verify-spike]] — 추측 금지).

## 결정

### 1. 탭바 시각·인터랙션 = vben 그대로 (s5)
- chrome 스타일(곡선 코너 SVG 7×7·title radius 5px·`-mr-3` 겹침·`--gap 7px`·높이 38px·아이콘 16/닫기 12/핀 14px)·brisk/card/plain은 후순위(기본 chrome).
- 탭 내용: 아이콘+제목(active=text-primary)+닫기 X/핀. 고정탭=항상 앞·닫기 불가(`meta.affixTab`+order).
- 9 컨텍스트 메뉴: close·affix·maximize·reload·open-in-new-window·close-left·close-right·close-other·close-all(각 disabled 조건 vben 동형).
- 휠 스크롤(`scrollBy left: deltaY*3`)·overflow 시 좌우 chevron·우측 툴바(more·refresh·screen).
- 드래그 정렬: **@dnd-kit 또는 sortablejs** — s5 스파이크로 선택(React 친화·고정/비고정 섞임 차단). 의존성 1 추가(§3.20·s5 ADR 보강).

### 2. 탭 스토어 = React 컨텍스트/store (s5)
- tabs 배열(path·title·icon·affix·affixOrder·closable)·액션(addTab·closeTab·closeLeft/Right/Other/All·pin/unpin/toggle·sortTabs·refresh·setTabTitle). 영속 = sessionStorage(tabs+visitHistory). 프리퍼런스 스토어(0076)와 동일 패턴.

### 3. keep-alive React 전략 = 구현 시 스파이크로 고정 (s5·★핵심 미결)
구현 착수 시 다음 후보를 실측 스파이크(it/데모)로 비교해 **단일 최종 경로**를 ADR 보강에 고정한다(지금 추측 확정 금지):
- **(A) 라우트 컴포넌트 상시 마운트 + CSS display 토글**: 열린 탭 전부 마운트 유지·비활성 탭 `display:none`. Vue keep-alive에 가장 가까움(상태·DOM·스크롤 보존). 비용=메모리·동시 마운트.
- **(B) 상태 외부화(스토어) + 언마운트 허용**: 페이지 상태를 store/URL에 올려 재마운트 시 복원. React스럽지만 스크롤·비제어 입력 보존이 약함.
- **(C) 하이브리드**: 그리드 등 무거운 화면만 (A)·나머지 (B). 그리드 스크롤 보존(0067)과 정합.
- 판정 기준: 동작 동일(상태 보존)·Next App Router 정합·메모리·기존 화면 엔진/그리드 충돌 0.

## 死메타 금지
탭 추가/닫기/정렬/고정/캐시가 **실제로 동작**해야 한다(껍데기 탭바 금지). keep-alive는 실제로 상태가 보존되는지 데모 시각 검증.

## 공개 계약(§8.3)
탭바·탭 스토어는 `@metaframe/web` **순수 추가(additive·비파괴)** — 소비측 0 변경, opt-in(셸이 탭바를 장착할 때만). 새 능력으로 L2 통보 묶음(0076~0079) 합류.

## 기각
- **keep-alive 전략을 지금 확정**: React 캐시는 실측 없이는 환각 위험(메모리·언마운트 타이밍). 스파이크 후 고정이 비협상([[design-verify-spike]]).
- **탭바 없이 브레드크럼만**: vben UI/UX 동형 이식 요구 미충족(탭바는 vben 정체성 요소).
- **react-router 도입**: Next App Router 토대 교체는 과대(§3.9). App Router 위에서 푼다.
