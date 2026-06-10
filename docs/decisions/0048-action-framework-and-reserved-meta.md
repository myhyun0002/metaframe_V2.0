# 0048 — 액션 프레임워크(I-42 소생 골격) + 예약 메타 판정(I-43)

> 상태: 채택 · **골격(2026-06-10) + 보류분(HTTP·web 와이어) 구현 완료(2026-06-10 — 데모 시각 스모크는 사용자 확인 대기 §5.2)** · 날짜: 2026-06-10 · 관련 스펙: [2026-06-10-action-framework-and-reserved-meta](../specs/2026-06-10-action-framework-and-reserved-meta.md)
> 死메타 원장: STATUS I-42(해결·잔여 명시)·I-43
> **보류분 구현(2026-06-10)**: `POST /actions/:key` 컨트롤러(platform 모듈 — body{logic,input}→`ActionRegistry.dispatch` 위임·미등록 키 404 안내·`ActionRegistry` DI 제공+exports=소비측 등록 주입점) + web `custom` 액션 핸들러(버튼 logic 키→디스패치·로딩 스피너+비활성·성공/실패 토스트·logic 미설정 안내) + 데모 에코 핸들러 등록. I-42 의 `logic` 화면 경로가 살았다.

## 맥락

死메타 둘이 남아 있다.
- **I-42 `menu_detail_buttons.logic`** — 빌더 편집 칸은 있으나 런타임 소비 0. 버튼 `action` 키는 web 핸들러 레지스트리(buttons.ts·등록된 action 만 렌더)로 동작하지만, `logic`(자유텍스트 "커스텀 동작/핸들러 키")을 읽는 곳이 없다.
- **I-43 예약 메타** — formEditor·formValidator·refUrl·virtualField·entity_children 이 정의만 있고 소비 0.

`action` 은 클라이언트측(저장·내보내기·새로고침 등)이라 web 레지스트리로 충분하지만, `logic` 은 **서버측 커스텀 동작**(재계산·발송·업무 로직 등)을 가리키는 확장점이 필요하다 — 이는 본질적으로 L2 영역이라 L1 은 프레임워크(레지스트리+디스패치 확장점)만 제공해야 한다(§8.2).

## 결정

**(I-42) 서버측 액션 핸들러 레지스트리를 L1 확장점으로 추가한다 — 분기 없이 키→핸들러 맵으로 디스패치한다. 이번엔 백엔드 골격 + it 까지이고, web 버튼 클릭→dispatch 와이어·HTTP 엔드포인트는 보류(화면 검증 필요). (I-43) 예약 메타는 전부 "소생 보류(로드맵 기능 합류)"로 판정하고 제거하지 않는다 — 구현은 0.**

### I-42 액션 프레임워크 골격
- `ActionHandler { readonly key; run(ctx: ActionContext): Promise<ActionResult> }` 포트.
- `ActionRegistry`: `register`(중복 거부)·`has`·`dispatch(key, ctx)`(미등록 키 안내 거부)·`keys`. 키→핸들러 맵 룩업(분기 0·§3.2). 새 액션은 핸들러 등록으로 늘린다.
- `ActionContext { logic: string | null; input }` — 버튼 `logic` 메타가 핸들러 입력으로 흐른다(소생 경로). `ActionResult { ok; message?; data? }`.
- shared 의 도메인/프레임워크 무지 순수 인프라(index.ts 공개 — L2 가 핸들러 등록). it 로 register/dispatch/`logic` 소비/미등록 안내/중복 거부 증명.
- **흐름(설계·web 보류)**: web 버튼(action=서버액션·logic=설정) → `POST /actions/:key`(보류) → `ActionRegistry.dispatch` → `ActionHandler.run` → `ActionResult`. 버튼→dispatch 와이어·HTTP 엔드포인트는 소비 화면 0이라 web 슬라이스에서 함께(지금 깔면 死메타).

### I-43 예약 메타 판정 (구현 0)
전부 **소생 보류** — 로드맵 기능용 예약 인프라이지 우발 cruft 가 아니다(제거 0):
- `form_editor`·`form_validator` → 폼/입력 엔진 합류.
- `ref_url` → 폼/참조 화면의 행→상세 링크 합류.
- `virtual_field` → 계산/가상 컬럼(0043 인라인·집계 파생) 메타 플래그 합류.
- `ext_entity`·`entity_children` → 동적 master-detail(EntityChildDef 정의 인프라 이미 존재·소비만 미도입)·외부 엔티티 연동 합류.

### 死 메타 0
ActionRegistry 가 실제 핸들러를 등록·디스패치하고 `logic` 을 핸들러가 소비함을 it 로 증명(골격 liveness). **I-42 는 완전 해소 아님** — web 와이어 보류라 `logic` 의 화면 경로는 0. STATUS I-42 를 "골격 구현·web 와이어 보류"로 부분 진척 표기. I-43 은 판정만. ★0041~0047 파리티·기존 테스트 불변.

## 기각안
- **`logic` 즉시 web 완결** — 버튼→dispatch·서버 액션 매핑 UI 는 화면 검증 본질·자동 완주 불가. 백엔드 골격 먼저.
- **분기형 액션 처리(switch)** — §3.2 위반. 키→핸들러 맵.
- **L1 에 구체 서버 액션 내장** — 서버 커스텀 동작은 L2 도메인. L1 은 확장점(레지스트리)만(§8.1·8.2).
- **I-43 메타 제거** — 전부 로드맵 기능용 예약. 제거하면 재추가 비용만. 소생 보류로 유지.
- **HTTP dispatch 엔드포인트 이번 추가** — 소비(web) 0이라 깡통=死메타. web 슬라이스에서.

## 계약 영향 (§8.3)
- 순수 추가: `ActionHandler`·`ActionRegistry`·`ActionContext`·`ActionResult` 신규 export(L2 확장점·additive). 기존 표면·메타·HTTP·시드·web 0 변경. `shared→platform` 역의존 0.
- 호환 불가 0 → 마이그레이션·L2 통보 불필요(신규 선택적 확장점·바꾸려면 합의).

## 결과
- 버튼 `logic` 이 가리킬 서버측 동작의 L1 확장점이 생긴다(레지스트리·디스패치·it). I-42 의 소생 경로가 열리고 골격이 고정된다(완전 해소는 web 와이어 후속).
- I-43 예약 메타의 거취가 명문화된다(전부 로드맵 합류·제거 0).

## 로컬 시퀀스
0047(검색 옵션 소스) 다음 **0048**(액션 프레임워크 골격 + 예약 메타 판정).
