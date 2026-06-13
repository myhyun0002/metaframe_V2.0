# 0091 — super 계정 도메인 배정 + 버튼 플래그 authority(@super) 일반화

> 상태: 채택 · 날짜: 2026-06-13
> 관련: [0090 공용 ActionModal·AssignmentList](0090-shared-action-modal-and-assignment-list.md) · 멀티테넌트 super 계정 운영(레벨 변경)의 연장
> **계약 변경(§8.3): 새 HTTP 엔드포인트 + `@metaframe/web` 새 공개 컴포넌트/클라 함수. L2 통보 대상.**

## 맥락

계정 관리 화면에서 계정의 "소속 도메인"은 표시(읽기)만이고 바꾸는 UI가 없었다. 계정(`users`)은 `domain_id` 단일 컬럼 + `(domain_id, login_id)` 유일 인덱스 = 도메인 하나에만 소속(1:1)이다. super(플랫폼 운영자)가 계정을 다른 도메인으로 옮길 수단이 필요했다 — 레벨 변경(super 독점·활성 도메인 스코프)과 같은 정책 위에서.

핵심 제약 발견: 버튼 가시성 필터(`ScreenMetaAuthorityInterceptor` → `hasPermission`)는 super·admin **둘 다** 전 권한 단락으로 통과시켰다. 그래서 버튼을 "super 에게만" 노출할 방법이 없었다(admin 도 보임). 메뉴 authority 는 `@super`/`@admin` 플래그 토큰을 구분 해석하는데(`hasRole`/`authorityItemAllows`), 버튼 `auth` 는 그렇지 않았다.

## 결정

### 1. `hasPermission` 이 예약 플래그 토큰(@super·@admin)을 단락 전에 플래그로 해석

`hasPermission(grants, key, flags)` 가 `@super` → super 전용(admin 단락 안 함)·`@admin` → admin·super 로 해석한 뒤, 그 외 일반 키만 기존대로 전 권한 단락한다. 메뉴 authority(`hasRole`)와 동일 단일 출처로 모은 것 — 이제 버튼 `auth='@super'` 가 super 독점 가시성을 만든다. 기존 버튼 중 `auth` 에 `@super`/`@admin` 을 쓰는 것은 0이라 **순수 추가**(일반 권한 키 버튼 동작 불변).

### 2. 계정 도메인 이동 use-case (super 독점)

`POST /super/accounts/:id/domain` (`@RequireSuper`) → `ManageSuperAccountsUseCase.moveAccountToDomain`. 불변:
- **super 독점**: 클래스 `@RequireSuper` → admin·일반은 403(escalation 0).
- **자기 이동 금지**(400): super 가 자기 소속을 옮겨 활성 스코프와 어긋나는 사고 차단(레벨 변경의 자기강등 금지와 동형).
- **활성 도메인 스코프**(404): 활성 도메인 밖 계정은 못 옮긴다 — 그 도메인으로 전환 후 운영(격리 단일 경로).
- **대상 도메인 실재 검증**(400): 목록 밖 도메인은 컨트롤러에서 막는다(활성 도메인 전환 가드와 동일).
- **아이디 충돌**(409): 대상 도메인에 같은 loginId 가 있으면 `(domain_id, login_id)` 유일 제약에 걸리므로 미리 막아 안내.

### 3. 도메인 이동 시 이전 도메인 역할 정리 (데이터 정합)

역할·권한은 `domain_id` 종속(`roles`·`permissions`·`user_roles` 모두 도메인 스코프)이다. 계정을 옮기면 이전 도메인의 `user_roles` 배정을 **모두 끊는다** — 새 도메인엔 그 역할이 없어 따라붙으면 안 되고, 어중간한 잔여 권한도 남으면 안 된다. 역할 정리 + `domain_id` 변경을 **한 트랜잭션**으로 처리(부분 적용 차단). 운영 플래그(is_super/is_admin)는 계정 속성이라 그대로 둔다(역할만 도메인 종속).

### 4. 프론트 — 단일 선택 라디오(1:1 모델 반영)

계정은 도메인 하나에만 소속하므로 다중 체크리스트(AssignmentList)가 아니라 단일 선택이다. `@metaframe/web` 에 shadcn RadioGroup 프리미티브(`components/ui/radio-group.tsx`, Radix 기반)를 추가하고, 데모의 도메인 배정 모달이 공용 ActionModal 셸 위에 도메인 목록을 라디오로 띄운다(현재 소속 선택 표시·변경 없으면 배정 비활성). 버튼은 시드 메타 `auth='@super'` 로 super 에게만 노출된다(역할 설정과 같은 우하 자리). 도메인 목록은 기존 super 도메인 API(`GET /super/domains`) 재사용.

## 기각

- **버튼 `auth` 대신 새 메타 필드(superOnly 등) 추가**: `auth`/메뉴 authority 가 이미 `@super` 토큰 체계를 갖고 있다 — 새 필드는 중복 출처. `hasPermission` 일반화가 단일 출처.
- **AssignmentList 단일 선택 모드 재사용**: 다중 체크 컴포넌트를 라디오로 비트는 것은 시맨틱·접근성을 흐린다. 단일 선택은 RadioGroup 이 정답.
- **이동 시 운영 플래그까지 리셋**: 플래그는 도메인 종속 데이터가 아니라 계정 접근 계층 속성 — 역할만 끊는다(스펙 범위 한정).

## 영향 / 소비측 이전 (L2)

- 새 엔드포인트 `POST /super/accounts/:id/domain` (super 전용) — 기존 라우트 불변.
- `@metaframe/web` 새 공개 표면: `RadioGroup`/`RadioGroupItem` 컴포넌트, `moveAccountToDomain` 클라 함수. 기존 표면 불변(순수 추가).
- 의존성 추가: `@radix-ui/react-radio-group`(§3.20) — 기존 radix 프리미티브(checkbox·dialog·select·popover·dropdown)와 같은 계열, 보수적.
- 버튼 가시성: `auth='@super'` 버튼은 이제 super 에게만 보인다(이전엔 admin 도 봄). 이 토큰을 쓰던 L2 버튼은 0이라 회귀 없음 — 신규 활용 지점.
