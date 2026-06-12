# 0081 — API ETag 비활성화 + 부트스트랩 HTTP 기본값 헬퍼

- 날짜: 2026-06-13
- 상태: 채택
- 관련: §8.3(공개 API 계약)·§8.4(기본값과 재정의)·§7.6(명시적 실패 안내)·[ADR 0052](0052-auth-baseline-session-rbac.md)(세션 인증)
- 계약(§8.3): **신규 export `applyMetaframeHttpDefaults`(additive)** + **API 응답에서 ETag 헤더 제거(비파괴)**. L2 통보 대상.

## 배경 — 일부 화면이 "서버에 연결하지 못했어요"로 깨졌다

데모에서 super 로그인 후 `/roles`·`/settings/entities` 가 §7.6 연결 실패 메시지를 띄웠다(같은 종류의 `/accounts`·`/settings/sample_doc` 은 정상). 화면마다 되고 안 되고가 일관되지 않았다.

### 실측으로 규명한 인과 사슬 (전부 재현 확정)

1. 백엔드 직접 호출(super 세션 curl)은 `/admin/roles`·`/entities/grid` 포함 **4 엔드포인트 전부 HTTP 200·정상 데이터** — 백엔드·권한·라우트는 결함 없음.
2. express 가 모든 GET JSON 응답에 **weak ETag**(`W/"f7-..."`)를 자동 부착한다. 응답에 `Cache-Control` 이 없어 브라우저가 휴리스틱 캐싱 후 `If-None-Match` 로 조건부 재요청한다.
3. 변경이 없으면 백엔드가 **`304 Not Modified`**(본문 없음)를 반환한다 — curl 로 200→304 재현(`If-None-Match` 재요청 시 304). `/admin/roles`·`/admin/accounts` **둘 다** 304가 재현된다.
4. 프론트 클라이언트(`@metaframe/web` 의 `request`)는 `if (!res.ok) throw` 로 비-2xx 를 실패 처리한다. **304는 `res.ok=false`** 라 throw → 화면이 catch → "서버에 연결하지 못했어요".

즉 **모든 화면이 동일하게 취약**하고, 화면별 200/304 차이는 그 시점 브라우저의 ETag 캐시 상태일 뿐이다("일관성 없음"의 정체). 코드·백엔드 결함이 아니라 HTTP 캐싱 계층의 잠복 함정이다.

## 결정 — 백엔드 express ETag 를 끈다 (L1 부트스트랩 기본값)

metaframe API 응답은 **세션 인증·동적·권한별**이라 HTTP 조건부 캐싱(ETag/`If-None-Match`/304)이 본질적으로 부적절하다(캐시 이득 사실상 0, 304 함정만 생성). ETag 를 끄면 항상 200+본문이라 조건부 304 경로 자체가 사라진다 — **304를 만드는 쪽을 제거**하는 근본 해결이다(클라이언트는 무변경).

모든 L1 백엔드 소비자(데모·L2)가 동일하게 필요하므로 L1 이 부트스트랩 기본값으로 제공한다(§8.4):

```ts
// @metaframe/backend (신규 export)
export function applyMetaframeHttpDefaults(app: NestExpressApplication): void {
  app.set('etag', false);
}
```

소비 앱의 `main.ts` 가 `NestFactory.create<NestExpressApplication>()` 직후·`listen` 전에 1회 호출한다. 향후 공통 HTTP 하드닝(cors·body limit 등)도 이 한 지점에 모은다.

### 死메타0 — 설정이 런타임에 먹힘을 it 로 고정

`auth-session.int-spec.ts` 가 데모·L2 부트스트랩과 동형으로 `applyMetaframeHttpDefaults(app)` 를 적용하고, GET 응답에 **etag 헤더가 없음**을 단언한다(`expect(res.headers.get('etag')).toBeNull()`). express 기본이 ETag on 이므로 부재 = 헬퍼가 실제로 적용됨. test:it 224(+1).

## 계약 영향 (§8.3) — L2 통보

- **신규 export `applyMetaframeHttpDefaults`** — additive. 기존 표면 불변.
- **API 응답에서 ETag 헤더 제거** — 비파괴(캐싱 최적화 약화일 뿐 동작 안전). 오히려 304 오인 버그를 제거한다.
- **소비측(L2) 이전**: `main.ts` 의 `NestFactory.create` 를 `<NestExpressApplication>` 로 받고 `applyMetaframeHttpDefaults(app)` 를 호출한다. 호출하지 않아도 앱은 동작하나 동일한 304 함정이 잠복한다 — 호출 권장.

## 대안 검토 (기각)

- **클라이언트 `apiFetch` 에 `cache: 'no-store'`:** web 단일 지점에서 조건부 요청을 막아 304 를 회피한다. 가볍지만 서버는 여전히 304 를 줄 수 있어 web 이외 클라이언트엔 함정이 남는다 — 근본이 아니다.
- **클라이언트 `request` 가 304 를 관대 처리:** 304 는 본문이 없어 JSON 을 만들 수 없다. 캐시 본문을 클라가 들고 있지 않으면 무의미 — 부적절.
- **API 에 `Cache-Control: no-store` 부여:** 304 를 줄이지만 ETag 자체는 남아 일부 조건부 경로가 잔존할 수 있다. ETag off 가 더 명확한 단일 차단.
