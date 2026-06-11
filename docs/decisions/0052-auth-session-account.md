# 0052 — 인증 baseline: 서버 세션(Redis)·argon2id 계정·AuthStrategy 확장점 [L1]

> 상태: 채택 · **백엔드 구현 완료(2026-06-11 — web 로그인(0054)은 후속)** · 날짜: 2026-06-11 · 스펙: [2026-06-11-auth-rbac](../specs/2026-06-11-auth-rbac.md)
> 관련: [0033 멀티테넌트 골격](0033-multi-tenancy-skeleton.md)(TenantContext — §3 승격 트리거 발동)·[0039 StandardOrmEntity](0039-standard-orm-entity-base.md)·[0053 RBAC](0053-rbac-four-layers.md)·[0054 web](0054-web-login-and-guards.md)

## 1. 맥락

baseline H(인증/계정/권한)는 의도적 deferred 였고 예약 스키마(authority·creator/updater)만 있었다. 멀티유저·외부배포 전 단계로, L1 범용 인증 프레임워크 + 동작하는 baseline 을 설계한다. 확정 원칙(사용자 위임): 세션 기반·Redis 재사용·argon2id·CSRF 방어·AuthStrategy 포트 확장점.

## 2. 결정

### ① 세션 = express-session + 자체 RedisSessionStore (ioredis 재사용)

- **express-session 1.19** 채택 — NestJS 공식 세션 패턴·20년 검증 표준. 보안 민감 코드(쿠키 서명·세션 수명주기)를 자체 구현하지 않는다.
- 세션 스토어는 **자체 `RedisSessionStore`** — express-session `Store` 서브클래스(`get`/`set`/`destroy`/`touch`), **기존 ioredis 클라이언트 재사용**(새 인프라 0). 키 ~~`auth:{domainId}:sess:{sid}`~~ → **`auth:sess:{sid}`(테넌트 비의존)로 정정**([0061](0061-account-role-permission-http.md) §3 — 요청-해석 테넌트 도입 후 세션 mw 가 바인딩 전에 돌아 read/write 키가 갈리던 버그·sid 전역 유일이라 테넌트 스코프 원래 무의미). TTL=세션 만료.
- 쿠키: HttpOnly+Secure(env)+SameSite=Lax·기본명 `mf.sid`. 만료 = rolling idle 3600초 기본(env). 로그인 성공 시 `session.regenerate`(고정 공격 방지)·로그아웃 `destroy`.
- 세션 페이로드 최소 `{ userId, domainId, csrfSecret }` — 권한은 세션에 굽지 않는다(0053 grants 캐시 — 변경 즉시 반영).

### ② 비밀번호 = argon2(argon2id) 0.44

- `argon2.hash` 기본이 argon2id + 개발팀 권장 보안 파라미터 내장(README 실측: "For password hashing, there is no need to modify them") — 파라미터 튜닝 없이 기본값 사용.
- 정책: 최소 8자(env)·최대 128자(해시 DoS 상한)·연속 실패 5회→15분 잠금(env·users.failed_login_count/locked_until).

### ③ CSRF = SameSite=Lax + synchronizer token (라이브러리 0)

- 세션에 `crypto.randomBytes(32)` 토큰 저장·`GET /auth/me` 동봉·쓰기 요청은 `X-CSRF-Token` 헤더를 `timingSafeEqual` 비교. OWASP 1순위 패턴(stateful 세션 보유 시).

### ④ AuthStrategy 포트 = 레지스트리형 확장점 (§8.2)

- `AuthStrategy { key; authenticate(input): Promise<AuthPrincipal | null> }` — 키→전략 맵(ActionRegistry 동형·분기 0). baseline = `LocalPasswordStrategy`. L2 는 OIDC/SAML/SSO/JWT 전략을 register 로 추가 — 세션 수립·쿠키·CSRF·grants 는 전략 밖 공통이라 **L1 수정 0**.

### ⑤ 계정 = users (StandardOrmEntity 상속)

- login_id(unique(domain_id, login_id))·name·password_hash(null=외부 전략 계정)·status(active|disabled)·failed_login_count·locked_until·last_login_at. 테넌트 스코프·creator/updater·타임스탬프는 베이스 상속.
- 테넌트 바인딩: 로그인 시 TenantContext 테넌트의 users 만 조회·세션에 domainId 각인·요청마다 세션 domainId=현재 테넌트 검증(불일치 401).

### ⑥ TenantContext 포트 shared 승격

- auth 가 두 번째 소비자 — ADR 0033 §3 이 미리 정의한 승격 트리거 발동. **포트(인터페이스+토큰)만 shared 이동**, StaticTenantContext 어댑터·domains 영속은 platform 잔류(shared→platform 역의존 0). 내부 경로라 계약 비파괴.

### ⑦ AuthModule = opt-in 모듈 (비파괴 기본값 §8.4)

- 신설 `auth` 모듈(헥사고날 — 스펙 §6). **import 한 호스트만 인증 활성**(APP_GUARD 전역 Guard + @Public 예외). 미도입 호스트 = 현행 무인증 그대로 — 프레임워크 추가 자체는 순수 추가.
- HTTP 신설: `POST /auth/login`(실패 401 단일 문구 — 계정 존재 노출 금지·잠금 423)·`POST /auth/logout`(멱등)·`GET /auth/me`.
- 멱등 시드 `seedAuthAdmin` 신설 — 공개 시드 헬퍼 6종째(admin 역할+초기 관리자·존재 시 불변).

## 3. 실측 근거 (2026-06-11)

- **npm 레지스트리**: argon2 0.44.0 · express-session 1.19.0 · connect-redis 9.0.0 · csrf-csrf 4.0.3.
- **connect-redis v9 README**: node-redis(`redis`) 전용 명시·ioredis 언급 0(grep 0건) — 이 repo 는 ioredis(메뉴 캐시) 사용이라 도입 시 Redis 클라이언트 이중화 필요 → 기각 근거.
- **argon2 README**: argon2id 기본·권장 파라미터 내장 확인.
- **csrf-csrf v4(context7)**: doubleCsrf HMAC 더블 서밋·getSessionIdentifier 필수 — stateless 용도 확인(우리 상황과 불일치).
- 행 수준 scope 실측은 [0053 §3](0053-rbac-four-layers.md) — it 스파이크 4/4 통과.

## 4. 기각

| 안 | 기각 사유 |
|---|---|
| **connect-redis** | v9 = node-redis 전용(실측) → 클라이언트 이중화 = §3.20 위반. 자체 스토어는 4메서드 소형·기존 ioredis 재사용 |
| **csrf-csrf 패키지** | stateless 더블 서밋용 — stateful 세션 보유 시 synchronizer token 이 OWASP 1순위·의존 0 |
| **JWT baseline** | 무상태 토큰은 즉시 폐기(로그아웃·잠금) 불가·갱신 복잡. 서버 세션이 어드민에 표준·Redis 이미 보유. JWT 는 AuthStrategy 로 L2 가 선택 가능 |
| **@nestjs/passport** | passport 추상화는 세션 직렬화 계층이 겹치고 의존 +2(passport·전략별). 전략 추상화는 자체 AuthStrategy 포트가 더 작고 L1 확장 모델(레지스트리)과 일관 |
| **세션 미들웨어 자체 구현** | 보안 민감(서명·수명주기) 코드 재발명 금지 — 검증된 표준 사용 |
| **SameSite=Strict** | 외부 링크 진입 시 세션 미동봉 UX 저해 — Lax+토큰 2중이면 충분 |
| **roles 세션 저장** | 권한 변경이 재로그인까지 미반영 — grants 캐시(무효화)로 즉시 반영 |

## 5. 계약 영향 (§8.3) · L2 통보 메모 (발송 보류)

- 신규 표면 전부 **순수 추가**: AuthModule·/auth/*·users 스키마·seedAuthAdmin·env 키. **단, AuthModule 을 켜는 행위는 그 호스트의 전 라우트를 Guard 뒤로 옮긴다**(기존 무인증 호출 401) — 순수 추가가 아닌 유일 지점이며 opt-in 이라 소비측이 시점을 소유한다.
- 이전 방법: ① 켜기 전 로그인 연동 준비(seedAuthAdmin→로그인→세션 쿠키) ② @Public/공개 경로 설정으로 점진 전환 ③ 미도입 유지 시 영향 0.
- **L2 통보 메모(도메인 중립·발송 보류 — 설계 확정 후 구현과 함께 발송)**: "metaframe 에 opt-in 인증 모듈이 추가된다. 미도입 시 영향 0. 도입 시 전 라우트 인증 필수·로그인/세션/CSRF 연동 필요 — 마이그레이션 가이드는 스펙 2026-06-11-auth-rbac §8."

## 6. 의존성 추가 (§3.20)

- `argon2`(비번 해시 — 표준 라이브러리 대체 불가·레퍼런스 구현 바인딩)·`express-session`(+`@types/express-session`) — NestJS 공식 패턴·검증 표준. 둘 다 L2 전파 전제로 보수 판단(다운로드·유지보수·보안 이력 검증 완료). 그 외 추가 0(CSRF·세션 스토어 자체 구현).
- 구현 시 dev 전용 추가(런타임·L2 전파 0): `@types/express`(세션 미들웨어 타입)·`@nestjs/platform-express`(통합 테스트가 실제 HTTP 리슨 — 기존 트리에 이미 존재하던 것을 명시 선언). argon2 는 Node25 환경 install+hash/verify 실측 통과(2026-06-11).
