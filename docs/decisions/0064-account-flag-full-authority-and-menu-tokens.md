# 0064 — 계정 플래그 전 권한 단락 + @super/@admin 메뉴 토큰 [L1]

> 상태: 채택 · **구현 완료(2026-06-12 — 접근 계층)** · 날짜: 2026-06-12 · 스펙: [2026-06-12-b2b-multitenant](../specs/2026-06-12-b2b-multitenant.md)
> 관련: [0059 is_super/is_admin 스코프 안전](0059-super-admin-scope-safety.md)·[0060 위임 경계](0060-delegation-boundary.md)·[0053 RBAC 4계층](0053-rbac-four-layers.md)

## 1. 맥락

B2B 데모 검증에서 드러난 결함: super/admin 계정이 "도메인 운영자"인데도 일반 역할이 없으면 그 도메인의 메뉴·화면·버튼이 안 보이고 막힌다. 운영자는 *자기 운영 범위 안에서* 모든 것을 할 수 있어야 한다. 또 super 콘솔·도메인 관리 메뉴는 권한 있는 계정에게만 보여야 하는데, 일반 역할 이름으로는 "플래그 보유자만"을 표현할 수 없었다.

핵심 불변(0059): **플래그는 "무엇을 할 수 있나"(권한)만 가르고, "어느 데이터를 보나"(domain scope·row scope)는 절대 풀지 않는다.** 격리는 테넌트 컨텍스트가 단일 경로로 강제한다.

## 2. 결정

### ① 접근 계층 전 권한 단락 — hasRole/hasPermission

도메인 순수 함수에 `PrincipalFlags{isSuper,isAdmin}` 를 더한다(`AuthPrincipal` 이 구조적으로 만족). `isSuper || isAdmin` 이면 권한 체크를 **단락(true)** 한다 — 단일 출처(`grants.ts`)에서 한 번만.

- `hasRole(grants, roles, flags?)` — super/admin 은 일반 역할 항목을 역할 없이 전부 통과.
- `hasPermission(grants, key, flags?)` — super/admin 은 못 가진 권한 키도 통과.
- `filterByPermission(items, grants, flags?)`·`filterTreeByAuthority(nodes, grants, flags?)` 가 같은 규칙을 메뉴 트리·버튼에 적용.

적용 지점(전부 principal 을 넘긴다): 메뉴 트리 인터셉터(①)·화면/데이터 가드(②)·화면 메타 버튼 인터셉터(④')·액션 가드(④). `flags` 는 **옵셔널** — 미전달이면 단락 없음(인증 미도입·기존 2인자 호출 파리티).

### ② @super/@admin 메뉴 토큰 (메타 주도 가시성)

`menus.authority` 항목에 특수 토큰을 도입한다(단일 출처 상수 `SUPER_AUTHORITY='@super'`·`ADMIN_AUTHORITY='@admin'`):

- `@super` → is_super 계정만
- `@admin` → is_admin 또는 is_super 계정
- 일반 역할 → 그 역할 보유 \|\| is_super \|\| is_admin(전 권한 단락)
- `authority=null/[]` → 무제한(누구나)

여러 항목은 OR(하나라도 만족 노출). 데모 시드: super-console `['@super']`·domain-admin `['@admin']`. 분기 없이 `authorityItemAllows` 한 곳의 토큰 룩업으로 해석(§3.2).

### ③ 데이터 격리 불변 (★단락은 권한만)

단락은 `hasRole`/`hasPermission`(권한 체크)에만 작용한다. `tenant.domainId()` 스코프·`buildRowScope` 는 손대지 않는다. admin 은 활성 도메인을 못 바꾼다(홈 고정·super 만 전환·0059). 따라서 **admin 이 전 권한이어도 자기 도메인 데이터만 본다** — it 로 둘 다 증명(플래그 admin 이 역할 밖 화면을 통과하지만 GET /data 는 자기 도메인 2행만·타 도메인 1행·타 도메인 메뉴 격리).

## 3. 위임 경계(0060)와의 관계 — admin 은 여전히 "가진 것만 위임"(미해결 갈림길)

C 받아쓰기는 "위임도 admin 전 권한이라 `permissionsBeyondGrants(isAdmin)=빈 집합`"을 지시했다. 그러나 이는 다음을 동시에 깨뜨린다:

1. **기존 test:it 195 파리티** — S3(`delegation-boundary`)·S4b(`admin-accounts`)가 **is_admin 위임자**에게 초과 부여 시 **403** 을 단언한다(4개 단언). isAdmin 단락 시 403→200 으로 뒤집혀 파리티가 깨진다.
2. **ADR 0060 §④** — "super 만 위임 면제·admin 은 가진 것만"을 정면으로 폐기한다.
3. **권한 상승 경로** — admin 이 *자기가 갖지 않은 권한*을 역할에 달 수 있게 된다(escalation). 데모 admin 은 어차피 `admin` 역할(전 권한)을 가져 실차이는 없고(단락은 중복), 단락을 켜면 *부분 권한 admin* 에게 escalation 이 열린다.

세 가지가 모두 브리프의 멈춤 조건(보안 의심·195 파리티 깨짐·확정 안 된 갈림길)이다. 따라서 **위임 경계는 0060 그대로(admin 도 가진 것만 위임) 유지**하고, `permissionsBeyondGrants`·`ManageDomainAccountsService` 는 손대지 않는다. 접근 계층(메뉴/화면/버튼/액션)만 단락한다.

→ **열린 결정**: "admin 도 위임 면제(전 권한)"로 갈지는 사용자 판단. 가려면 (a) S3/S4b 위임자를 비-플래그 위임자로 바꿔 경계를 살리거나 단언을 뒤집고, (b) 0060 §④ 를 이 ADR 로 개정(supersede)하고, (c) escalation 을 수용하는 근거를 남긴다. 본 ADR 은 그 전까지 **접근=전 권한 / 위임=가진 것만** 으로 못 박는다.

## 4. 기각

- **단락을 grants 에 "전 권한" 가짜 키로 굽기**: grants 는 실제 부여만 담는 사실 출처여야 한다(감사·표시). 플래그 단락은 판정 시점에만 적용한다.
- **가드/인터셉터마다 `if(isSuper||isAdmin)` 분기**: 단일 출처(`grants.ts`)에 모으고 호출처는 principal 만 넘긴다(§3.2·§3.5 — 분기 분산 금지).
- **@super/@admin 을 예약 역할 행으로**: 토큰은 역할이 아니라 *계정 플래그 해석*이다 — 역할 테이블에 두면 부여/회수 대상이 돼 의미가 흐려진다. authority 문자열의 해석 규칙으로 둔다.

## 5. 계약 영향

- `Authorization.hasRole/hasPermission` 에 **옵셔널** 3번째 인자 `flags?: PrincipalFlags` 추가 — 기존 2인자 호출 전부 유효(비파괴 additive). 포트는 exports 맵에 있으나 시그니처 호환(L2 영향 0). `grants.ts` 순수 함수(`filterTreeByRoles`→`filterTreeByAuthority` 개명·내부 비공개)·신규 `PrincipalFlags`·`SUPER_AUTHORITY`/`ADMIN_AUTHORITY` 상수는 내부.
- 메뉴 토큰은 `menus.authority` 의 **값 규약** 변화(@-접두 토큰) — 메타 스키마·시드 형상 불변(여전히 `string[]`). 기존 역할명 authority 동작 불변.
- **L2 통보**: 인증+멀티테넌트 묶음(0052~0064)에 합류(도메인 중립·비파괴 additive·사용자 지시 후 발송). @토큰 도입과 플래그 단락은 켜는 순간 super/admin 가시성·통과가 넓어지는 방향(축소 0).

## 6. 실측

- 단위 +6(`grants.spec`): @토큰 가시성·일반역할 단락·flags 미전달 파리티·hasPermission 단락·트리 토큰/단락. → `npm test` 250.
- it +5(`flag-authority.int-spec`): @super/@admin 토큰 메뉴·역할 밖 화면 가드 통과(admin 200/일반 403)·버튼 전부 노출(super)·액션 requiredPermission 통과(admin)·**★데이터 격리 불변(admin=A 2행만·B 격리·타 도메인 메뉴 격리)**. → **test:it 195 파리티 불변 + 5 = 200**. 死메타 0(플래그·@토큰이 응답을 실제로 바꿈을 실측).
