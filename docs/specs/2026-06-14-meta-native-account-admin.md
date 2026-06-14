# 2026-06-14 · 계정 관리·도메인 배정 메타화 — 커스텀 화면 코드 0

> 권한 운영 화면(계정 관리·도메인 배정)을 **내장 master-detail 템플릿 + DB 메타**로만 구동한다. 커스텀 컴포넌트 3종을 폐기하고, "표시는 메타·저장은 전용"이라는 긴장을 **표준 bulk 저장 프로토콜을 말하는 전용 엔드포인트**로 푼다. 코드 변경 0(설계 문서만) — 구현은 `/next`.
> 관련 ADR: [0097](../decisions/0097-meta-native-account-admin-dedicated-save.md). 직전 상태: [ADR 0096](../decisions/0096-account-admin-right-edit-panel.md)(커스텀 화면)을 이 설계가 되돌린다.

---

## 1. 목적 — 왜 다시 메타로

ADR 0096(2026-06-14)은 계정 관리를 **커스텀 화면**(`account-admin` 템플릿 + 컴포넌트 3종)으로 만들었다. 이유는 단 하나: 저장이 일반 grid 의 bulk `saveEntities`(`grid_save_url`)로 안 되고 전용 use-case(`setAccountLevel`·`moveAccountToDomain`·`updateAccount`)를 거쳐야 했기 때문이다. 그래서 프론트에 `writeContractOverride`(전용 저장 라우팅 prop)를 넣고, 우측 도메인 배정 그리드 컬럼을 코드에 하드코딩했다.

이 긴장의 정체는 **"표시는 메타로 되는데 저장만 전용이라 화면 전체를 커스텀으로 끌어내렸다"** 는 것이다. 공통코드 관리(master-detail)는 표시도 저장도 전부 메타인데, 계정 관리만 저장 한 가지 때문에 커스텀으로 이탈했다.

해법은 저장 쪽을 메타가 다룰 수 있는 모양으로 바꾸는 것이다: **표준 grid/master-detail 이 이미 보내는 bulk 엔벨로프(`{created, updated, deleted}`)를 그대로 받아, 백엔드에서 전용 use-case 로 팬아웃하는 엔드포인트**를 만든다. 그러면 화면은 `grid_save_url`/`detail save_url` 의 URL 값만 그 엔드포인트로 가리키면 되고, 프론트 커스텀은 0이 된다.

---

## 2. 범위

### 포함
- 계정 관리 화면을 **내장 `grid` 템플릿 + detail(우측 섹션)** 으로 전환 — grid 템플릿이 detail 동반 시 좌/우 MasterDetail 로 렌더한다(좌=계정 목록, 우=도메인 배정).
- 커스텀 3종 폐기: `apps/demo/web/screens/account-admin.tsx`·`components/account-admin-screen.tsx`·`components/account-domain-grid.tsx`. custom template 키 `account-admin` 의 pageMap 등록 폐기.
- 전용 저장의 메타화: bulk 엔벨로프를 받아 팬아웃하는 백엔드 엔드포인트 3종(저장 2 + 도메인 목록 조회 1).
- escalation 0: 전용 저장 엔드포인트(application 계층)가 op 별 권한을 서버 최종 강제.
- 단일선택(라디오): `radio` 필드타입(exclusive boolean) 신설 — 그리드 동작 + 백엔드 강제.
- `ServerGridControls.writeContractOverride` 폐기(ADR 0096 이 추가한 것·미발송 묶음이라 라이브 파괴 0).

### 제외
- 도메인 **목록 관리**(생성/조회 = super 콘솔)는 이 설계 밖. 여기서 다루는 "도메인"은 계정의 **소속 배정**(우측 detail)뿐.
- 역할 **편집** 화면화. 역할은 한 계정에 다대(多)라 토글/체크와 안 맞아 기존 [역할] 버튼→메뉴×CRUD 모달을 그대로 둔다(좌측 grid 에 역할 컬럼 없음 — 사용자 확정).
- master-detail 엔진의 detail `saveUrl` master 바인딩은 **이미 구현돼 있다**(`master-detail.tsx`·`bindMasterValue(saveUrl, masterValue)`) — 변경 아님(아래 §6 정정).

---

## 3. 화면 구조 (전부 DB 메타)

`accounts` 메뉴: `template = 'grid'`(현 `account-admin` 폐기 — 내장 템플릿은 `grid` 하나뿐이고, detail(우측 섹션)이 동반되면 grid 템플릿이 좌/우 MasterDetail 로 렌더한다. 공통코드 관리와 동일 패턴), `resource_url = /admin/accounts/grid`(좌측 master 소스·불변), `grid_save_url = /admin/accounts/save`(신규 전용 저장), `detail_layout = left-right`.

### 3.1 좌측 master 그리드 (`menu_columns`)

| 컬럼 | gridEditor | 비고 |
|------|-----------|------|
| `loginId` | `readonly` | 아이디. 검색 like |
| `name` | `readonly` | 이름. 검색 like |
| `isAdmin` | `boolean` | **관리자 체크(편집)**. 표시값은 백엔드/RSC 가 `level ≠ 'normal'` 로 파생 |
| `active` | `boolean` | **활성화 체크(편집)**. 표시값은 `status === 'active'` 로 파생 |

- 제거: `status`(readonly 텍스트)·권한레벨 컬럼.
- 캐리 hidden 필드(행에 실림·컬럼 미표시): `id`·`level`·`status`·`domainId`. `level`/`status` 는 저장 시 diff 기준, `domainId` 는 우측 현재 소속 기준.
- 권한 로직 0(사용자 확정): 컬럼/그리드엔 권한 분기 없음. 권한 제어는 ① 하단 버튼 auth 메타(가시성) ② 저장 엔드포인트 use-case 서버 강제, 두 곳만. `isAdmin` 토글의 super 독점도 컬럼 `validate` 가 아니라 저장 엔드포인트가 최종 강제(ADR 0096 의 client `validate` 가드 폐기).
- 버튼 유지(`menu_buttons`): 계정 추가·비밀번호·잠금 해제·역할. [저장]은 내장 버튼.

### 3.2 우측 detail — 도메인 배정 (`menu_details` + `menu_detail_columns`)

- `search_url = /admin/accounts/:id/domains` (신규): 전체 도메인 + 바운드 계정의 `checked` 플래그. super=전체 행, 비-super=현재 소속 1건만(읽기).
- `save_url = /admin/accounts/:id/domain` (신규·POST·master `:id` 바인딩은 엔진이 이미 처리).
- `master_field = id` (계정 id 가 `:id` 로 바인딩).

| 컬럼 | gridEditor | 비고 |
|------|-----------|------|
| `checked` | `radio` | **체크(편집·exclusive)**. 한 행만 true |
| `name` | `readonly` | 도메인명 |
| `description` | `readonly` | 설명 |

- 캐리 hidden: 행 `domainId`.

---

## 4. 백엔드 — 전용 저장 엔드포인트 (L1 auth 모듈)

표준 grid 저장이 보내는 엔벨로프는 `{ created: Row[], updated: Row[], deleted: string[] }`(현 `commitGridRows` 형상). 신규 엔드포인트는 **이 형상을 그대로 받아** 내부에서 기존 use-case 로 팬아웃한다. 화면은 URL 만 가리키므로 프론트 커스텀 0.

### 4.1 `POST /admin/accounts/save` — master bulk 팬아웃

- `updated[]` 행마다 `{ id, isAdmin, active }` 를 캐리 `level`/`status` 와 diff 해 라우팅:
  - `isAdmin` 변동 → `setAccountLevel(id, isAdmin ? 'admin' : 'normal')`.
  - `active` 변동 → `updateAccount(id, { status: active ? 'active' : 'disabled' })`.
- `created`/`deleted` 는 이 화면에서 미지원(계정 추가=별도 [추가] 버튼, 삭제 절차 없음) → 비면 무시, 값이 오면 명시적 400(§7.6: 무엇이·왜·어떻게).
- **escalation 0**: 단일 컨트롤러 데코로 per-field 권한을 못 거니까, application 서비스가 op 별로 직접 단언한다:
  - `level` 변경 → `principal.isSuper` 아니면 403.
  - `status` 변경 → `hasPermission(grants, 'accounts:update', principal)` 아니면 403.
  - 단언 primitive 는 typed 엔드포인트(`SuperController`·`AdminController`)가 쓰는 것과 **같은 단일 출처**를 재사용한다(중복 정의 0·§3.5). 기존 use-case 내부 가드(자기강등 400·활성 도메인 404·도메인 존재)도 그대로.

### 4.2 `GET /admin/accounts/:id/domains` — 도메인 목록 + checked

- super: 활성 도메인 전체 + 각 행 `checked = (domainId === 계정.domainId)`.
- 비-super: 계정의 현재 소속 1건만(읽기 전용 표시).
- 응답은 master-detail 자식 조회 형상(`{ items: [...] }` 또는 dataProp 규약)에 맞춘다.

### 4.3 `POST /admin/accounts/:id/domain` — 도메인 배정 bulk

- 엔벨로프의 도메인 행 중 `checked === true` 인 행을 추린다.
- **단일선택 백엔드 강제**: checked 가 정확히 1개가 아니면 400("도메인은 하나만 선택할 수 있어요").
- `principal.isSuper` 아니면 403(이동은 super 독점).
- `moveAccountToDomain(id, checkedDomainId)` 호출. 이미 그 도메인이면 멱등 no-op(use-case 처리).
- `:id` 는 master 행 바인딩으로 들어옴(엔진 기존 동작).

### 4.4 헥사고날 배치

- in-adapter(web 컨트롤러): 엔벨로프 역직렬화만. `AdminController`(또는 동거 컨트롤러)에 3 라우트 추가.
- application 서비스(신규·예: `SaveAccountGridUseCase`): 팬아웃 + op 별 권한 단언. 기존 use-case/포트(`ManageSuperAccounts`·`ManageDomainAccounts`)에 의존. 도메인 모델 변경 0.
- 분기 최소(§3.2): "필드명→use-case" 는 작은 룩업/순차 diff 로, switch 사다리 금지.

---

## 5. 단일선택 — `radio` 필드타입 (L1 web)

"정확히 1개 선택"은 범용 L1 입력 제약이다(라디오 그룹 = 어떤 사이트든 쓴다). 권한이 아니라 **순수 입력 제약**(사용자 확정).

- **필드타입 레지스트리 신설** `radio`: 값은 boolean(true=선택). 레지스트리 항목에 속성 `exclusiveSelection: true`.
- **그리드 범용 처리**: data-grid 가 편집 시 컬럼 필드타입의 `exclusiveSelection` 을 **데이터 주도로** 읽어, 한 셀을 true 로 바꾸면 같은 컬럼 타 행을 전부 false 로 해제한다(분기 하드코딩 아님·§3.10). `boolean` 필드타입은 무영향.
- **공통코드 시드**: `GRID_COLUMN_EDITOR`(L1 `platform-seed.ts`) 에 `{ name: 'radio', description: '단일 선택(라디오)', rank: 55 }` 추가. **안 넣으면 빌더 드롭다운에 안 떠서 死메타** — 死메타0 항목에 포함(사용자 확정).
- 백엔드도 §4.3 에서 checked≠1 을 강제 → 클라가 우회해도(다중 체크 POST) 서버가 막는다(이중·escalation 0 원칙 동형).

---

## 6. 메타/계약 (공개 API 영향 — §8.3)

전부 **미발송 인증/멀티테넌트 묶음(0052~0097)** 에 합류한다(라이브 L2 파괴 0). L2 이전법은 ADR 0097 §계약.

| 표면 | 변경 | 종류 |
|------|------|------|
| 필드타입 레지스트리 | `radio`(exclusive boolean) 내장 추가 | additive |
| `GRID_COLUMN_EDITOR` 공통코드 | `radio` 코드값 추가 | additive |
| HTTP 형상 | `POST /admin/accounts/save`·`GET /admin/accounts/:id/domains`·`POST /admin/accounts/:id/domain` 추가 | additive |
| `@metaframe/web` `ServerGridControls` | `writeContractOverride` prop **폐기** | 제거(미발송) |
| 데모 커스텀 3종·`account-admin` 템플릿 | 폐기 | 데모 내부(계약 아님) |

**정정(사용자 지적·코드 재확인):** master-detail 엔진의 detail `saveUrl` master `:id` 바인딩은 `packages/web/src/components/grid/master-detail.tsx`(`commitGridRows(bindMasterValue(saveUrl, masterValue), ...)`)에 **이미 존재**한다. `bindMasterValue` 는 `url.replace(':id', ...)` 라 `:id` 없으면 no-op(공통코드 detail 불변). 따라서 "detail saveUrl 바인딩 추가"는 엔진 변경이 아니므로 계약 변경·L2 통보에서 제외한다. **남는 web 엔진 변경은 `radio` 필드타입(+그리드 exclusive 처리)뿐.**

**ORM/메타 스키마 변경 0:** `radio` 는 기존 `gridEditor`(컬럼이 이미 보유) 값일 뿐, 새 컬럼이 아니다. `exclusive` 는 필드타입 레지스트리 속성으로 표현하므로 menu_columns/menu_detail_columns 에 컬럼을 더하지 않는다.

---

## 7. 엣지 — active 토글 ⊥ locked (사용자 지적)

`status`(`'active'`|`'disabled'`)와 `locked_until`(timestamptz·nullable)은 **별개 컬럼**(`user.orm-entity.ts`). 잠금은 status 값이 아니라 `locked_until` 타임스탬프이며 [잠금 해제] 버튼(`unlockAccount`)이 소관이다.

- `active` 토글 → `updateAccount(status)` 는 `locked_until` 을 **건드리지 않는다**(updateAccountProfile 이 name/status 만 SET). 즉 active 체크 해제가 잠금을 덮어쓰는 일은 구조상 없다.
- 설계 불변식으로 못박는다: **active 저장 경로는 status 만 다루고 locked_until 을 읽지도 쓰지도 않는다.** 잠긴 계정의 active 를 토글해도 잠금은 [잠금 해제] 전까지 유지.
- 표시: status 컬럼 제거로 잠금이 좌측 grid 에서 안 보일 수 있다 — 잠금 가시화는 [잠금 해제] 버튼 소관으로 두고(active 는 status 만 반영), 별도 표시 컬럼은 YAGNI(필요해지면 후속).

---

## 8. 死메타 0 — 런타임 적용 경로 (설정칸만 있고 안 먹히면 결함)

| 메타/설정 | 런타임 경로 | 고정 테스트 |
|-----------|------------|-------------|
| `active` 토글 | 좌측 grid 편집 → `POST /admin/accounts/save` → updated active diff → `updateAccount(status)` | it: 토글 저장 후 status 'active'↔'disabled' 반영 |
| `isAdmin` 토글 | 동상 → `setAccountLevel('admin'/'normal')` | it: 저장 후 level 반영 |
| 도메인 `checked` | 우측 detail 저장 → `POST /admin/accounts/:id/domain` → checked 1건 → `moveAccountToDomain` | it: 저장 후 domainId 이동·이전 도메인 역할 정리 |
| `radio` 단일선택 | 그리드: 한 셀 true→타 행 false. 백엔드: checked≠1→400 | web .mjs: exclusive 해제 동작 / it: 0·2건 checked → 400 |
| `GRID_COLUMN_EDITOR` `radio` | 빌더 컬럼셋업 드롭다운에 'radio' 노출 | (시드 후 데모 시각·빌더 열거 확인) |
| escalation 0 | 저장 엔드포인트 op 별 권한 단언 | it: 비-super 의 isAdmin/domain 저장 → 403 / `accounts:update` 없는 admin 의 active 저장 → 403 |
| active ⊥ locked | active 저장이 locked_until 미접근 | it: 잠긴 계정 active 토글 저장 → locked_until 불변 |

---

## 9. 성공 기준

- 완료 게이트(CLAUDE §2): build·test·test:it·depcruise(L2 0)·dist 실재·git clean 전부 green.
- 死메타0 it(§8) 전부 통과. 커스텀 3종·`writeContractOverride`·`account-admin` 템플릿 잔재 grep 0.
- 데모 fresh seed(dropdb `metaframe_demo` → createdb → `GRANT ALL ON SCHEMA public TO PUBLIC` → `demo:seed`) 후 화면 시각 검증(사용자 몫·§5.2): super 로그인 → 좌측 isAdmin/active 토글→저장→반영, 우측 도메인 체크(라디오)→저장→소속 이동, 비-super 의 권한 외 저장 차단.

---

## 10. 리스크

- **escalation 0 우회**: 저장 엔드포인트가 평문 bulk 를 받으므로 op 별 권한 단언을 빠뜨리면 우회 구멍. → typed 엔드포인트와 같은 단언 단일 출처 재사용 + it 로 403 고정(§8).
- **권한 단언 단일 출처화**: 현재 super/admin 권한은 컨트롤러 데코(`@RequireSuper`·`@RequirePermission`)에 있어 bulk 라우트가 우회 가능. 단언을 application 계층에서 재호출하는 형태로 두되, 가능하면 use-case 내부로 끌어와 typed/bulk 양쪽이 같은 경로를 타게 한다(구현 시 판단·중복 0).
- **데모 fresh seed 필요**: seedScreen 메뉴 행 create-only(I-46) + 컬럼 제거라 멱등 재시드로 반영 안 됨 → DB 리셋 필수. 보고에 명시.
- **화면 검증 한계(§5.2)**: 화면은 데모에서 사람이 확인. it 는 백엔드 경로만 고정.

---

## 11. 구현 슬라이스 (`/next`)

- **s1 (백엔드)**: 전용 저장 application 서비스 + 3 엔드포인트 + escalation 0 단언 + `GRID_COLUMN_EDITOR` `radio` 시드. it(死메타0 §8 백엔드분).
- **s2 (web)**: `radio` 필드타입 + 그리드 exclusive 처리(.mjs). `writeContractOverride` 폐기 + 커스텀 3종/템플릿 폐기.
- **s3 (데모 시드 + 리셋)**: accounts 메뉴 master-detail 메타(좌 컬럼·우 detail·버튼)로 시드 교체. fresh seed 절차. 데모 시각 검증(사용자).

각 슬라이스는 게이트로 판정되는 단위로 묶는다(잘게 쪼개지 않음).
