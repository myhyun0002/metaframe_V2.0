# 0080 — 데모 빌드 게이트 안정화: Next 정확 핀 + distDir 분리 + 한정 재시도 래퍼

- 날짜: 2026-06-13
- 상태: 채택
- 관련: [ADR 0038](0038-screen-verification-harness-demo-app.md)(데모 호스트 하니스)·CLAUDE §5.2(빌드 레벨 경계 게이트 `demo:check`)·§3.20(의존성 추가)
- 범위: `apps/demo/web` 만(데모 호스트 빌드 배관). L1 패키지(`packages/`) 소스는 0 변경 — 계약(§8.3) 비변경.

## 배경 — `demo:check`(next build)가 비결정적으로 실패했다

화면에 닿는 변경의 빌드 레벨 경계 게이트는 `demo:check`(서비스 `tsc` + 데모 web `next build`)다(CLAUDE §5.2). 그런데 `next build` 가 클린 빌드에서도 ~15% 확률로 다음 류 메시지로 실패했다(실패 페이지는 매번 다름):

```
Cannot find module for page: /<임의 페이지>
Failed to collect page data ...
```

CSS·타입체크·컴파일은 **항상** 성공하고 "Collecting page data" 단계에서만 깨졌다. 즉 진짜 결함이 아니라 빌드 워커 레이스다.

### 실측으로 좁힌 원인 두 가지

1. **업스트림 transient(워커 레이스):** Next 15.5 의 "Collecting page data" 가 멀티 워커로 컴파일된 페이지 모듈을 require 할 때, webpack 의 디스크 쓰기와 워커의 읽기가 가끔 엇갈린다. 버전 회귀가 아니다(15.3.9 도 동일 flaky·15.1.x 는 config ESM 비호환으로 후퇴 불가). `experimental.cpus: 1` 로도 안 잡혔다.
2. **dev↔build 산출물 공유(근본):** `next dev`(데모 web·:4001)와 `next build`(게이트)가 **같은 `.next` 폴더를 공유**했다. dev 를 켜둔 채 게이트를 돌리면 두 프로세스가 매니페스트를 서로 덮어써 `routes-manifest` ENOENT·`next.config.compiled.js` ESM 에러가 폭증했다 — 위 1번보다 훨씬 잦은 실패 원인.

## 결정

세 가지를 함께 적용한다.

### 1. distDir 분리 — build 는 `.next-build`, dev 는 `.next`

`next.config.ts` 의 `distDir` 을 환경변수로 오버라이드 가능하게 한다:

```ts
distDir: process.env.NEXT_DIST_DIR || '.next',
```

build 래퍼가 `NEXT_DIST_DIR=.next-build` 를 주입해 돌린다. dev 는 env 없이 기본 `.next` 를 그대로 쓴다. **dev 를 켜둔 채 빌드 게이트를 돌려도 두 산출물이 영구히 안 겹친다** — 근본 원인 2를 제거한다. `.next-build/` 는 `.gitignore` 에 등록한다.

### 2. 한정 재시도 래퍼 — `scripts/build-resilient.mjs`

남은 업스트림 transient(원인 1)만 잡는 얇은 래퍼로 `next build` 를 감싼다. 데모 web 의 `build` 스크립트를 `next build` → `node scripts/build-resilient.mjs` 로 바꾼다.

- 매 시도 전 산출물(`.next-build`)을 비워 클린 빌드를 보장한다(레이스는 클린에서도 나므로 상태 누적 차단).
- 성공이면 즉시 종료.
- 실패 시 **출력이 transient 시그니처와 일치할 때만** 재시도한다(최대 4회). 시그니처: `Cannot find module for page`·`Failed to collect page data`·`PageNotFoundError`.
- **시그니처가 다른 실패(타입 에러·컴파일 에러 등)는 재시도 없이 즉시 그대로 종료** — 진짜 결함을 절대 가리지 않는다(가짜 green 방지).

### 3. Next 정확 핀 — `15.5.19`

데모 web 의 `next` 의존을 `^15.1.0` → `15.5.19` 로 정확 핀한다(§3.20). 빌드 거동이 마이너 사이에서 흔들리므로 게이트의 결정성을 위해 범위가 아닌 한 점으로 고정한다. 데모 전용 의존이라 L1 계약·소비 서비스(L2)에 영향 없다.

## 검증

distDir 분리 후, **dev(:4001)를 켜둔 채** `demo:check` 를 3회 연속 돌려 전부 green:
- 3회 모두 `✓ Compiled successfully` + `Generating static pages (8/8)`, BUILD_ID·라우트 정상.
- **재시도 발동 0회** — distDir 분리만으로 transient 가 사실상 사라졌다(원인 2가 지배적이었음을 시사). 래퍼는 잔여 원인 1에 대한 안전망으로 남긴다.
- `.next`(dev)와 `.next-build`(게이트)가 분리 생성됨을 확인.

L1 완료 게이트도 함께 green: build·dist 실재·depcruise(L2 참조 0·89 modules)·test 280·test:it 223.

## 운영 규칙

- **dev 를 켜둔 채 빌드 게이트를 돌려도 된다** — distDir 분리로 충돌이 제거됐다(이전의 "dev 끄고 build" 회피책은 불필요).
- 게이트 실패가 transient 시그니처면 래퍼가 자동 흡수한다. 그 외 실패는 진짜 결함이니 그대로 본다.

## 대안 검토(기각)

- **`next` 버전 후퇴(15.1.x):** config ESM 비호환으로 불가.
- **`experimental.cpus: 1`:** transient 안 잡힘(실측).
- **래퍼만(distDir 분리 없이):** dev↔build 공유 손상(원인 2)을 못 막는다 — 게이트를 dev 끈 상태로만 돌려야 하는 제약이 남는다. 분리가 근본.
