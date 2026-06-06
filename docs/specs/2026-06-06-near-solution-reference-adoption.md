# 스펙 — near solution 참조 정합 (S2-ⓒ) [L1]

- 날짜: 2026-06-06 · 근거: [ADR 0035](../decisions/0035-near-solution-reference-adoption.md)(+0033/0034/0023/0021 개정)
- 층: **L1(범용 프레임워크)** — L2 도메인 개념 0.
- 전제: 마이그레이션 0(§3.19 — dev synchronize+재시드, **platform 5테이블만 drop**·DROP SCHEMA 금지[I-28]). HTTP shape 불변. 기존 동작 보존.

## 1. 목적

사용자 제공 참조(near solution)에 menu_columns·menus 스키마를 마지막 정합한다: domain_id bigint·term 명시키·grid_validator/auth/ignore_on_save 조정·menus fixed_columns(동작). 결정 근거·대안은 ADR 0035.

## 2. 범위

**포함**: ① domain_id uuid→bigint 전환(S2-ⓐ 재작업) ② menu_columns 정합(term 명시키·grid_validator 추가·auth 제거·ignore_on_save 빌더 숨김) ③ menus fixed_columns(스키마+프론트 sticky 고정 동작).
**제외**: col_type 값 체계·grid_editor(hidden·code-combo)=공통코드 S3~S5 · creator/updater 문자열=H 인증 · menus 그 외 기각 컬럼(부활 안 함).

## 3. 구현 슬라이스 (각 /next 1회·독립검증·green 체크포인트)

| 슬라이스 | 내용 | 게이트 |
|---|---|---|
| **S2-ⓒ-1 domain_id bigint** | `domains.id` uuid→bigint(Generated 자동증가). 전 메타(`menus`·`menu_columns`·`menu_buttons`·`terminologies`) `domain_id` bigint NOT NULL. `TenantContext.domainId()` string→**number**. `StaticTenantContext` 기본 도메인 보장 후 bigint id 반환. 캐시 키 `platform:{domainId}:*`(값 정수). 구 uuid-차원 키 flush. unique 스코프 0033 유지(타입만 bigint). | 테넌트 it(둘째 도메인 격리)·HTTP shape 불변(domain_id 미노출)·재시드 멱등·psql domain_id=bigint·Redis 신키 정수차원·구키 0·lint/unit/depcruise/build+dist |
| **S2-ⓒ-2 menu_columns 정합** | `term`(varchar) 추가 — 라벨 해석 `resolveTerm(column.term)`, null이면 `label.{name}` 폴백(assembleScreenMeta). `grid_validator`(varchar null) 추가=정의만. `auth` 컬럼+도메인 필드 제거(호출처 정리). `ignore_on_save` 컬럼 유지·빌더 그리드셋업 열만 제거(column-setup). 시드 term 명시 기록. | grep(auth 잔존 0·`label.{name}` 파생 잔존 0)·라벨 해석 회귀(term 있는 컬럼·null 폴백)·빌더 그리드셋업에 저장제외 열 부재·HTTP shape(term 노출·auth 미노출)·재시드 멱등·웹 tsc/헤드리스 |
| **S2-ⓒ-3 menus fixed_columns** | `menus.fixed_columns`(int null) 추가. 도메인 `Menu.fixedColumns`·매퍼·HTTP 노출. 프론트 그리드: 좌측 0..N-1 컬럼 `position:sticky`(누적 left offset)+그 옆 가로 스크롤. 빌더 메뉴 폼에 fixed_columns 입력칸. | 헤드리스(N=2 등 설정→좌측 2열 고정·가로스크롤 시 헤더/셀 sticky·나머지 스크롤)·회귀 0(N=0/null=고정 없음)·웹 tsc·5라우트 200/⚠0 |

## 4. 파일 영향 (예상)

- **백엔드**: `domain.orm-entity.ts`(bigint PK)·`menu*.orm-entity.ts`(domain_id bigint·menu_columns term/grid_validator/+auth제거·menus fixed_columns)·`tenant-context.ts`(number)·`static-tenant-context.ts`·`menu.mapper.ts`·`domain/model/menu*.ts`·`menu-repository.ts`·캐시 어댑터 2·`platform-seed.ts`·int-spec.
- **프론트**: `menu-column.ts`(웹 타입)·`column-setup.tsx`(ignore 열 제거·term 입력)·`menu-form.tsx`(fixed_columns 칸)·그리드 본체(`draft-grid.tsx`/`grid-shell.tsx` sticky 고정).

## 5. 성공 기준

- 참조 menu_columns/menus 키와 우리 스키마 동형(보류 항목 제외)·domain_id bigint·term 명시키 동작(null 폴백)·fixed_columns 좌측 고정 실동작.
- 전 게이트 green(lint·unit·it·depcruise·build+dist·웹 tsc·헤드리스)·HTTP shape 불변·재시드 멱등·기존 화면 회귀 0.

## 6. 리스크

- domain_id bigint = S2-ⓐ 되돌림 — 한 슬라이스(ⓒ-1)로 격리, 테넌트 it 로 격리 실증.
- term 폴백 누락 시 기존 라벨 깨짐 → null 폴백 명시·라벨 회귀 게이트.
- bigint number 매핑 정밀도 — 도메인 소수 가정(안전정수). 대량 도메인 도래 시 string 재검토(ADR 메모).

## 7. 다음 단계

S2-ⓒ 완료 후 S3(공통코드 백엔드) — 이때 col_type/grid_editor 값 체계(code-combo·hidden) 정합 합류.
