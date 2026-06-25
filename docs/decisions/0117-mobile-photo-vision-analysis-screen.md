# 0117 — 사진→AI 분석 화면 (범용 비전 분석 메커니즘 · raw fetch · 파일 업로드)

상태: **구현 완료(2026-06-25·p1 VisionModule·p2 화면)** · 관련 스펙 [2026-06-25-mobile-detail-polish-and-photo-ai](../specs/2026-06-25-mobile-detail-polish-and-photo-ai.md) ·
선행 [ADR 0113](0113-mobile-app-framework-ionic-react.md)(모바일 셸)·[ADR 0116](0116-mobile-app-visual-redesign-and-tab-nav.md)(모바일 비주얼)
공개 계약(§8.3): `@metaframe/backend` exports(`VisionModule`)·새 HTTP `POST /vision/analyze`·`api_credential` provider `anthropic`·`@metaframe/app` 클라이언트 helper — **전부 additive(신규 표면)**

## 맥락

모바일 앱에 "사진 촬영/업로드 → AI 분석 → 결과 보기" 화면을 추가한다. 이미지를 비전 모델에 보내 분석 텍스트를
받아 보여주는 흐름이다. 이건 특정 도메인(영수증·식물·의료 등)에 매이지 않은 **범용 메커니즘**이다 — 어떤 사이트든
"이미지를 올려 AI 해석을 받는" 화면을 올릴 수 있다(§0). 따라서 L1 자산으로 둔다.

핵심 제약:
- **크레덴셜(§3.3)**: `api_credential` 값은 어시스턴트가 절대 조회·출력·로그하지 않는다. 앱은 런타임에
  `CredentialStore`(포트)로만 키를 읽는다. 키·이미지 원문·외부 응답 원문을 로그에 찍지 않는다(개수·크기·요약만).
- **L1/L2 경계(§8.1)**: 카메라/업로드·AI 호출은 메커니즘이다. "무엇을 분석하나"(분석 프롬프트의 도메인 의미)는
  L2 가 주입한다. L1 코드·이름·문서에 도메인색이 없어야 한다(`vision`·`analyze`·`image` 같은 중립 이름만).
- **화면 검증 한계(§5.2)**: 비주얼·실기기는 데모 앱 preview(:4002)에서 사용자가 확인한다.

## 결정

### 1. 입력 = 파일 업로드(HTML `<input type=file>` + capture)

네이티브 카메라 플러그인(`@capacitor/camera`)을 **쓰지 않는다**. 대신 표준 `<input type="file" accept="image/*"
capture="environment">` 로 받는다.

- **근거**: ① 데모 preview(:4002 브라우저)·실기기 둘 다 동작(死메타0 검증이 preview 에서 바로 됨) ② 새 네이티브
  의존성 0 — 이 repo 의존성은 모든 L2 에 퍼진다(§3.20 가장 보수적). ③ `capture="environment"` 속성이
  모바일에서 후면 카메라 촬영을 자연히 연다(브라우저는 파일 선택). ④ 도메인색 0.
- 선택 이미지는 클라가 base64(data URL)로 읽어 백엔드에 보낸다. 큰 이미지는 클라에서 긴 변 상한으로 다운스케일
  (캔버스)해 전송 크기를 줄인다(외부 비전 모델 토큰·요청 크기 절감). 상한은 출처 주석 단 이름 붙은 상수(§3.6).
- 기각: `@capacitor/camera` — preview 에선 안 돌아 死메타 검증 불가·L2 전체에 네이티브 의존성 전파. 실수요(네이티브
  촬영 UX)가 모이면 L2 가 포트 구현으로 붙이거나 별도 `/design`.

### 2. AI 연동 = raw fetch `/v1/messages` (의존성 0 · CredentialStore · claude-opus-4-8)

공식 SDK(`@anthropic-ai/sdk`)를 들이지 않는다. 백엔드 out-어댑터가 표준 `fetch` 로 Anthropic Messages API
(`POST /v1/messages`)를 직접 친다.

- **근거**: 단발 비전 호출 하나에 SDK 의존성(+그 전이 의존성)을 모든 L2 에 퍼뜨릴 이유가 없다(§3.20). 요청 형상이
  단순하고(이미지 base64 블록 + 텍스트 + 모델/토큰) 타입은 좁은 interface 로 명시(§3.13)하면 충분하다.
- 키는 `CredentialStore.get('anthropic', 'default')` 로만 읽어 `x-api-key` 헤더에 싣는다(어댑터 밖으로 새지
  않음·§3.3). provider=`anthropic`·name=`default` 는 명명 상수.
- 모델·엔드포인트·max_tokens·이미지 다운스케일 상한은 **출처 주석 단 이름 붙은 상수**(§3.6 — 외부 고정 선택값):
  `model = 'claude-opus-4-8'`(최신 비전 가능 모델)·`anthropic-version` 헤더·`max_tokens`(결과 길이 상한). 베이스
  URL 만 환경 재정의 가능(`ANTHROPIC_BASE_URL`·기본 `https://api.anthropic.com`·프록시/게이트웨이용·`.env.example` 등록).
- 요청 본문: `messages:[{role:'user', content:[{type:'image', source:{type:'base64', media_type, data}}, {type:'text', text: prompt}]}]`.
  응답에서 첫 `text` 블록을 결과로 뽑는다(좁은 파싱·`as` 는 경계에서만·§3.13). `stop_reason` 가드 후 content 접근.
- 기각: `@anthropic-ai/sdk` — 의존성 1 추가가 단발 호출엔 과함(§3.20·사용자 확인). 필요해지면(스트리밍·툴·재시도
  로직이 진짜 필요) 그때 ADR 로 전환.

### 3. 모듈 구조 = opt-in `VisionModule` (헥사고날 · platform 형제)

기존 `actions`(범용 서버 액션)·`query-exposure`(범용 쿼리 노출) 선례를 따라, 비전 분석도 **opt-in 모듈** 하나로
가둔다. 소비 앱이 모듈을 import 해야 켜진다(미import=비활성).

- **domain/port/out `VisionAnalyzer`**: `analyze(input: VisionInput): Promise<VisionResult>` — AI 제공자 추상화
  (순수 인터페이스·프레임워크 무지). `VisionInput`={이미지(media_type+base64)·프롬프트}·`VisionResult`={텍스트·모델·
  mock 여부}.
- **application `AnalyzeImageUseCase`**: ① `CredentialStore` 로 키 존재 확인 ② 키 있으면 `VisionAnalyzer` 실호출
  ③ 키 없으면 **mock 결과 + 키 설정 안내**(死메타 회피 — 화면이 늘 동작·키 없을 때도 3상태가 깨지지 않음). 부분
  실패·외부 오류는 행동 가능한 메시지로 격리(§3.12). 로거는 경계에 milestone/실패만(키·이미지·응답 원문 금지·§3.4).
- **adapter/out `AnthropicVisionAdapter implements VisionAnalyzer`**: §2 의 raw fetch. CredentialStore 주입.
- **adapter/in/web `VisionController`**: `POST /vision/analyze` — 본문 `{ imageBase64, mediaType, prompt? }` →
  `AnalyzeImageUseCase` 위임만(비즈니스 로직 없음·actions.controller 동형). 응답 `VisionResult`.
- 분기 대신 데이터/구현체로 확장(§3.2·§3.10): 다른 제공자가 필요하면 `VisionAnalyzer` 새 구현체를 등록(if/switch 0).

### 4. 화면 = 데모 호스트 화면(3상태) + L1 컴포넌트 재사용

화면 자체는 `apps/demo-app/src/screens/` 에 데모 화면으로 둔다(L2 가 하는 일의 시연·glob 등록·모바일 표면 메뉴
메타). built-in 모바일 메타 템플릿(resourceUrl→코드 0)은 여전히 다음 트랙(YAGNI·ADR 0113 §3). L1 이 제공하는 것:

- **3상태(§7.5)**: ① 촬영 전 — `EmptyState`(원형 아이콘·안내·"사진 선택" CTA가 파일 input 트리거) ② 분석 중 —
  `SkeletonList`(시머) ③ 결과 — 카드에 분석 텍스트 + (mock 이면 "데모 결과·키 설정 안내" 배지) · 에러 — §7.6 3요소
  (무엇이·왜·복구). 전부 시안 결의 기존 모바일 컴포넌트·토큰만 참조(§7.1).
- **클라 helper(@metaframe/app·additive)**: `MetaClient` 에 `analyzeImage(input)`(apiFetch 기반·`/vision/analyze`
  POST·`credentials:'include'`) 한 메서드. 이미지 다운스케일 순수 유틸도 여기(테스트 가능·§3.14).
- 메뉴 메타: 모바일 표면 화면 1건(시드·표면 코드 또는 `*`·ADR 0115). 중앙 FAB(`primaryAction`)가 이 화면을 열도록
  데모가 연결할 수도 있다(촬영=주요 행동).

## 메타 / 계약 (공개 API §8.3)

| 표면 | 변경 | 호환 |
|------|------|------|
| `@metaframe/backend` exports | `VisionModule`(+ `VisionAnalyzer` 포트·`VisionInput`/`VisionResult` 타입) | additive(신규 export·opt-in) |
| HTTP | `POST /vision/analyze` 신규 | additive(신규 경로) |
| `api_credential` | provider `anthropic`·name `default` 행 사용(값=사용자/L2 가 넣음·어시스턴트 접근 0) | additive(신규 provider 값·스키마 0) |
| 환경변수 | `ANTHROPIC_BASE_URL`(선택·기본 공식 API) | additive(`.env.example` 등록) |
| `@metaframe/app` | `MetaClient.analyzeImage` + 이미지 유틸 | additive(신규 메서드) |

전부 additive — **호환 불가 변경 없음**. 신규 표면이라 L2 통보는 "새 기능 출시" 안내(사용자 지시 후·기존 묶음 합류
가능). 스키마 변경 0(§3.19).

## 대안 (기각)

- **`@capacitor/camera`(네이티브 카메라)**: preview 死메타 검증 불가·L2 전체 네이티브 의존성 전파. 파일 업로드로
  대체(§1). 기각.
- **`@anthropic-ai/sdk`**: 단발 호출에 의존성 과함(§3.20). raw fetch 로 대체(§2). 기각.
- **ActionRegistry(`POST /actions/:key`) 재사용**: 액션은 작은 logic 디스패치용(본문=자유 JSON). 큰 base64 이미지
  입력 + 3상태 결과 + 제공자 어댑터는 전용 모듈이 경계가 또렷하다(§3.7·§3.10). 전용 `VisionModule` 채택.
- **키 없을 때 화면 비활성/숨김**: 死메타·깡통(§2). mock 결과 + 키 설정 안내로 늘 동작하게 한다.

## 결과

스키마 0·새 의존성 0·계약 전부 additive. 死메타0(키 있으면 실연동·없으면 mock+안내가 *실제* 동작·3상태가 *실제*
로 뜸). 크레덴셜 비노출(§3.3) — 어시스턴트는 키를 만지지 않고 앱이 CredentialStore 로만 읽는다. L1/L2 경계 유지
(비전=메커니즘·도메인 의미는 L2 프롬프트). 구현=스펙 슬라이스 p1(백엔드 VisionModule)·p2(앱 화면+클라). 시각·실
연동 검증=데모 앱(사용자·§5.2).
