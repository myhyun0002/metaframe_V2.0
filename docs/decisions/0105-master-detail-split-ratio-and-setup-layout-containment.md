# 0105 — master-detail 분리 비율 + 셋업 펼침 레이아웃 컨테인

> 상태: 채택(설계) · 날짜: 2026-06-20 · 관련 스펙: [2026-06-20-grid-setup-advanced](../specs/2026-06-20-grid-setup-advanced.md) §7·§8
> 선행: master-detail 엔진(grid-screen·master-detail.tsx)·0100(GridChrome 카드)

## 맥락

- **F**: `master-detail.tsx` 의 master pane·detail pane 둘 다 `flex-1`(=5:5 고정) — 분리 비율 재정의 수단 0.
- **G**: 상/하로 분리된 화면에서 칼럼 셋업을 펼치면 공간을 넘어 그리드까지 먹고 아래로 밀려 안 보임(사용자 보고).
  web-gate-blindspot — tsc/.mjs/next build 가 런타임 레이아웃을 못 잡는다.

## 결정

### F — splitRatio 메타 (additive)

`menus.split_ratio`(ORM nullable·기본 null=50) 신규 컬럼 → 매퍼·메뉴 메타 직렬화·web `MenuMeta`/master-detail
props 에 노출. `MasterDetail` 이 master `flex-grow=ratio`, detail-그룹 `flex-grow=100-ratio`(또는 flex-basis %)로
적용. 상하·좌우 공통(`LAYOUT_FLEX` 축과 무관). 미지정=50(현행 5:5 보존=비파괴). 자식이 여럿이면 비율은
master vs detail-그룹(자식들 간 분배는 기존 동률 유지·YAGNI).

### G — 셋업 펼침 자기 pane 스크롤 컨테인 (동작 변경 0)

펼친 셋업 패널이 **자기 pane 안에서만 세로 스크롤**하도록 컨테인 — 부모 flex 트랙에 `min-h-0`, 패널에
`overflow-auto`. 그리드(형제)를 밀어내지 않는다. 순수 CSS 컨테인(메타·동작 불변). 정확한 깨짐 지점·수정은 구현
s4 에서 데모 시각으로 확정(소비 앱 없어 빌드 검증 불가 — web-gate-blindspot·§5.2). 핵심 컨테인 규칙은
flex `min-h-0` 패턴(STATUS 0067/main 콘텐츠 정비 선례와 동형).

## 계약 영향 (§8.3 — 전부 additive)

- `menus` 스키마 += `split_ratio`(nullable) → 멱등 시드(§3.19)·비파괴.
- web `MenuMeta`/master-detail props += `splitRatio`(옵셔널·기본 50) → 비파괴.
- 백엔드 메뉴 메타 HTTP 응답 += split_ratio → 비파괴(필드 추가).
- G 는 web 마크업 CSS 정렬(props/시드/HTTP 불변·시각 비파괴).
- **L2 통보**: additive — 미발송 묶음 합류.

## 기각안

- **splitRatio 를 detail 섹션별로**: 다중 detail 비율 분배는 실수요 불명(YAGNI). master vs detail-그룹 1비율 채택.
- **드래그 리사이저(splitter)**: 동작·상태 영속 추가(YAGNI·메타 비율로 충분). 보류(필요 시 별도 결정).
- **G 를 빌드 게이트로 잡기**: 런타임 레이아웃이라 빌드 불가(web-gate-blindspot) — 핵심은 순수 컨테인 규칙·최종 데모 시각.
