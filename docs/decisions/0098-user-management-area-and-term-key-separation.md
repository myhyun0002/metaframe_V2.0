# 0098 — 사용자 관리 영역 메타화(도메인 관리 신설 + 상위 메뉴 묶음) + 라벨 term 키 분리

> 결정: 도메인 관리·계정 관리·역할 관리 3화면을 **상위 메뉴 "사용자 관리" 하나** 아래 **내장 grid 템플릿+DB 메타**로 묶는다(커스텀 0). 도메인 CRUD 를 super 독점으로 추가하되 **삭제는 빈 도메인만**. 컬럼 헤더 라벨이 관례 키 `label.{컬럼명}` 으로 전역 덮어쓰던 버그를 **명시 term 키 분리**로 고친다.
> 직전: [ADR 0097](0097-meta-native-account-admin-dedicated-save.md)(계정 관리 메타화·bulk 팬아웃 전용 저장). 스펙: [2026-06-14-user-management-area](../specs/2026-06-14-user-management-area.md).
> 상태: **구현 완료**(2026-06-14·s1 platform·s2 auth·s3 term·s4 메뉴/시드) — 死메타0 it + fresh seed DB 직접 점검. 화면 시각 검증만 사용자 몫(§5.2).

## 맥락

- 멀티테넌트 운영 화면(계정·역할)은 메타화됐으나(0074·0097), **도메인 관리는 데모 직접 라우트**(0062 super 콘솔·0063 domain-admin)로만 있었고 통합 화면(0069)도 폐기됐다. 도메인을 만들고/고치는 표면이 메타 밖에 남아 있다.
- 3화면(도메인·계정·역할)이 사이드바 루트에 흩어져 있다 — 한 운영 영역으로 묶이지 않음.
- **라벨 버그(실측)**: `seedScreen` 은 컬럼에 `term` 이 없으면 관례 키 `label.{name}` 으로 라벨을 등록한다. 데모의 계정 관리(name='이름')·계정 detail 도메인 배정(name='도메인')·역할 관리(name='역할')가 전부 `term` 미지정이라 같은 키 `label.name` 으로 등록 → 시드 순서상 마지막(역할='역할')이 전역으로 덮어, 계정·도메인 화면의 이름 컬럼까지 '역할'로 보인다. 공통코드·엔티티 설정 화면은 이미 명시 term 키(`label.codeGroup` 등)라 안전하다.

## 결정

### 1. 도메인 관리 화면 = 내장 grid + DB 메타 (커스텀 0)

`domains` 테이블(name·description) CRUD 를 내장 grid 템플릿(`template='grid'`)으로 둔다. 0097 의 전용 저장 패턴 재사용 — 화면은 `resource_url`/`grid_save_url` URL 만 가리키고, 백엔드가 표준 bulk 엔벨로프를 받아 전용 use-case 로 팬아웃한다.

- `GET /super/domains/grid`(조회·검색/정렬/페이징·계정/역할 그리드 동형)
- `POST /super/domains/save`(bulk 엔벨로프 `{created,updated,deleted}` → create/update/delete 팬아웃)

### 2. super 독점 + escalation 0

도메인은 멀티테넌트 루트(cross-domain)다. 생성·수정·삭제 전부 **super 독점**: `SuperController`(`@RequireSuper` 클래스) + application 서비스가 `principal.isSuper` 단언(0097 단언 단일출처 재사용). 평문 bulk 라도 우회 0 — 서버 최종 강제. 화면 메뉴 가시성은 `@super` authority 토큰(0064)으로 보강(접근 강제와 별개 계층).

### 3. 삭제 정책 = 빈 도메인만 (안전)

계정·역할이 딸린 도메인 삭제는 데이터 고아·격리 붕괴를 부른다. **빈 도메인(계정 0·역할 0)만 삭제 허용**, 아니면 400(행동 가능 메시지 §7.6). cascade(자동 이동/삭제)는 위험·범위 밖(YAGNI).

### 4. ★삭제 정책은 auth 에 (모듈 경계)

"빈 도메인" 판정은 도메인에 딸린 **users·roles 개수**를 알아야 하고, 그 테이블은 **auth 모듈** 소유다. **platform 은 auth 를 import 하지 않는다**(역의존 0·순환 금지·depcruise 강제). 그래서:

- **platform** `DomainRegistry`/`ManageDomains` 는 정책 없는 dumb primitive `update`·`delete` 만 추가.
- **auth** `SaveDomainGridUseCase` 가 엔벨로프를 받아: created/updated → platform `ManageDomains`, deleted → **auth 저장소로 users·roles count → 0이면 platform delete, 아니면 400**. 정책(빈 도메인 강제)은 데이터를 볼 수 있는 auth 에 산다.

이는 기존 `ManageDomainAccounts`(auth 가 platform 위에서 도메인을 다룸)와 동형이다.

### 5. 상위 메뉴 "사용자 관리"로 묶음

`menuType='MENU'` 상위 그룹(`user-management`·icon `users`) 신설. 도메인 관리(신규 `/domains`)·계정 관리(`/accounts`)·역할 관리(`/roles`)를 `parentId` 로 그 하위에 둔다. **기존 path 불변·parent 만 변경**. `seedSettingsScreens` 의 "설정" 그룹 패턴 그대로. 상위 그룹 `authority=null`(admin 이 계정·역할을 봄), 도메인 자식만 `@super`.

### 6. 라벨 term 키 분리 (버그 수정)

`ColumnSpec.term`(이미 존재)에 명시 키를 주어 전역 덮어쓰기를 끊는다 — **데모 시드 데이터만** 변경:

- 계정 관리 name → `label.accountName`='이름'
- 계정 detail(도메인 배정) name → `label.domainName`='도메인'
- 역할 관리 name → `label.roleName`='역할'
- 도메인 관리 name → `label.domainName`='도메인'(계정 detail 과 의도적 공유·같은 의미)

`description` 은 미변경(전 화면 '설명' 동일값·충돌 없음). grep 결과 의미가 다른 공유 컬럼은 `name` 뿐. 백엔드 응답 키(`name`)는 불변 — 라벨만 분리.

## 대안 검토

- **(기각) 도메인 관리를 데모 직접 라우트 유지**(0062·0063): 메타 밖 이탈·계정/역할만 메타고 도메인은 코드. 프레임워크 정체성 위반.
- **(기각) 삭제 cascade/소프트삭제**: 멀티테넌트 데이터 자동 이동·삭제는 위험·범위 밖. 빈 도메인만(안전·단순).
- **(기각) 빈-도메인 정책을 platform 에**: platform 이 auth users/roles 를 못 본다(역의존 0). 정책은 데이터가 보이는 auth.
- **(기각·브리프 정정) `/admin/domains/*` 네임스페이스**: `/admin` 은 0095 이후 `@RequirePermission` 기반(도메인 admin 운영자용)이라 super 전용 op 를 넣으면 per-method `@RequireSuper` 오버라이드가 필요. super 독점이므로 `/super/domains/*` 가 일관(escalation 단일 출처).
- **(기각) `description` 까지 term 분리**: 전 화면 동일값('설명')이라 충돌 없음 — 불필요한 키만 늘림(§3.2).

## 계약 (§8.3) — 호환 불가 변경 절차

이 결정은 **공개 API 에 닿으나 전부 additive** — 라이브 L2 파괴 0.

**① 왜 바꾸나**: 도메인 운영을 메타로 환원(정체성)·운영 3화면을 한 영역으로 묶음·라벨 전역 덮어쓰기 버그 수정.

**② 영향 범위**
- HTTP 형상(§8.3-5): `GET /super/domains/grid`·`POST /super/domains/save` 추가 — additive.
- platform in/out-port: `ManageDomainsUseCase`/`DomainRegistry` += `update`·`delete`(remove) — 내부 표면 additive.
- auth: `SaveDomainGridUseCase`·계정/역할 `countByDomain` 신규 — additive.
- 시드 헬퍼(§8.3-2): `seedScreen` 반환값이 `void`→`Promise<string>`(만든/찾은 메뉴 id) — **additive·비파괴**(기존 `await seedScreen(...)` 호출은 반환 무시·동작 불변). 호출자가 그 id 를 자식 `parentId` 로 쓸 수 있게 한 것(그룹 하위 묶기). 그 외 시그니처/형상 불변.
- 메타 타입(§8.3-5): `ColumnSpec.term` 사용 확대 — 필드 자체는 기존. 메뉴 `parentId` 사용 — 기존 필드.
- ORM 스키마: 변경 0(`domains` 그대로).

**③ 소비측(L2) 이전법**
- 도메인 관리류 화면을 쓰는 L2 는 `template='grid'` + `resource_url=/super/domains/grid` + `grid_save_url=/super/domains/save` + `authority=['@super']` 로 시드(데모가 레퍼런스).
- 여러 화면이 **같은 컬럼명(예 `name`)을 다른 의미로** 쓰면 각 컬럼에 명시 `term` 키를 주어 전역 덮어쓰기를 피한다(관례 키 `label.{name}` 은 전역 공유).
- 메뉴 parent 재편·라벨 변경은 메뉴 행 create-only(I-46)라 **fresh seed + Redis 캐시 비우기** 필요.

**L2 통보 계획**: 미발송 인증/멀티테넌트 묶음(0052~0098) 통보에 합류. 통보 없는 계약 파괴 금지(§8.3).

## 결과

- 도메인·계정·역할 운영이 100% 메타(커스텀 0)·한 영역("사용자 관리")으로 묶임 — 화면 추가/변경이 메타 행 변경(§0).
- 도메인 생성 즉시 활성 도메인 선택기 반영(같은 `listAll` 소스·캐시 없음·死메타0 it).
- 빈-도메인-삭제 정책이 auth 서버에서 최종 강제(escalation 0 동형)·platform→auth 역의존 0.
- 컬럼 라벨 전역 덮어쓰기 버그 제거(명시 term 키 분리·死메타0).
