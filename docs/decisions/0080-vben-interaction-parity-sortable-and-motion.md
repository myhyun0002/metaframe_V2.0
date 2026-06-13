# 0080 — vben 인터랙션 파리티 (탭 드래그 SortableJS·탭 등장·메뉴 펼침·아이콘 hover)

> 상태: 구현 완료 · 날짜: 2026-06-13
> 스펙: [2026-06-13 vben UI/UX 이식](../specs/2026-06-13-vben-uiux-port.md) · 관련 [ADR 0079 마이크로 인터랙션](0079-micro-interactions-and-animation.md)·[0077 다중 탭바](0077-multi-tabbar-and-keepalive.md)

## 맥락

데모 시각 확인에서 vben 과 metaframe 의 인터랙션 차이가 드러났다 — 대표 증상: **탭을 끌면 vben 은 형제 탭이 실시간으로 비켜나는 라이브 프리뷰가 보이는데, metaframe 은 끄는 동안 가만히 있다가 놓을 때만 이동**한다. vben vs metaframe 인터랙션을 영역별(탭바·사이드바/메뉴·버튼·오버레이·페이지전환) 병렬 감사한 결과, 셸·탭바·메뉴에서 "vben 은 라이브/동적인데 metaframe 은 정적/누락"인 차이 4종이 확정됐다. 이 ADR 은 그 4종을 vben 범위로 메운다(셸·탭바·메뉴는 L1 책임 — §8.1).

## 결정

### 1. 탭 드래그 재정렬 = SortableJS (라이브 프리뷰)
- metaframe 은 HTML5 native drag(`draggable`+`onDrop`)였다 — 놓을 때만 재배치되고 드래그 중 시각 피드백이 0. vben 은 SortableJS(`useSortable`)로 끄는 동안 형제 탭이 애니로 비켜나고 고스트가 커서를 따라온다.
- **의존성 `sortablejs` 도입 정당화(§3.20)**: native drag 로는 라이브 프리뷰가 원리상 불가(고스트 이미지만 OS 가 그림). vben 과 **동일 라이브러리**라 동작이 1:1 정합하고, 런타임 의존성 0(작은 단일 패키지). React 래퍼(`react-sortablejs`)는 불필요 — `Sortable.create` 를 effect 에서 직접 쓰고 `onEnd` 에서 store 의 `sortTabs(oldIndex,newIndex)` 를 호출한다.
- vben 옵션 동형(실측): `animation: 300`·`delay: 400`·`delayOnTouchOnly: true`(마우스는 즉시 드래그, 터치만 지연). 고정(affix) 탭은 `filter: '.affix-tab'` 로 드래그 불가, `onMove` 로 고정/비고정 영역 경계를 넘지 못하게 막는다(기존 섞임 차단 규칙 유지).
- **React 정합**: SortableJS 가 DOM 을 옮긴 뒤 `onEnd` 에서 그 변경을 되돌리고(`removeChild`+`insertBefore`) `sortTabs` 로 상태를 갱신한다 — React 가 순서의 단일 출처가 되어 가상 DOM 충돌(removeChild 오류)을 피한다.

### 2. 탭 등장 애니 = tw-animate-css (의존성 0)
- 새 탭이 열리면 왼쪽에서 페이드+슬라이드로 등장(`animate-in fade-in slide-in-from-left-2`·vben slide-left enter 동형). 안정적 key 라 새로 마운트된 탭만 1회 재생되고 재정렬/기존 탭은 재생 안 함.
- **닫힘(exit)·이웃 시프트 애니는 보류**: React 는 언마운트가 즉시라 exit 트랜지션에 별도 라이브러리(framer-motion 류)가 필요하다 — 번들·L2 전파가 과대해 YAGNI(§3.2). 드래그 중 형제 이동은 SortableJS `animation` 이 커버한다.

### 3. 서브메뉴 펼침/접힘 = grid-rows 트릭 (의존성 0)
- `{open && …}` 조건부 렌더(즉시 토글)를 `grid-template-rows: 0fr↔1fr` 트랜지션(`duration-200 ease-in-out`)으로 바꿔 높이를 부드럽게 늘렸다 줄인다(vben collapse 0.2s 동형). 자식은 항상 렌더하고 닫혔을 때 `overflow-hidden` 으로 클리핑한다. CSS 만으로 height-auto 애니를 달성(라이브러리 불필요).

### 4. 메뉴 항목 아이콘 hover scale (의존성 0)
- 메뉴 항목 hover 시 아이콘이 `scale(1.2)` 로 살짝 커진다(vben `menu.vue` 동형). 항목 행을 `group` 으로 두고 아이콘에 `transition-transform group-hover:scale-[1.2]`.

## 보류 (L2 책임 가능성 — 이번 범위 밖)
- back-top(맨 위로) 버튼·전역 로딩 스피너 오버레이·라우트 전환 래퍼는 풀스택 앱(vben) 자산으로, 라이브러리(L1)인 metaframe 보다 **소비 앱(L2)** 책임에 가깝다 — 이번 작업에서 제외(사용자 합의).

## 공개 계약 (§8.3)
- `@metaframe/web` 탭바·사이드바 동작 보강 — **additive(드래그 UX 향상·등장/펼침 애니·기능 동작·props·인터페이스 불변)**. 회귀 0.
- **새 의존성 `sortablejs`(+`@types/sortablejs`)가 모든 L2 로 전파**된다(§3.20). L2 통보 묶음(0076~0080)에 합류한다.

## 死메타 금지
탭 드래그 라이브 프리뷰·탭 등장 애니·서브메뉴 펼침 애니·아이콘 hover scale 은 실제로 동작해야 한다(클래스만 달고 미동작 금지). 부드러움은 데모 시각 검증(사용자·§5.2).

## 기각
- **react-sortablejs**: 추가 래퍼 의존성. `Sortable.create` 직접 사용 + `onEnd` revert 로 충분.
- **framer-motion(또는 JS 애니 라이브러리)**: 탭 exit/이웃 시프트만을 위해 들이기엔 번들·L2 전파가 과대(§3.20). CSS(animate-in·grid-rows)+SortableJS animation 으로 체감 대부분 커버.
