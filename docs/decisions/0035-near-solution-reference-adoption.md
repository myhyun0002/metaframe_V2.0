# 0035 — near solution 참조 표준 전면 채택: menu_columns·menus 재정합 + domain_id bigint + term 명시키 [L1]

> 상태: 채택·구현 완료(S2-ⓒ-1~3, 2026-06-06) · 날짜: 2026-06-06 · 관련: [0021](0021-metadata-driven-admin-platform.md)/[0022](0022-metadata-driven-platform-enhancement.md)·[0023 terminology](0023-terminology-registry.md)·[0033 멀티테넌트](0033-multi-tenancy-skeleton.md)·[0034 스키마 정합](0034-meta-schema-reference-alignment-and-migrations.md)·스펙 [2026-06-06 near-solution 정합](../specs/2026-06-06-near-solution-reference-adoption.md)
> supersede: **0033 ②③ `domain_id` 타입 uuid → bigint**(domains PK·전 메타 domain_id·TenantContext 반환) · **0023 라벨 해석 "name 파생(label.{name})" → menu_columns 는 `term` 명시 키** · **0034 menu_columns 정합 일부**(`auth` 제거·`term`/`grid_validator` 추가·`ignore_on_save` 존치 재확인) · **0021 ③ menus 기각 컬럼 중 `fixed_columns` 예외 부활**.

## 1. 맥락

사용자가 실제 운영 중인 메타 프레임워크(near solution)의 `menu_columns`·`menus` 실데이터를 참조로 제공하고, **이를 L1 메타 참조 표준으로 전면 채택**하기로 확정했다. 우리 S2-ⓐ/ⓑ 스키마는 참조와 거의 정합돼 있으나, 남은 차이(domain_id 타입·term 해석 방식·auth·grid_validator·menus fixed_columns)를 참조에 맞춘다. **사용자와 결정 전부 합의 완료**(브레인스토밍 종결) — 이 ADR은 합의 기록이다.

원칙(0034 계승): **스키마는 참조 동형(컬럼 빠짐없이), 동작은 점진**(소비처 없는 컬럼은 "정의만" 주석+빌더 미노출·기존 동작 0 변경). 단 `fixed_columns` 는 실제 동작까지 구현(사용자 명시 요구).

## 2. 결정 ① — `menu_columns` 참조 정합

참조 `menu_columns` 키 목록을 권위로 삼는다(0034 §3 위에 델타):
- **`term` 추가**(varchar) — **명시 용어 키**. 라벨 해석을 `label.{name}` 자동 파생에서 **`column.term` 값을 용어 키로 직접 조회**로 바꾼다(0023 개정). 근거: 참조에서 `name`↔라벨이 1:1 아님(`name=locale`→`term=label.language`, `name=grid_editor`→`term=label.column_editor`). 여러 컬럼이 한 라벨을 공유 가능. `term` 이 null 이면 폴백 = `label.{name}`(기존 동작 보존).
  - *구현 노트(ⓒ-2)*: 도메인/HTTP 의 `MenuColumn.term` 은 **원본 키**(null 허용)로 노출하고, 해석된 헤더 라벨은 **`label` 필드 신설**로 노출한다(menus `name/label`·buttons `name/text` 와 동형 — 0023 "term=해석 라벨" 명명을 이 패턴으로 정리). 빌더는 term(키)·label(텍스트) 두 칸을 편집하고, 라벨 텍스트 PUT 은 유효 키(`term ?? label.{name}`)로 보낸다.
- **`grid_validator` 추가**(varchar, nullable) — 정의만(소비처 없음). 빌더 미노출.
- **`auth` 제거** — 참조 `menu_columns` 에 없음. (컬럼 단위 권한이 필요해지는 인증 H 시점에 그때 참조 권한 모델을 보고 재도입.)
- **`ignore_on_save` 존치**(0034 D2 재확인·폐기 취소) — 참조 동형으로 컬럼 보유. **단 빌더 그리드셋업의 체크박스 UI 는 숨김**(정의만급 취급). 저장 규칙은 단순 유지: 편집 가능 셀의 변경값만 저장 payload, readonly/virtual 은 자연 제외.
- **`domain_id` 타입 uuid → bigint**(결정 ③).
- **`id` 는 uuid 유지** — 참조는 varchar(40)이나 값이 uuid 문자열이라 동형. 전 PK/참조 재수술 회피.

보류(이번 범위 밖·ADR 명기만): `col_type` 값 체계(참조 string/text/integer ↔ 우리 string/number/boolean/date/datetime)·`grid_editor` 값(`hidden`·`code-combo`)은 **공통코드 단계(S3~S5)** 에서 정합. `creator_id`/`updater_id` 문자열화는 **인증 H** 때.

## 3. 결정 ② — `menus`: `fixed_columns` 만 부활 (나머지 기각 유지)

- **`fixed_columns` 추가**(int, nullable) — **실제 동작**: 값 N 이면 그리드 좌측 0..N-1 컬럼을 sticky 고정하고 그 옆부터 가로 스크롤(엑셀 틀고정). 프론트 그리드가 메타로 받아 렌더.
- 나머지 0021/0022 기각 컬럼은 **부활 안 함**(사용자 "다른건 다 빼"): `resource_type`·`resource_name`·`pagination`·`pagination_value`·`items_prop`·`total_prop`·`routing_type`·`detail_form_id`·`detail_layout`·`title_field`·`desc_field`·`provision_type`. 응답 envelope `{items,total}` 고정·`resource_url` 손수 계약·internal 라우팅 고정은 그대로(0021 ① 협상불가 유지).

## 4. 결정 ③ — `domain_id` bigint 전환 (0033 개정 = S2-ⓐ 재작업)

- **`domains` PK `id` uuid → bigint**(DB 자동증가·Generated). 전 메타 테이블(`menus`·`menu_columns`·`menu_buttons`·`terminologies` + S3 `common_codes`/`common_code_details`)의 `domain_id` uuid → **bigint NOT NULL**(ID 참조·FK 없음).
- **`TenantContext.domainId()` 반환 `string`(uuid) → `number`**(도메인은 소수·안전정수 범위). `StaticTenantContext` = 부팅 시 기본 도메인 행 보장 후 그 bigint id 를 고정 반환. TypeORM bigint 컬럼은 number 로 다룬다(transformer 또는 안전정수 가정).
- **캐시 키 `platform:{domainId}:*` 형태 불변**(값만 uuid→정수, 예 `platform:1:menus:tree`). 전환 시 구 uuid-차원 키 flush.
- **HTTP API shape 불변** — `domain_id` 클라 미노출(0033 유지). 프론트 엔진 변경 0.
- unique 인덱스 스코프는 0033 그대로(타입만 bigint): `menus` unique(domain_id,name)/(domain_id,path)·`terminologies` PK(domain_id,category,name,locale).

## 5. 대안 / 기각

- **domain_id uuid 유지**(S2-ⓐ 현행): 참조 동형이 목적이라 사용자가 bigint 확정. 전환 비용(S2-ⓐ 일부 재작업) 수용.
- **menus 전 기각 컬럼 부활(제네릭 CRUD 전면)**: 사용자가 `fixed_columns` 만 선택, 나머지는 "다 빼". envelope 고정·손수 계약 철학(0021 ①) 유지.
- **term 폐기·name 파생 유지**: 참조의 name↔라벨 1:N 매핑을 못 담아 기각. `term` 명시 키 채택(null 폴백으로 호환).
- **auth 존치**: 참조 menu_columns 에 없어 제거 — H 도래 시 참조 권한 모델 보고 재도입(YAGNI).

## 6. 트레이드오프

- domain_id bigint 전환은 방금 세운 S2-ⓐ 를 되돌리는 재작업 — 참조 동형 비용으로 수용(운영 데이터 없는 지금이 적기).
- `term` null 폴백을 둬 기존 라벨 동작을 보존하되, 빌더는 term 명시 입력을 권장(파생 의존 축소).
- `ignore_on_save` 는 컬럼만 남고 UI/동작 비활성 — 참조 동형과 단순 저장 규칙을 동시 충족.

## 7. 구현 (스펙 §구현 — S2-ⓒ, 마이그레이션 0·synchronize+재시드·§3.19)

단계별 green 체크포인트:
- **ⓒ-1 domain_id bigint 전환**: domains PK·전 메타 domain_id·TenantContext(number)·캐시 키·구키 flush. 게이트 = 테넌트 it·HTTP shape 불변·재시드 멱등.
- **ⓒ-2 menu_columns 정합**: `term` 명시키 해석(null 폴백)·`grid_validator` 추가·`auth` 제거·`ignore_on_save` 빌더 숨김. 게이트 = grep(auth/label.{name} 파생 잔존)·라벨 해석 회귀·빌더 회귀.
- **ⓒ-3 menus fixed_columns**: 스키마 + 프론트 sticky 고정·가로스크롤 동작. 게이트 = 헤드리스(N컬럼 고정·스크롤)·회귀 0.
