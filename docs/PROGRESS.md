# PROGRESS.md — 작업 로그 (맨 위가 최신)

> 형식: 날짜 · 무엇을 · 검증결과 · 관련 커밋 · 다음 할 일. 새 항목은 항상 맨 위에 추가한다.

---

## 2026-06-07 · ORM 표준 엔티티 베이스 구현 (/next)

- **무엇을**: StandardOrmEntity 신설(shared/persistence·index.ts 공개 표면 추가) + 정적 12종 상속 전환(불변 7=중복 제거만·+2 5=creator/updater nullable 추가) + api_credential surrogate id(uuid PK·DB default gen_random_uuid)+(provider,name) unique 강등 — 스펙 §12 순서 그대로. 표준 정합 단위 테스트(StandardOrmEntity+BaseOrmEntity 컬럼 집합 = STANDARD_COLUMN_NAMES) 신설, credential it 에 id-생략 INSERT 고정 추가. terminologies 가 표준 6컬럼 보유 테이블이 되면서 편입(adopt) it 2건의 "감사 컬럼 부재" 전제를 새 최종 상태(감사 컬럼=숨김 행)로 갱신 — 엔진 코드 변경 0. 부수효과: "감사 컬럼 없는 테이블 편입" 조건부 경로의 직접 it 커버리지가 사라짐(코드는 잔존 — 소비측 임의 테이블 편입용).
- **검증**: 완료 게이트 전종 green — build·test(136, 정합 테스트 포함)·test:it(55)·depcruise(0위반)·dist 실재. 12종 표준 컬럼 개별 선언 잔존 0(grep — 예외는 설계대로 api_credential·domains 둘). CredentialStore 포트 시그니처·시드 멱등 불변(it 실측).
- **관련 커밋**: a28e796(StandardOrmEntity+12종 전환), e8d5534(api_credential 전환).
- **다음 할 일**: L2 채널에 ADR 0039 통보 메모 전달(사용자) → 화면 검증 하니스 구현(/next — apps/demo) 또는 死 메타 정리 1차.

## 2026-06-07 · ORM 표준 엔티티 베이스 설계 (/design — 코드 0)

- **무엇을**: StandardOrmEntity 신설 설계 — 스펙(2026-06-07-standard-orm-entity-base) + ADR 0039. 정적 12개 전수 실측으로 델타 표 확정(불변 7·creator/updater nullable 추가 5), api_credential = surrogate id(DB default gen_random_uuid — 수동 INSERT 유지) + (provider,name) unique 강등·포트 불변. BaseOrmEntity·domains 불변 = 호환 불가 변경 0(exports 추가만). L2 통보 메모는 ADR 0039 수록.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 구현(스펙 §12 순서 — 표준 정합 단위 테스트 포함) → L2 채널에 ADR 0039 통보.

## 2026-06-07 · 화면 검증 하니스 설계 (/design — 코드 0)

- **무엇을**: 자체 데모 호스트 앱(apps/demo — service:4000·web:4001) 채택 설계. 스펙(2026-06-07-demo-host-app-harness) + ADR 0038(ⓑStorybook·ⓒL2 빌려쓰기 기각 근거·게이트 규칙) 작성, OVERVIEW 인덱스 등록·STATUS 하니스 줄 갱신. 핵심 결정: 시드 5종은 중립 메타로 전부 호출하되 샘플 데이터 화면은 시드하지 않고 self-hosting UI로 생성(엔진 검증을 건너뛰지 않기 위해). §5.2 개정은 구현 후로 유보.
- **검증**: 문서만이라 코드 영향 0 — `npm run build`·`npm run depcruise` green 유지 + dist 실재 확인.
- **다음 할 일**: `/next`로 apps/demo 구현(스펙 §12 순서) → 스모크 → §5.2 개정.

## 2026-06-07 · metaframe 운영 문서 부트스트랩

- **무엇을**: CLAUDE.md 고정 진입점 신설(767df84)에 이어 운영 보드 3종(STATUS·OVERVIEW·PROGRESS) 신설 + 운영 슬래시 커맨드 3종(`.claude/commands/brief·design·next.md`) 이식·고도화. 보드는 backend·web 전수 재분석(실측)으로 채움 — 死 메타 4건 발견·이슈 원장 등록(I-40~I-43, 신규 번호는 I-40부터).
- **검증**: 문서·설정만이라 코드 영향 0 — 안전 확인으로 `npm run build`·`npm run depcruise` green 유지 확인. 화면 변경 없음.
- **다음 할 일**: STATUS §3 후보 중 택1 — 死 메타 정리 1차(I-40·I-41) 또는 폼/입력 엔진 설계(`/design`).

## ~2026-06-07 · metaframe 독립 repo 추출 완주 (main 시작점)

- 모노레포(ecommerce_copilot)에서 L1 프레임워크를 독립 repo로 추출 — 경계 3중 강제(exports 맵·depcruise 양방향), L1 docs 이동(ARCHITECTURE + ADR 23편 + 스펙 20편), README·CLAUDE.md 신설, lockfile 고정. (f777b14 → 767df84)
