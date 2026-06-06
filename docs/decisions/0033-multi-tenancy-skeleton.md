# 0033 — 멀티테넌트 골격: domain_id 전면 도입 + TenantContext 포트 + 감사 컬럼 [L1]

> 상태: 채택(설계 완료·구현 전) · 날짜: 2026-06-06 · 관련: [0034 스키마 정합+마이그레이션](0034-meta-schema-reference-alignment-and-migrations.md)·[0031](0031-meta-grid-edit-model.md)/[0032](0032-common-code-registry.md)(개정 연계)·스펙 [2026-06-05 메타 그리드·공통코드](../specs/2026-06-05-meta-grid-and-common-code.md)
> supersede: **ADR 0021 ③ "멀티테넌트 제거(단일 테넌트)"** · ADR 0022 ⑦ `domain_id` 제외 · ADR 0032 §2 `domain_id`/`creator_id`/`updater_id` 제외.
> **개정 [0035](0035-near-solution-reference-adoption.md)(2026-06-06): `domain_id`/`domains.id` 타입 uuid → bigint(자동증가)·`TenantContext.domainId()` string → number. 캐시 키 형태·HTTP shape 불변. S2-ⓐ 구현 재작업(S2-ⓒ-1).**

## 1. 맥락

L1 범용 프레임워크(§0)는 "여러 사이트를 위에 올리는" 기반인데 메타 스키마가 단일 테넌트(ADR 0021)였다. 참조 DDL은 전 테이블이 `domain_id`(+menus 에 `creator_id`/`updater_id`)를 가진다. 참조 정합(/design D1)에서 사용자 확정: **도입한다** — 나중 도입은 전 쿼리·전 unique 인덱스 재수술이라 골격은 지금 세운다.

## 2. 결정 ① — `domain_id` 전면 도입

- 대상 = platform 메타·공통코드 **전 테이블**: `menus`·`menu_columns`·`menu_buttons`·`terminologies`·`common_codes`·`common_code_details`. 타입 `uuid` **NOT NULL**(`domains.id` ID 참조·FK 없음 — 기존 방식).
- **`domains` 테이블 신설**: `id`(uuid, 앱 생성)·`name`(unique)·`description`(null)·`BaseOrmEntity`. **기본 테넌트 1행 시드**(name=이름 붙은 상수 `DEFAULT_DOMAIN_NAME`, §3.6).
- 인덱스 전환: `menus` unique(name)→**unique(domain_id, name)**·unique(path)→**unique(domain_id, path)** / `terminologies` PK (category,name,locale)→**(domain_id, category, name, locale)** / `common_codes` **unique(domain_id, name)**. 자식 테이블(`menu_columns`·`menu_buttons`·`common_code_details`)의 unique 는 부모 키 스코프 유지(menu_id/parent_id 가 이미 테넌트 안) — `domain_id` 는 비정규 테넌트 태그로 보유(참조 동형·테넌트 단위 일괄 조회/삭제 용이).
- L1 경계: domains/테넌시는 도메인 무관 범용 개념 — L2 개념 0(§8.1).

## 3. 결정 ② — TenantContext 포트 (요청 테넌트 해석 = 확장 지점)

- 요청의 테넌트 해석은 **out-port `TenantContext`**("현재 요청의 domainId 반환")로 추상화한다. 시작 어댑터 = **`StaticTenantContext`**: 부팅 시 기본 도메인 1행을 해석해 고정 반환(사실상 싱글턴 — 정적이라 요청 스코프 비용 0).
- **모든 platform 리포지토리·캐시는 TenantContext 의 domainId 로 필터/키 스코프**한다. 서브도메인/헤더 실해석은 **어댑터 교체** 확장 지점(§8.2) — 코어·리포지토리 불변·분기 0(§3.2).
- 소유 = **platform 모듈**(현 소비처 유일). 두 번째 모듈이 테넌트를 쓰는 순간 `shared` 로 승격(ADR 0012 의 "2곳 이상 실제 필요" 트리거 동형).
- **캐시 키에 테넌트 차원**: `platform:{domainId}:menus:tree`·`platform:{domainId}:screen:{path}`·`platform:{domainId}:terms:{locale}`·`platform:{domainId}:codes:{group}`. 기존 무차원 키는 S2 전환 시 flush(용어 빈 캐시 오염 전례 — 잔존 키 방지).
- **HTTP API shape 불변** — 클라이언트는 domain_id 를 보내지도 받지도 않는다(서버측 해석). 프론트 엔진 변경 0.

## 4. 결정 ③ — 감사 컬럼 (참조 동형 범위만)

- `creator_id`/`updater_id`(uuid **nullable**)를 **`menus`·`common_codes`·`common_code_details`** 에 추가 — 참조가 가진 테이블만(참조의 `menu_columns`/`menu_buttons` 엔 없음 → 미추가). 인증(H) 도래 시 쓰기 경로에서 채운다 — 그 전엔 null 유지(스키마 준비만).

## 5. 대안 / 기각

- **단일 테넌트 유지(YAGNI)**: L1 다중 사이트 방향·참조 정합과 어긋나고, 후행 도입이 전 쿼리·인덱스 재수술로 더 비싸다. 사용자 확정으로 기각.
- **Nest REQUEST 스코프 DI 전면**: 지금은 정적 1테넌트라 요청 스코프 비용이 불필요. 포트 계약만 "현재 요청" 의미로 두고 어댑터가 해석 방식을 결정.
- **`domain_id` varchar 'default' 기본값**: domains 행 참조 uuid 가 무결·확장(테넌트 메타데이터)에 더 단순.

## 6. 트레이드오프

- 단일 테넌트로 운영하는 동안 모든 쿼리에 사실상 상수인 필터 1개가 붙는다 — 참조 정합·후행 재수술 회피 비용으로 수용.
- 캐시 키 체계가 바뀐다 — S2 에서 구키 flush 필수(STATUS 의 캐시 복구 명령도 갱신).

## 7. 구현

S2(스펙 §8)에 포함 — 마이그레이션(ADR 0034)+`domains` 시드+TenantContext+전 쿼리 필터+캐시 키 전환을 한 슬라이스로.
