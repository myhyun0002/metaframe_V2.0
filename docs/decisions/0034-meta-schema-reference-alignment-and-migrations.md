# 0034 — 메타 스키마 참조 DDL 정합 + TypeORM 마이그레이션 체계 전환 [L1]

> 상태: 채택(설계 완료·구현 전) · 날짜: 2026-06-06 · 관련: [0021](0021-metadata-driven-admin-platform.md)/[0022](0022-metadata-driven-platform-enhancement.md)(컬럼 기각 근거 계승)·[0023](0023-terminology-registry.md)(라벨 분리 예외)·[0031](0031-meta-grid-edit-model.md)/[0032](0032-common-code-registry.md)(개정 연계)·[0033](0033-multi-tenancy-skeleton.md)(domain_id)·스펙 [2026-06-05 메타 그리드·공통코드](../specs/2026-06-05-meta-grid-and-common-code.md)
> supersede: **ADR 0023 ⑧·0031·0032 의 이행 방식 "dev synchronize + 재시드"** → 정식 마이그레이션(CLAUDE.md §3.19). 앞으로 스키마 변경 = 마이그레이션 + 시드.
>
> **개정(2026-06-06 후 — 사용자 결정): §4 마이그레이션 체계 도입 보류.** 운영 데이터가 없고 곧 스키마를 싹 바꿀 단계라 지금 마이그레이션은 다 버려진다(YAGNI·§3.19 개정). **dev `synchronize` + 재시드 유지** — 위 supersede 도 보류(0023⑧/0031/0032 의 synchronize+재시드 그대로). 마이그레이션·베이스라인은 스키마 안정된 **운영 근접 시점**에 한 번. **§2·§3 컬럼 정합 결정은 유효**(synchronize+재시드로 이행). S2 에서 §3.4(스펙) 마이그레이션 단계 ⓐ 제거.

## 1. 맥락

사용자 제공 참조 DDL(menus/menu_columns/menu_buttons)에 우리 메타 스키마를 구조·네이밍 정합한다(/design D3 — 사용자 확정: "참조 전 컬럼 1회 정합"). 동시에 이번 스키마 변경(개명·추가·드롭·공통코드 테이블·domain_id)이 커서 §3.19(마이그레이션 의무)를 더는 미룰 수 없다 — 현재는 dev synchronize 자동 반영뿐, 마이그레이션 인프라 0.

## 2. 결정 ① — 정합 원칙 (충돌 시 판단 기준)

1. 참조에 있고 우리에 **동역할 컬럼이 없으면** → 참조 이름으로 추가. 지금 소비처가 없으면 컬럼 주석에 **"정의만(소비처 없음)"** 을 명시하고 빌더에 노출하지 않는다("설정했는데 안 먹힘" 통제).
2. 참조에 있고 우리에 **동역할 컬럼이 있으면** → (고정 요구 `search_editor`·`ref_*` 외) 우리 이름 유지·중복 추가 금지(§3.5). 대상: `icon`(=icon_path)·`path`(=routing)·`visible`(=hidden_flag)·`page_size`(=pagination/pagination_value)·버튼 `action`(=logic)·`target`(=button_type).
3. **ADR 0021/0022 가 근거를 들어 기각한 컬럼은 제외 유지**: `items_prop`·`total_prop`·`pagination`·`pagination_value`(envelope `{items,total}` 고정)·`resource_type`/`resource_name`(제네릭 CRUD 기각 — resource_url=손수 계약)·`routing_type`(internal 고정)·`provision_type`. master-detail 전용(`detail_form_id`·`detail_layout`·`title_field`·`desc_field`·`fixed_columns`)은 `menu_details` 설계(N4) 때 그쪽에서.
4. **인라인 라벨(`menu_columns.term`·`menu_buttons.text`)은 미추가** — terminology 레지스트리(ADR 0023)가 라벨 단일 출처. 참조 대비 **의도된 구조 예외**로 명기(복원하면 출처 둘=drift).

## 3. 결정 ② — 컬럼 변경 목록

**menu_columns**:
- **개명**: `variant`→**`search_editor`**(닫힌 SearchVariant enum 폐기→자유 문자열, ADR 0031 ③) · `form_default`→**`def_val`**(참조 동역할 수렴 §3.5).
- **추가**: `description`·`rank`(컬럼 정의 순서 — 빌더 마스터 탭 정렬 기준·idx(menu_id,rank))·`col_size`·`nullable`·**`ref_name`**(코드그룹/옵션셋 바인딩 — ADR 0031 ④ 개정·0032 ④ 개정의 핵심 소비)·`ref_params`·`ref_related`·`ext_field`·`search_name`·`uniq_rank`·`form_format`·`range_val` + **unique(menu_id, name)**. (`ref_params`·`ref_related`·`ext_field`·`search_name`·`uniq_rank`·`form_format`·`range_val`·`col_size`·`nullable` 은 정의만.)
- **드롭**: `ref_label_field`·`ref_value_field`(정의만·소비 0 — 향후 원격 룩업 설정은 `ref_params` 로, 참조 동형)·`form_rank`(참조에 없음 — `rank` 가 담당·미사용이라 동작 변경 0).
- **존치**: **`ignore_on_save`**(D2 — ADR 0031 ⑤ 의 "readonly 병합·드롭" 폐기. 저장 payload 제외의 단독 권위·`grid_editor='readonly'` 는 편집 불가 표시만, 참조 동형 분리)·`auth`(참조에 없으나 역할 고유·H deferred).

**menus**: `category` 추가(정의만)+idx(category, menu_type, rank — 참조 동형). **menu_buttons**: 변경 없음(0033 외 — `logic`/`button_type` 은 원칙 2 로 미추가).
`domain_id`·`creator_id`/`updater_id` = ADR 0033.

## 4. 결정 ③ — TypeORM 마이그레이션 체계 (§3.19)

- **마이그레이션 도입**: `src/migrations/` + CLI 데이터소스 + npm 스크립트(`migration:generate`/`run`/`revert`). 모든 마이그레이션은 `up`/`down` 모두 작성.
- **dev synchronize 폐기** — 스키마 변경 경로를 마이그레이션으로 단일화(운영 동형). 통합테스트 전용 `_test` DB 의 `synchronize(true)` 는 유지(이미 파괴적 보호 가드 있음).
- **이행**: 메타=시드 소유·유저 데이터 없음 → **1호 마이그레이션 = 이번 정합이 반영된 전체 스키마 베이스라인**(신규 환경 생성 경로). 기존 dev DB 는 드롭·재생성 + `seed:platform`(**마지막 1회** — 이후 모든 변경은 마이그레이션). 운영 데이터가 생기기 전인 지금이 전환 적기.

## 5. 대안 / 기각

- **참조 100% 동형(기각 컬럼·전면 개명 포함)**: envelope 고정·손수 계약(ADR 0021 ① 협상불가)과 충돌하는 죽은 설정이 늘고, `visible`→`hidden_flag` 역의미 전환은 위험만 있다. 기각 — 기각 근거 유지(사용자 확정: 개명은 고정 요구분만).
- **핵심 컬럼만 추가(YAGNI 최소)**: 참조 프레임워크와의 1:1 구조 대응 가치를 사용자가 우선함. 기각.
- **베이스라인 fake-run**(기존 DB 에 마이그레이션 기록만 심기): dev DB 1개뿐·시드 재생성이 더 단순. 기각.

## 6. 트레이드오프

- "정의만" 컬럼 다수 — 주석 명시+빌더 미노출로 통제하고, 소비가 생길 때 빌더에 노출한다.
- S2 슬라이스 비대(마이그레이션 인프라+테넌트+정합) — 내부 3단계로 쪼개 단계별 green 체크포인트(스펙 §8).

## 7. 구현

S2(스펙 §8). grep 게이트: `variant`(menu_columns 맥락)·`lockWhenSaved`·`form_default`/`formDefault`·`form_rank`/`formRank`·`ref_label_field`/`refLabelField`·`ref_value_field`/`refValueField`·에디터 `"{editor}:{인자}"` 문법 잔존 0.
