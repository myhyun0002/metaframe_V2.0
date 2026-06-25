# 모바일 앱 디테일 마감(시안 픽셀) + 사진→AI 분석 화면 (신규)

> **상태: 구현 완료(2026-06-25)** — s1·s2(디테일 마감 D1~D12)·p1(VisionModule 백엔드)·p2(사진→AI 화면) 완주.
> 게이트 green·preview(:4002·CDP) 런타임 확인. 시안 01~07 픽셀 미감 대조는 사용자 몫(§5.2). 커밋 e3ed404·98fcb60·aa7674c·784a471.

> **설계(코드 0)** · 시각 SSOT = `design_handoff_mobile_shell/`(README + `App Redesign.dc.html` 7화면 픽셀 마크업).
> 시안이 항상 우선 — 재해석·변형·"개선" 금지(fidelity 최우선·시안 README §0).
> 관련: [ADR 0116](../decisions/0116-mobile-app-visual-redesign-and-tab-nav.md)(모바일 비주얼·이 스펙이 더 충실히 실행) ·
> [ADR 0115](../decisions/0115-surface-separation-model-v2.md)(표면 분리) ·
> [ADR 0117](../decisions/0117-mobile-photo-vision-analysis-screen.md)(사진→AI·신규) ·
> 선행 스펙 [2026-06-24-mobile-app-redesign](2026-06-24-mobile-app-redesign.md).

## 1. 목적

모바일 앱 재설계(s1~s5·ADR 0116)는 구조는 섰으나 **시안 픽셀 충실도가 덜 찬** 디테일 결함이 있고, 시안에 없던
신규 화면(사진→AI)이 필요하다. 이 스펙은 둘을 잇는다:

1. **디테일 마감** — 구현된 모바일 셸/화면을 시안(`App Redesign.dc.html` 01~07)과 대조해 어긋남을 전수 잡고(Phase 1),
   시안 픽셀까지 끌어올린다(Phase 2). 색·radius·폰트=`tokens.css` `var(--…)` 불변·재해석 금지.
2. **신규: 사진→AI 분석 화면**(Phase 3·ADR 0117) — 업로드→비전 모델→결과 3상태 화면을 모바일 표면에 추가.

엔진(라우팅·메타 구동·표면 필터·glob)·재설계 골격은 **유지**한다(ADR 0116 §4 — 건드리지 않는다). 이건 결함 수정과
신규 1화면이지 재설계가 아니다.

## 2. L1 적격성 (§0)

통과. 디테일 마감은 기존 L1 모바일 자산(셸·탭바·컴포넌트·토큰)의 fidelity 교정이다. 사진→AI 는 범용 비전 분석
메커니즘으로 어떤 도메인에도 매이지 않는다(ADR 0117 §맥락·§8.1). 시안 샘플 콘텐츠는 도메인 중립 데모 데이터.

## 3. 범위 (포함 / 제외)

### 포함
- **Phase 1**: 시안 01~07 대조 결함 전수 목록(§5) — 간격·정렬·색·radius·폰트·그림자·모션·누락·일관성.
- **Phase 2**: 결함 전부 수정(§6) — 시안 픽셀 충실·토큰만 참조·死메타0(설정/컴포넌트가 *실제* 런타임 적용).
- **Phase 3**: 사진→AI 화면(§7·ADR 0117) — 파일 업로드·raw fetch 비전·3상태 UI·키 없으면 mock+안내.

### 제외 (YAGNI §7.4)
- 시안에 없는 화면·장식 추가(fidelity). 재설계 골격 변경(ADR 0116 유지).
- `@capacitor/camera`·`@anthropic-ai/sdk` 도입(ADR 0117 기각 — 의존성 0 경로).
- built-in 모바일 메타 템플릿(resourceUrl→코드 0)·E2E 자동화(YAGNI 유지).
- 회원가입·소셜 로그인(L1 인증 범위 밖) — 로그인은 기존 세션 인증 유지.

## 4. 유지 (건드리지 않는다)

ADR 0116 §4 그대로 + `MetaApp` IonTabs 골격·`toAppTabs` 분배·표면 분리 v2·falsy 트랩 보존(`(principal?routes:[]).map()`).
디테일 마감은 슬롯 *순서*·CSS·로그인 *구성*을 고치되 라우팅 골격은 안 건드린다.

## 5. Phase 1 — 결함 전수 목록 (정적 대조 = 시안 마크업 × 현 코드 직독)

> **방법(design-verify-spike)**: `App Redesign.dc.html`(픽셀 마크업) × 현 구현 코드를 직독 대조해 *구조·슬롯·구성*
> 결함을 확정했다. **픽셀 단위(정확한 간격/그림자/모션) 대조와 캡처는 §5.2 사용자 시각 검증 + Phase 2 구현 중
> preview(:4002) 재캡처로 마감한다** — 이 repo 엔 실기기·자동 캡처가 없다(통과한 척 금지·§2).

| # | 화면 | 결함 | 시안 근거 | 현 코드/원인 | 분류 |
|---|------|------|----------|-------------|------|
| D1 | 탭바 | FAB 가 항상 끝(4번째): `[홈·탐색·알림·FAB·더보기]` | §6·02/03/05 = `[홈·탐색·FAB중앙·알림·더보기]`(FAB 정중앙 3번째) | `AppTabBar` 가 `navTabs` 전부 → FAB → 더보기 순서로 렌더(`AppTabBar.tsx`) | 구조(확정) |
| D2 | 탭바 | 콘솔 `[ion-tabs] Tab with id: undefined`(FAB 탭) | — | FAB IonTabButton 이 라우트 없는 `tab` 으로 IonTabs 에 잡힘 | 구조(확정) |
| D3 | 로그인 | 아이디/비번 폼 **즉시 노출** | §4-01 = 폼 없음·CTA 2개("시작하기"+"기존 계정으로 로그인") | `LoginScreen.tsx` 가 hero 아래 input 2개+submit 1개를 바로 렌더 | 구성(확정) |
| D4 | 로그인 | CTA 1개(submit)·시안 2개 | §4-01 Primary(#fff/accent text)+Secondary(글래스 테두리) | 동상 | 구성(확정) |
| D5 | 홈 | 요약카드(이번 주 활동·1,284·미니 바차트) 안 보임/헤더 가림 | §4-02 최상단 요약카드 | 데모 home·블러 헤더 높이(104)와 콘텐츠 top 정렬 | 픽셀(preview 실측) |
| D6 | 홈 | "표면 전환(데모)" 토글이 홈에 박힘 | 시안 홈엔 없음(표면 도구는 더보기) | 데모 home 에 표면 토글 | 구성(확정) |
| D7 | 상세 | 하단 탭바가 깔림 | §4-04 = 탭바 없음·하단 액션바(좋아요·북마크·참여하기)만 | 상세가 탭 라우트라 탭바 표시 | 구조(확정) |
| D8 | 상세 | "상세" 헤더바 | §4-04 = 헤더바 없음·히어로+오버레이 back/⋯ | detail 화면이 IonHeader 노출 | 구성(확정) |
| D9 | 더보기 | "바로가기" 행 세로로 깨짐(아이콘/라벨/chevron 쌓임) | §4-05 = 가로 `[타일][라벨][chevron]` 한 줄 | `mf-row` 구조는 가로(MoreScreen)지만 CSS 가 화면별로 세로 | 픽셀/CSS(preview 실측) |
| D10 | 더보기 | "상세"가 더보기 메뉴(push 화면)로 노출 | 시안 05 메뉴는 내 활동/설정 | 데모 메뉴 구성(상세는 상세에서 진입할 것) | 구성(확정) |
| D11 | 일관성 | ListRow 가 화면마다 다름(알림 가로 정상·더보기 세로) | §4-03·§4-05 = 동일 행 구조 | `mf-row` CSS 적용 차이(컴포넌트는 단일 `ListRow`) | 일관성/CSS(preview 실측) |
| D12 | 전반 | 간격·그림자·radius·모션·블러가 시안 수치 미달 가능 | §7 토큰·§5 모션 | app.css 값 | 픽셀(preview 실측·전수 캡처로 추가 발굴) |

> "구조/구성(확정)"=코드 직독으로 원인 확정·Phase 2 에서 바로 수정. "픽셀/CSS(preview 실측)"=원인이 CSS 수치라
> Phase 2 구현 중 preview 캡처로 정확값 잡아 마감(+ 사용자 시각 검증). **§5 는 시드 목록이며, Phase 2 착수 시
> 전 화면 preview 캡처로 시안과 픽셀 대조해 누락 결함을 더 발굴한다**(전수 점검).

## 6. Phase 2 — 수정안 (시안 fidelity · 토큰만 · 死메타0)

- **D1·D2 탭바 슬롯**: `AppTabBar` 가 `navTabs` 를 FAB 기준으로 분할 렌더 — `[navTabs.slice(0, ceil(n/2))][FAB중앙]
  [navTabs.slice(ceil(n/2))][더보기]`. n=3 → 앞 2·뒤 1(시안 일치). FAB 는 라우팅 없는 안정 버튼으로 둬 IonTabs 가
  라우트 탭으로 잡지 않게(undefined 경고 해소). 死메타0=preview 에서 FAB 정중앙·콘솔 경고 0 실측.
- **D3·D4 로그인**: 시안 §4-01 로 재구성 — hero(로고·헤드라인) + **CTA 2개**(Primary "시작하기"·Secondary "기존
  계정으로 로그인"). 실제 세션 인증은 유지하되 폼을 **즉시 노출하지 않는다**: CTA 탭 → 자격 입력(시트/인라인 전환)
  → `login()` 호출. 그라데이션·radius·CTA 높이=토큰. (인증 흐름 자체 불변 — 진입 UI 만 시안화.)
- **D5 홈 요약카드**: 콘텐츠 top 을 블러 헤더 높이에 맞춰 요약카드가 첫 화면에 온전히 보이게(`IonContent fullscreen`
  + 헤더 오프셋). 시안 02 순서(요약→퀵액션→스토리→피드).
- **D6 표면 토글 이동**: 홈에서 제거 → 더보기(MoreScreen·표면 시연 도구). 시안 홈엔 없음.
- **D7·D8 상세**: 상세에서 탭바·헤더바 숨김 — 히어로 풀블리드 + 오버레이 back/⋯ + 하단 액션바(좋아요·북마크·참여
  하기). 상세는 탭 루트가 아니라 push 화면으로 둬 탭바가 안 깔리게(또는 탭바 CSS 숨김·preview 로 확정).
- **D9·D11 ListRow 일관성**: 단일 `ListRow`/`mf-row` CSS 를 가로 한 줄로 고정(아이콘 타일·main(제목/서브)·trailing).
  화면별 차이 제거 → 알림·더보기·탐색이 동일 행. 死메타0=한 컴포넌트가 전 화면 동일 렌더.
- **D10 데모 메뉴**: 상세를 더보기 메뉴에서 빼고(상세에서 진입) 시드 정리. 표면 배지 유지.
- **D12 전반 토큰**: app.css 간격·그림자(`--shadow-*`)·radius·모션(`--ease-ios`/`--ease-soft`)·블러
  (`backdrop-filter`)를 시안 §7 값에 맞춤. 색/radius/폰트 리터럴 금지(토큰만).
- **각 수정 후 preview 재캡처**로 시안 일치 확인(§5.2 사용자 시각 검증).

## 7. Phase 3 — 사진→AI 분석 화면 (ADR 0117)

설계 전부는 [ADR 0117](../decisions/0117-mobile-photo-vision-analysis-screen.md). 요약:

- **입력**: HTML `<input type=file accept=image capture=environment>` — preview·실기기 둘 다·새 의존성 0. 클라가
  base64 로 읽고 긴 변 상한으로 다운스케일(상수) 후 전송.
- **백엔드 opt-in `VisionModule`**(헥사고날·platform 형제): 포트 `VisionAnalyzer` ·어댑터 `AnthropicVisionAdapter`
  (raw fetch `/v1/messages`·`x-api-key`=`CredentialStore.get('anthropic','default')`·model `claude-opus-4-8`·base64
  이미지+프롬프트·의존성 0) ·유스케이스 `AnalyzeImageUseCase`(키 있으면 실연동·없으면 **mock 결과 + 키 설정 안내**)
  ·컨트롤러 `POST /vision/analyze`(`{imageBase64, mediaType, prompt?}`→`VisionResult`).
- **결과 UI 3상태(§7.5·§7.6)**: 촬영 전(`EmptyState`+선택 CTA)·분석 중(`SkeletonList`)·결과(분석 텍스트 카드·mock
  이면 안내 배지)·에러(3요소). 화면은 데모 호스트(`apps/demo-app`·glob 등록·모바일 표면 메뉴 메타). 중앙 FAB 가
  이 화면을 열 수 있음(촬영=주요 행동).
- **L1 helper(additive)**: `MetaClient.analyzeImage` + 이미지 다운스케일 순수 유틸.
- **보안(§3.3)**: api_credential 값 어시스턴트 접근 0·키/이미지/응답 원문 로그 0(개수·크기·요약만).

## 8. 메타 / 계약 (공개 API §8.3)

- **Phase 1·2(디테일 마감)**: 전부 **시각·내부 수정** — `@metaframe/app` 공개 컴포넌트 *형상*(props)은 불변,
  `AppTabBar` 슬롯 순서·`LoginScreen` 구성·app.css 만 바뀐다. 계약 비파괴(룩 교정). L2 통보=룩 갱신(사용자 지시 후).
- **Phase 3(사진→AI)**: ADR 0117 §메타/계약 — 전부 additive(`VisionModule`·`POST /vision/analyze`·api_credential
  provider `anthropic`·`ANTHROPIC_BASE_URL`·`MetaClient.analyzeImage`). 호환 불가 0. 스키마 0.

## 9. 모듈 / 구조 (헥사고날 정합)

- 프론트(@metaframe/app): 셸 컴포넌트(`AppTabBar` 슬롯 분할·`LoginScreen` 재구성)·컴포넌트 세트 CSS 일관(app.css).
  비전 화면은 데모 호스트 화면 + L1 클라 helper.
- 백엔드: `VisionModule`(domain 포트·application 유스케이스·adapter out[raw fetch]·in[controller]) — 분기 대신
  레지스트리/구현체(§3.2·§3.10). CredentialStore 재사용(§3.5·§3.7).

## 10. 실측 / 스파이크 (추측 금지)

- 정적 실측 완료: 탭바 슬롯 순서(`AppTabBar.tsx`)·로그인 구성(`LoginScreen.tsx`)·ListRow 구조(`ListSection.tsx`)·
  비전 모델/형상(`claude-opus-4-8`·base64 이미지 블록·`/v1/messages`·claude-api 스킬 실측)·CredentialStore 포트
  (`credential-store.ts`).
- 런타임/픽셀 실측 = Phase 2 구현 중 preview(:4002) 캡처 + 사용자 시각 검증(§5.2): 탭바 FAB 정중앙·콘솔 경고 0·
  로그인 CTA 2개·홈 요약카드 노출·상세 탭바 숨김·ListRow 가로 일관·각 화면 시안 픽셀 대조.
- 비전 실연동 = 데모에서 키 있을 때 실호출·없을 때 mock+안내(死메타0·사용자 확인). 통합테스트로 키 없음 mock
  경로·`/vision/analyze` 형상 고정(키 있는 외부 실호출은 it 에서 안 침·환경 의존).

## 11. 성공 기준 (테스트 · 死메타 0)

- 게이트: `build`·`test`·`test:it`·`depcruise`·`dist`·`demo:check` + 앱 `typecheck`·`vitest`·demo-app `vite build` green.
- 死메타0: 탭바 FAB *실제* 정중앙·로그인 CTA *실제* 동작·ListRow *실제* 전 화면 동일·상세 탭바 *실제* 숨김·비전
  화면 3상태가 *실제* 동작(키 있으면 실연동·없으면 mock+안내).
- 시각(§5.2·사용자): preview(:4002)에서 시안 01~07 픽셀 대조 — 화면별 "시안 일치 / 남은 차이" 표 + 사진→AI 동작.

## 12. 리스크 · 미결정

- **픽셀 마감의 끝점**: "픽셀 완전 일치"는 주관·실기기 차가 있음 → 시안 수치(§7) 기준 + 사용자 시각 승인으로 종결.
- **상세 탭바 숨김 방식**: push 화면 vs 탭 라우트 CSS 숨김 — preview 로 falsy 트랩·라우팅 안 죽나 확인 후 확정(§4 보존).
- **비전 비용·속도**: 실연동 시 호출당 비용·지연(이미지 토큰+출력) — 다운스케일 상한으로 절감·mock 이 데모 기본.
- **외부 API 가변성**: Anthropic 응답 형상은 좁은 interface+경계 파싱으로 흡수(§3.13)·claude-api 스킬 실측 고정.

## 13. 슬라이스 분할 (slice-coarse-grained · 게이트로 판정되는 최대 단위)

- **s1 — 디테일 마감 묶음 1(구조 확정 결함)**: D1·D2 탭바 슬롯 분할·D3·D4 로그인 CTA 2개·D7·D8 상세 탭바/헤더
  숨김·D6·D10 데모 구성 정리. 끝: 탭바·로그인·상세가 시안 구조와 일치(preview).
- **s2 — 디테일 마감 묶음 2(픽셀/CSS·전수 캡처)**: D5 홈 요약카드·D9·D11 ListRow 일관·D12 전반 토큰. 전 화면
  preview 전수 캡처로 잔여 결함 발굴·마감. 끝: 시안 01~07 픽셀 대조 통과(사용자).
- **p1 — 사진→AI 백엔드(ADR 0117)**: `VisionModule`(포트·유스케이스·raw fetch 어댑터·컨트롤러)·mock 폴백·
  `.env.example` `ANTHROPIC_BASE_URL`·it(mock 경로·형상·404/검증). 끝: `POST /vision/analyze` 가 키 없을 때
  mock+안내를 돌려준다(it 실증).
- **p2 — 사진→AI 화면**: 파일 업로드+다운스케일 유틸·`MetaClient.analyzeImage`·데모 화면 3상태·메뉴 시드·FAB 연결.
  끝: 업로드→분석 중→결과/에러가 preview 에서 실제 동작(死메타0·사용자 시각).

각 슬라이스 완료 게이트로 판정. 시안에 닿는 슬라이스는 preview(:4002)에서 시안 대조(§5.2·사용자).

## 14. 다음 단계

합의(또는 자율 진행)된 설계대로 `/next` s1 부터. 시안 픽셀 마감은 `design_handoff_mobile_shell/` 와 매 수정 후
대조(재해석·장식 금지). 사진→AI 는 ADR 0117 절차(크레덴셜 비노출·mock 폴백). 계약 전부 additive — L2 통보는 새
기능 출시 + 룩 갱신 합류(사용자 지시 후).
