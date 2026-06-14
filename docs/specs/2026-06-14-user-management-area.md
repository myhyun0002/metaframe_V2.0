# 2026-06-14 · 사용자 관리 영역 메타화 완성 + 라벨 용어 충돌 수정

> 설계·코드 0. 관련 ADR: [0098](../decisions/0098-user-management-area-and-term-key-separation.md).
> 직전 묶음: 계정 관리 메타화([ADR 0097](../decisions/0097-meta-native-account-admin-dedicated-save.md))·권한 일반화(0092~0095). 이 스펙은 그 위에 **도메인 관리 화면을 추가**하고 **3화면을 한 상위 메뉴로 묶고** **컬럼 라벨 전역 덮어쓰기 버그**를 고친다.

## 1. 목적

"사용자 관리"라는 한 상위 메뉴 아래에 **도메인 관리·계정 관리·역할 관리** 3화면을 전부 **내장 템플릿(grid)+DB 메타**로 두어, 멀티테넌트 운영 표면을 메타로 완성한다(커스텀 화면 파일 0). 동시에 컬럼 헤더 라벨이 관례 키 `label.{컬럼명}`으로 전역 해석돼 같은 컬럼명('name')을 쓰는 화면들이 서로의 라벨을 덮는 버그를 명시 term 키 분리로 고친다.

## 2. 범위

### 포함
1. **메뉴 재편**: 상위 그룹 메뉴 "사용자 관리"(`menuType=MENU`) 신설. 도메인 관리(신규)·계정 관리(`/accounts` 기존)·역할 관리(`/roles` 기존)를 그 하위(`parentId`)로 이동. 기존 path 유지, parent만 변경. 사이드바에서 "설정"처럼 접히는 그룹.
2. **도메인 관리 화면 신설**: `domains` 테이블 CRUD를 내장 grid 템플릿+DB 메타로. super 독점(escalation 0). 삭제는 **빈 도메인만**(계정·역할 0). 도메인은 상단바 활성 도메인 선택기와 같은 소스라 생성 즉시 선택기에 반영(死메타0).
3. **라벨 용어 충돌 수정**: `name` 컬럼을 공유하는 계정 이름·도메인명·역할명에 명시 term 키 분리(`label.accountName`·`label.domainName`·`label.roleName`).

### 제외 (YAGNI · §7.4)
- 도메인 삭제의 cascade(딸린 계정·역할 자동 이동/삭제) — 위험하므로 **빈 도메인만 삭제 허용**, 아니면 400.
- 도메인 단위 추가 속성(코드·로케일 등) — `name`·`description` 두 컬럼만(현 ORM 그대로).
- 라벨 충돌이 **다른 의미가 아닌** 컬럼(`description` 전부 '설명' 동일값·`loginId` 단일화면)은 손대지 않음 — 실제 충돌은 `name` 하나뿐(grep 확인).

## 3. 모듈/도메인 모델 (헥사고날)

### 3.1 도메인 CRUD 확장 — platform 모듈 (additive)

현재(실측): `ManageDomainsUseCase`는 `list`·`create`·`exists`만, `DomainRegistry`는 `listAll`·`findByName`·`insert`·`existsById`만 있다. **`update`·`delete` 없음.** 추가:

- **`ManageDomainsUseCase`** (in-port) += `update(id, NewDomain)` · `remove(id)`.
- **`DomainRegistry`** (out-port) += `update(id, name, description)` · `delete(id)`.
- **`TypeOrmDomainRepository`** 구현 += 위 두 메서드(TypeORM `update`/`delete`).
- **`ManageDomainsService`**: `update`는 이름 중복 사전검사(`findByName`·자기 자신 제외) 후 갱신, `remove`는 **순수 삭제 primitive**(딸린 데이터 검사 없음 — 정책은 §3.2 auth에서).

> ORM 스키마 변경 0. `domains` 는 이미 `name`(unique)·`description`·`BaseOrmEntity`. 이름 충돌은 `findByName` 으로 400.

### 3.2 빈-도메인-삭제 정책 — auth 모듈 (★모듈 경계)

"빈 도메인만 삭제"는 도메인에 딸린 **계정(users)·역할(roles) 개수**를 알아야 한다. 그 테이블은 **auth 모듈** 소유다. platform 은 auth 를 import 하지 않는다(역의존 0·순환 금지). 따라서 **삭제 정책 강제는 auth 에서** 한다:

- 신규 **`SaveDomainGridUseCase`/Service** (auth application) — bulk 엔벨로프 `{created, updated, deleted}` 를 받아 팬아웃:
  - `created[]` → `ManageDomains.create(name, description)`
  - `updated[]` → `ManageDomains.update(id, {name, description})`
  - `deleted[]` → 각 id 마다 **auth 저장소로 users·roles count by domainId** → 둘 다 0이면 `ManageDomains.remove(id)`, 아니면 **400**(행동 가능 메시지: "계정 N·역할 M 이 남아 있어 삭제할 수 없어요" §7.6).
- **escalation 0**: 모든 op(create/update/delete)는 super 독점. `@RequireSuper`(컨트롤러 클래스) + application 서비스가 `principal.isSuper` 단언(0097 단언 단일출처 재사용·평문 bulk 우회 0).
- auth 계정/역할 저장소 += `countByDomain(domainId)`(없으면 추가·둘 다 멀티테넌트 스코프이므로 cross-domain count 는 명시 메서드로).

> 이 구조는 기존 `ManageDomainAccounts`(auth)가 platform 위에서 도메인을 다루는 패턴과 동형이다. platform `DomainRegistry.delete` 는 정책 없는 primitive, 정책(빈 도메인 강제)은 데이터를 볼 수 있는 auth 에 둔다.

## 4. 포트와 어댑터 · HTTP 형상

도메인 CRUD 는 **super 독점**이므로 `SuperController`(auth·`@RequireSuper` 클래스)에 둔다. (브리프의 `/admin/domains/*` 대신 `/super/domains/*` — `/admin` 은 ADR 0095 이후 `@RequirePermission` 기반이라 super 전용 op 를 넣으면 per-method 오버라이드가 필요. escalation 단일 출처를 위해 super 네임스페이스로 통일.)

| 메서드·경로 | 책임 | 가드 |
|---|---|---|
| `GET /super/domains/grid` (신규) | 도메인 그리드 조회(검색·정렬·페이징·`{rows,total}` — 계정/역할 그리드와 동형) | `@RequireSuper` |
| `POST /super/domains/save` (신규) | bulk 엔벨로프 팬아웃(created/updated/deleted → §3.2) | `@RequireSuper` |
| `GET /super/domains` (기존·불변) | 선택기용 평면 목록(`DomainView[]`) | `@RequireSuper` |

- 그리드 조회는 계정/역할 그리드(`/admin/accounts/grid`·`/admin/roles/grid`)와 동형으로 grid-to-spec → 선언적 쿼리 코어 경유(도메인은 소수라도 검색/정렬/페이징 파리티 유지).
- 화면 메타는 `resource_url=/super/domains/grid`·`grid_save_url=/super/domains/save` URL 만 가리킨다(프론트 커스텀 0).

## 5. 메타 (화면 시드 — 데모, 계약 표면 아님)

### 5.1 상위 그룹 + 자식 메뉴 (seed-demo.ts)

`seedSettingsScreens` 패턴 그대로: 상위 MENU 시드 → id 획득 → 자식들에 `parentId` 주입.

```
USER_MGMT_GROUP_MENU: { name:'user-management', label:'사용자 관리', path:'/user-management',
                        menuType:'MENU', icon:'users', rank:5, visible:true }  // authority null(자식 일부는 admin 가시)
// 자식(parentId 주입):
domains:  { name:'domains', label:'도메인 관리', path:'/domains', menuType:'SCREEN', template:'grid',
            icon:'building', resourceUrl:'/super/domains/grid', gridSaveUrl:'/super/domains/save',
            idField:'id', pageSize:20, rank:1, authority:['@super'] }   // ★super 독점 가시성(@super 토큰·0064)
accounts: { ...기존 ACCOUNTS_MENU, parentId, rank:2 }   // path '/accounts' 불변
roles:    { ...기존 ROLES_MENU, parentId, rank:3 }      // path '/roles' 불변
```

- 상위 그룹 `authority=null`(admin 이 accounts/roles 를 보게). 도메인 자식만 `@super`. 서버는 `/super/*` `@RequireSuper` 로 최종 강제(가시성과 별개 계층).
- **메뉴 행 create-only(I-46)**: `seedScreen` 은 기존 메뉴 행의 `parentId`·`rank` 를 갱신하지 않으므로 parent 재편은 **fresh seed(DB 리셋) + Redis 캐시 비우기** 필요(메뉴 구조·라벨이 platform Redis 캐시에 실림).

### 5.2 도메인 관리 컬럼

| name | label(term 키) | colType | gridEditor | 비고 |
|---|---|---|---|---|
| name | 도메인(`label.domainName`) | string | text | 편집 가능·검색(like) |
| description | 설명(`label.description`) | string | text | 편집 가능 |

버튼: `도메인 추가`(action `domain-create`·행 추가)·`저장`(action `save`)·`삭제`(다중선택 액션바 또는 행 삭제 → 엔벨로프 `deleted` → 빈 도메인만 서버 허용).

### 5.3 라벨 term 키 분리 (충돌 수정 — 데모 시드 데이터)

`ColumnSpec.term` 필드는 이미 존재(공통코드/엔티티 화면이 이미 사용). 데모 화면 컬럼에 명시 term 만 추가:

| 화면 | 컬럼 | 현재(관례 키·충돌) | 변경(명시 키) | 값 |
|---|---|---|---|---|
| 계정 관리 master | name | `label.name` | `label.accountName` | 이름 |
| 계정 관리 detail(도메인 배정) | name | `label.name` | `label.domainName` | 도메인 |
| 역할 관리 | name | `label.name` | `label.roleName` | 역할 |
| 도메인 관리(신규) | name | — | `label.domainName` | 도메인 |

- `label.domainName` 은 계정 detail·도메인 관리가 **의도적으로 공유**(둘 다 도메인명·같은 의미·§3.5).
- `description` 은 손대지 않음 — 모든 화면이 '설명' 동일값이라 충돌 없음(grep 확인: 의미 다른 공유 컬럼은 `name` 뿐).
- 백엔드 응답 키(`name`)는 불변 — **라벨만 분리**.

## 6. 死메타 0 (설정 칸 ≠ 적용 0 차단)

| 위험 | 강제 방법 |
|---|---|
| 도메인 생성 → 선택기 미반영 | grid·선택기 모두 `DomainRegistry.listAll`(같은 DB·Redis 캐시 없음) — create 후 list 가 새 도메인 포함(it). 선택기 재오픈 시 재조회(시각=사용자) |
| 빈-도메인-삭제 정책 미강제 | auth `SaveDomainGrid` 가 users·roles count → ≠0 이면 400(it: 빈 200·계정 있음 400·역할 있음 400) |
| super 외 도메인 변경 | `@RequireSuper` + application `isSuper` 단언(it: 비-super 403) |
| 라벨 충돌(전역 덮어쓰기) | fresh seed 후 `label.accountName='이름'`·`label.domainName='도메인'`·`label.roleName='역할'` 분리 해석(it/시드 메타 점검) |
| template 비-내장 값 死메타(직전 I-58 재발) | `template='grid'`(내장 코드값만·`'master-detail'` 류 금지) |

## 7. 성공 기준 (테스트)

- **단위/통합(it)** — auth `SaveDomainGrid`:
  - create 엔벨로프 → `listAll` 에 새 도메인(선택기 소스 파리티).
  - update 엔벨로프 → 이름/설명 갱신·이름 중복 400.
  - delete 빈 도메인 → 200·삭제됨 / 계정 있음 → 400 / 역할 있음 → 400.
  - 비-super principal → 403(escalation 0).
- **term 분리(it 또는 fresh-seed 메타 점검)**: 3화면 시드 후 `label.accountName`·`label.domainName`·`label.roleName` 이 서로 다른 값으로 해석(전역 덮어쓰기 0).
- **게이트(§2)**: build·test·test:it·depcruise(L2 0·platform→auth 역의존 0)·dist·demo:check 전부 green.
- **시각 검증(사용자·§5.2·fresh seed 필요)**: 사이드바 "사용자 관리" 접히는 그룹+3자식 / 도메인 생성→선택기 반영 / 컬럼 라벨 화면별 정상(계정 이름·도메인 도메인·역할 역할) / 빈 도메인 삭제 OK·딸린 도메인 삭제 400 안내 / 도메인 관리는 super 만 가시.

## 8. 리스크 · 미결정

- **모듈 경계**: 빈-도메인 정책이 auth(users/roles 가시)에 사는 것이 핵심 — platform→auth 역의존 0 을 depcruise 가 강제. platform 은 dumb `delete` primitive 만.
- **삭제 UX**: 그리드 다중선택 삭제 vs 행 삭제 — 구현 슬라이스에서 계정 관리 다중선택 액션바(0074) 패턴 재사용.
- **그리드 조회 푸시다운**: 도메인은 소수라 list-all 도 무방하나, 계정/역할 그리드 파리티(검색/정렬/페이징)를 위해 grid-to-spec 경유로 통일(死메타 회피).
- **계약(§8.3)**: 전부 additive(HTTP 2종·platform in/out-port 메서드·auth use-case). 미발송 인증 묶음 **0052~0098** 에 합류. 라이브 L2 파괴 0. term 키 분리는 데모 시드 데이터(웹 계약 불변)지만, L2 가 `name` 컬럼 공유 화면을 가지면 명시 term 키를 권장(ADR 0098 §통보).

## 9. 다음 단계 (구현 슬라이스 — /next)

- **s1 (platform)**: `ManageDomains.update/remove` + `DomainRegistry.update/delete` + TypeOrm 구현 + 단위/it.
- **s2 (auth)**: `SaveDomainGridUseCase`(bulk 팬아웃·빈-도메인 강제·isSuper 단언) + 계정/역할 `countByDomain` + `GET /super/domains/grid`·`POST /super/domains/save` + escalation/삭제 정책 it.
- **s3 (term)**: 데모 시드 명시 term 키 분리(accounts/roles/도메인) + 메타 점검 it.
- **s4 (메뉴·데모 시드)**: "사용자 관리" 상위 그룹 + accounts/roles/domains parentId 재편 + 도메인 관리 화면 시드 + fresh seed/Redis flush + 시각 검증(사용자).
