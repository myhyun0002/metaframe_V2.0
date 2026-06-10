# 2026-06-10 — 액션 프레임워크(I-42) + 예약 메타 판정(I-43)

> 관련 ADR: [0048](../decisions/0048-action-framework-and-reserved-meta.md) · 死메타 원장: STATUS I-42·I-43

## 1. 목적

미해결 死메타 둘을 소생 경로로 정리한다.
- **I-42 `menu_detail_buttons.logic`** — 빌더에 편집 칸 실재, 런타임 소비 0. `action` 키는 web 핸들러 레지스트리(buttons.ts)에 매핑돼 동작하지만, `logic`(자유텍스트 "커스텀 동작/핸들러 키")은 읽는 곳이 없다. → **서버측 액션 핸들러 레지스트리**(L2 확장점)로 소생 경로를 연다. 이번엔 **백엔드 골격 + it** 까지(web 버튼 클릭→dispatch 와이어는 보류).
- **I-43 예약 메타**(formEditor·formValidator·refUrl·virtualField·entity_children) — "소생 vs 정리" 판정을 ADR 에 기록만 한다(큰 기능이라 구현 0).

## 2. 범위

### 포함 (백엔드 골격 — 이번 구현)
- `ActionHandler` 포트 + `ActionRegistry`(register/has/dispatch/keys·맵 룩업·분기 0)·`ActionContext{logic,input}`·`ActionResult{ok,message?,data?}`. shared 의 도메인 중립 확장점 인프라(index.ts 공개 — L2 가 핸들러 등록). it 로 register/dispatch/미등록 안내/중복 거부/`logic` 소비 증명(死메타 아님).

### 제외 (보류·구현 0) → **보류분 구현 완료(2026-06-10)**
- web 버튼 클릭→`POST` dispatch→레지스트리 와이어: **구현 완료** — `custom` 액션 핸들러(buttons.ts 등록형·logic 키→`POST /actions/:key`·로딩·토스트·logic 미설정 안내). 데모 시각 스모크는 사용자 확인(§5.2).
- HTTP dispatch 엔드포인트: **구현 완료** — `ActionsController`(platform 모듈·미등록 키 404 안내·컨트롤러 단위 3) + `ActionRegistry` DI 제공·exports(소비측 등록 주입점) + 데모 에코 핸들러.
- I-43 메타의 실제 소생 구현(폼 엔진·계산 컬럼·동적 master-detail): 각 큰 기능의 별도 사이클. 이번은 판정만.

## 3. 모듈/도메인 모델
- **shared/action**: `action-registry.ts` — 도메인 무지·프레임워크 무지(NestJS 의존 0)·순수 클래스+인터페이스. 어떤 모듈/L2 든 핸들러를 등록·디스패치하는 확장점.
- 액션 흐름(설계·web 보류): web 버튼(action=서버액션·logic=설정) → `POST /actions/:key`(보류) → `ActionRegistry.dispatch(key, {logic, input})` → 등록된 `ActionHandler.run` → `ActionResult`.

## 4. 포트와 어댑터

```
ActionContext = { logic: string | null; input: Record<string, unknown> }
ActionResult  = { ok: boolean; message?: string; data?: unknown }
ActionHandler = { readonly key: string; run(ctx: ActionContext): Promise<ActionResult> }
class ActionRegistry {
  register(handler: ActionHandler): void   // 중복 키는 거부(코드 결함·§7.6 안내)
  has(key: string): boolean
  dispatch(key: string, ctx: ActionContext): Promise<ActionResult>  // 미등록 키는 무엇을 등록해야 하는지 안내하며 거부
  keys(): string[]
}
```
- 분기 0 — 키→핸들러 맵 룩업(§3.2). 새 액션은 코드(핸들러) 등록으로 늘린다(분기 추가 아님).
- L2 확장점: 소비 서비스가 `registry.register({key, run})` 로 서버 액션을 붙인다(L1 수정 0·§8.2).

## 5. I-43 예약 메타 판정 (ADR 기록·구현 0)

| 메타 | 판정 | 근거·소생 경로 |
|------|------|----------------|
| menu_columns/menu_detail_columns `form_editor`·`form_validator` | **소생 보류** | 폼/입력 엔진(STATUS §3 로드맵)이 단건 입력 화면을 도입할 때 편집기·검증기 키로 합류 |
| `ref_url` | **소생 보류** | 폼/참조 화면에서 행→상세 링크 URL 로 합류(0043 참조 표시의 링크 확장) |
| `virtual_field` | **소생 보류** | 계산/가상 컬럼(0043 `col__display` 인라인·집계 파생)의 메타 플래그로 합류 |
| entity_defs `ext_entity`·`entity_children` | **소생 보류** | 동적 master-detail(정의 인프라 EntityChildDef 이미 존재·소비만 미도입)·외부 엔티티 연동 수요 때 합류 |

→ 제거 대상 0 — 전부 로드맵 기능용 예약 인프라(우발 cruft 아님). 死메타 원장에 "소생 보류(합류 대상 명시)"로 갱신.

## 6. 성공 기준 (테스트)
- 단위(`npm test`): ActionRegistry register/dispatch(핸들러 run 호출·ActionResult 반환)·`logic` 을 ctx 로 받아 핸들러가 소비·미등록 키 안내 에러·중복 키 거부·keys 열거. (DB 불필요·순수)
- ★0041~0047 파리티·기존 테스트 불변(순수 추가).

## 7. 死 메타 0
ActionRegistry 가 실제 핸들러를 등록·디스패치하고 `logic` 을 핸들러가 소비함을 it 로 증명(골격 liveness). **I-42 는 이번에 완전 해소가 아니다** — web 버튼→dispatch 와이어가 보류라 `logic` 의 화면 경로는 아직 0. STATUS I-42 를 "액션 프레임워크 골격 구현·web 와이어 보류"로 갱신(부분 진척). I-43 은 판정만(원장 갱신).

## 8. 계약 영향 (§8.3)
- 순수 추가: `ActionHandler`·`ActionRegistry`·`ActionContext`·`ActionResult` 신규 export(L2 확장점·additive). 기존 표면·메타·HTTP·시드·web 0 변경. `shared` 는 platform 의존 0(역의존 유지).
- 호환 불가 0 → L2 통보 불필요(신규 선택적 확장점).

## 9. 다음 단계
`/next` 로 백엔드 골격 구현(action-registry + index.ts export + 단위 it) → 완료 게이트 → 커밋·push. web 와이어·HTTP dispatch·폼/계산/동적 master-detail 소생은 각 별도 사이클(데모 확인 필요).
