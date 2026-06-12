# 0065 — 권한 키 체계(`자원:동작`) + CRUD 가드 [L1]

> 상태: 채택 · **구현 완료(2026-06-12 — s1 백엔드)** · 날짜: 2026-06-12 · 스펙: [2026-06-12-screen-crud-permissions](../specs/2026-06-12-screen-crud-permissions.md)
> 관련: [0053 RBAC 4계층](0053-rbac-four-layers.md)·[0060 위임 경계](0060-delegation-boundary.md)·[0064 플래그 단락·@토큰](0064-account-flag-full-authority-and-menu-tokens.md)·[0066 매트릭스 UI](0066-permission-matrix-ui.md)

## 1. 맥락

RBAC 4계층(0053·0064)은 메뉴 가시성·화면 접근(역할)·버튼/액션(권한 키)을 가르지만 **데이터 동작(CRUD) 자체의 권한**이 없다. 화면 authority(역할) 하나가 그 화면의 resource/save URL 전부를 가르므로 "조회만 / 수정까지" 같은 **동작별** 권한을 표현 못 한다. B2B 운영의 필수 표면이다.

## 2. 결정

### ① 권한 키 = `{entity}:{action}`

- 엔티티(화면)당 4종: read·create·update·delete. **명명 단일 출처** 순수 헬퍼 `crudPermissionKey(entity,action)`·`crudPermissionKeys(entity)`·`CRUD_ACTIONS` 레지스트리(분기 0·문자열 흩기 0). 기존 `permissions` 테이블·grants 캐시·`hasPermission` 판정을 그대로 쓴다(새 저장소·새 경로 0).

### ② 자동 시드(멱등) = 확장 포트

엔티티 생성 시 4종을 `ensurePermission` x4(멱등)로 시드한다. dynamic-entity 가 auth 를 import 하지 않도록(L1 경계) **`CrudPermissionProvisioner` out-port**(`shared/auth`·dynamic-entity 가 토큰으로 주입)로 푼다 — `CrudPermissionProvisionerRegistry`(1-슬롯·미등록=no-op)를 **PlatformModule 이 싱글턴 제공**(auth·dynamic-entity 가 같은 인스턴스 공유), AuthModule 이 부팅 시 자기 구현(`AuthCrudPermissionProvisioner`)을 register. 미도입이면 no-op(파리티). StoragePortRegistry·RowScopeContributor 동형의 옵셔널 확장 패턴.

**구현 시 확정 — 시드 훅 위치(★파리티 결정타)**: 자동 시드는 **엔티티 *생성* 경로(`ManageEntityDefs.saveEntities` 의 created)** 에 건다 — *등록*(`registerDef`)이 아니다. 등록은 부팅·DDL 적용마다 모든 엔티티에 반복되는 choke point 라 거기 걸면 기존 스펙이 직접 repo+applyDdl 로 만든 엔티티까지 전부 시드돼 CRUD 가드가 켜진다(auth-rbac 행-scope it 3건이 403 으로 깨짐 — 실측). 빌더 use case(`saveEntities`)는 기존 it 가 우회하는 경로라, 거기 걸면 "빌더로 만든 엔티티"만 시드되고 기존 파리티가 보존된다. seedDynamicEntities 직접 시드는 시드 시 명시 프로비저닝(데모 몫·s2).

### ③ CRUD 가드 = 동작 게이트(가시성과 별개 계층)

전역 가드 `CrudPermissionGuard`(AuthorizationGuard 뒤). `/data/:entity` 라우트를 동작으로 매핑(GET→read·PUT→update·DELETE→delete·POST bulk→담긴 op[created/updated/deleted]별)하고 `hasPermission(grants, key, principal)` 으로 403. **화면 authority(가시성·접근)와 독립** — 둘 다 `Authorization` 포트 하나로 판정(§3.5).

### ④ ★opt-in 게이팅(비파괴)

`{entity}:{action}` 권한이 **정의돼 있을 때만** 강제(미정의=무가드). 자동 시드된 엔티티만 가드가 켜지고, 레거시·인증 미도입·시드 전 엔티티는 전부 파리티. 정의 키 집합은 grants 처럼 **테넌트별 캐시 read-through**(`Authorization.definedPermissionKeys()` 신설·권한 쓰기 무효화 재사용)로 로드해 요청당 DB 조회 0. `hasPermission` 의 **isSuper/admin 단락(0064)** 그대로 — super/admin 은 CRUD 권한 없이 통과.

## 3. 기각

- **항상 강제(opt-in 아님)**: 기존 /data 소비(미시드 엔티티) 전부 403 → 파리티 파괴. opt-in(정의된 키만)이 비파괴의 유일한 길 — 실측으로 확인(§5).
- **entity_def 에 `crud_guarded` 컬럼**: 스키마(=시드 형상·계약) 변화. "권한 키 존재"가 이미 opt-in 신호라 컬럼 불필요(권한 행 추가만으로 가드 켜짐).
- **dynamic-entity 가 auth 직접 import 해 시드**: L1 모듈 경계 위반(depcruise). 확장 포트로 역전(②).
- **화면 authority 를 동작별로 확장(authority 에 동작 끼워넣기)**: 가시성과 동작을 한 메타에 섞어 의미가 흐려진다. 별개 키 계층이 맞다(가시성 vs 동작).
- **요청마다 permissions 조회**: 고빈도 /data 경로에 DB 왕복. grants 동형 캐시(`definedPermissionKeys`)로 해소.

## 4. 계약 영향

- 신규 전부 **비파괴 additive**: `crudPermissionKey/Keys`·`CRUD_ACTIONS`(순수)·`CrudPermissionProvisioner` 포트·`Authorization.definedPermissionKeys()`·`CrudPermissionGuard`(opt-in 전역)·`GET /admin/roles/:id/permissions`(0066). permissions/role_permissions 스키마·시드 헬퍼 형상·`/data` HTTP 형상 **불변**(권한은 행 추가일 뿐). CRUD 가드는 opt-in 이라 기존 /data 소비 0 변경(실측).
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0066) 합류 — 켜는 순간 자동 시드 엔티티에만 가드가 도는 방향(미시드·미도입 영향 0). 도메인 중립.

## 5. 실측(스파이크 — 폐기됨)

설계 단계 throwaway 가드(presence-gated)+it 로 고정(추측 0·폐기 후 코드 0):

- **opt-in 파리티**: CrudPermissionGuard 전역 등록한 채 전체 `test:it` → **204 green = 기존 200 파리티 불변 + 스파이크 4**. 정의 안 된 엔티티는 무가드라 기존 /data 가 안 깨진다.
- **403**: 일반 역할이 `itcrud:read` 없이 GET → **403**.
- **부분 권한**: `itcrud:read` 부여→GET 200·`itcrud:create` 미부여→POST bulk(created) **403**(동작별 게이트).
- **단락**: super 플래그는 CRUD 권한 없이 GET·POST **200**(0064 단락이 /data 에도 적용).

→ 설계 GO. 구현은 s1(/next): 헬퍼·provisioner·`definedPermissionKeys` 캐시·`CrudPermissionGuard`·역할 권한 조회 + it 매트릭스(파리티·403·부분·단락·자동시드 멱등).

## 6. 구현 실측(2026-06-12 — s1 백엔드)

- 순수 헬퍼 `crud-permission.ts`(`crudPermissionKey/Keys/Name`·`CRUD_ACTIONS`·`crudRequirementsFor` 라우트→동작) 단위 9.
- `CrudPermissionProvisionerRegistry`(shared·PlatformModule 제공)+`AuthCrudPermissionProvisioner`(AuthModule OnModuleInit 등록)+`ManageEntityDefs.saveEntities` created 훅.
- `definedPermissionKeys()` = Authorization 포트 신설·GrantsCache 테넌트 키 `auth:{domainId}:permkeys` read-through(invalidateAll 이 grants+permkeys 동시 무효화·부팅 정리 패턴 추가).
- `CrudPermissionGuard` APP_GUARD(AuthorizationGuard 뒤)·`GET /admin/roles/:id/permissions`(@RequireAdmin·자기 도메인 역할만 404).
- **게이트 green**: build·test **260**(+9 헬퍼)·test:it **209**(★기존 203 파리티 불변 + crud 6: 자동시드 멱등·opt-in 파리티[미정의 무가드 GET 200]·정의 엔티티 일반역할 403·동작별[read 부여 GET 200·create 미부여 POST 403]·super 단락 GET/POST 200·역할 권한 조회)·depcruise 0(246+71)·dist 실재. 死메타 0: 가드·자동 시드를 실 HTTP 로 실측(설정칸만 0 아님).
