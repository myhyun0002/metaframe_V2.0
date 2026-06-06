# 0031 — 메타 주도 그리드 편집 모델: 편집 기본화 + 저장 버튼 게이트 + 컨텍스트별 편집기 타입 체계

> 상태: 채택(설계 완료·구현 전) · 날짜: 2026-06-05 · 짝 ADR: [0032 공통코드 레지스트리](0032-common-code-registry.md) · 스펙: [2026-06-05 메타 그리드·공통코드](../specs/2026-06-05-meta-grid-and-common-code.md)
> supersede: **ADR 0030 §2 편집성 파생**(편집·붙여넣기·행추가·undo·저장 = writeContract 있을 때만 → 편집은 항상, **영속만** 게이트) · **ADR 0026 ⑧**(쓰기계약 없으면 grid 전체 자동 readonly — 같은 이유로 폐기) · **ADR 0022 ②의 "search_editor 신설 기각"**(당시 맥락=variant 와 *중복 추가* 금지 → 이번엔 *개명*이라 §3.5 위반 아님).
> 흡수: **B9 구두 결정(파일 없이 'ADR 0031'로 불리던 것 — STATUS에만 기록)**을 이 문서가 정식 승계: ① bulk 엔벨로프·⑤ LWW = **유지**, ② readonly=ignore_on_save 재사용·④ 실증=새 데모 메타 = **폐기**(이 ADR ④·0032 ⑤로 대체), ③ 정적 option-sets = 유지+code-combo 병존(0032). 기구현 S1(`e0d7b51` 빌더 2열)=유효하되 S2에서 재작업.
> 유효·상속: ADR 0028(field-types 레지스트리—키 체계만 확장)·0027(엑셀식 2단계 편집)·0029(단축키·위젯)·0030 의 단일 Grid 호스트 자체.
> **개정(2026-06-06 — /design 참조 정합·D1~D6 확정)**: ④ 의 `"{editor}:{인자}"` 파라미터 문법 **폐기** → `ref_type`/`ref_name` 구조화([ADR 0034](0034-meta-schema-reference-alignment-and-migrations.md) 정합·0032 ④ 개정 동기) · ⑤ 의 "readonly=저장 제외 병합·`ignore_on_save` 드롭" **폐기** → 분리 유지(참조 동형 — D2) · ④ 이행 "dev synchronize+재시드" → **정식 마이그레이션**(0034·§3.19) · 멀티테넌트 골격=[ADR 0033](0033-multi-tenancy-skeleton.md). 슬라이스 S2~S5 재정의=스펙 §8.

## 1. 맥락 — 무엇이 문제인가

참고한 성숙 어드민 프레임워크 수준의 "데이터 주도 메타 + 그리드 능력"에 비해 현 구조는 네 가지가 미달이다(코디네이터 조사 + 사용자 확정):

1. **일반 그리드가 편집 불가**: 단일 Grid(ADR 0030)는 `writeContract` 유무로만 편집을 켠다. 서버 소스 읽기 화면(/demo·/test)은 계약이 없어 셀 클릭이 `startEdit` 의 `if (!editable) return` 에서 막힌다.
2. **readonly 3분산**: 도메인 `menu_columns.ignore_on_save`(저장 제외) + 웹 `GridColumn.readonly`(편집 불가)·`lockWhenSaved`(저장 후 잠금)가 따로 논다 — 편집기 타입의 한 값이 아니다.
3. **타입 체계 4분열**: `ColType`(논리타입 enum)·`gridEditor`(자유 문자열)·`SearchVariant`(닫힌 enum)·`formEditor`(정의만)가 제각각 — 컨텍스트별 편집기 타입이 통일된 코드 그룹으로 관리되지 않는다.
4. 공통코드 부재(→ ADR 0032).

사용자 고정 요구(R1~R4, 협상 대상 아님): 메타=DB 단일 출처 + 컨텍스트별 편집기 코드그룹 / readonly=편집기 타입의 한 값 / 모든 그리드 기본 편집 가능(기본기 전부 내장) / DB 저장=별개 관심사(저장 버튼 게이트).

## 2. 결정 ① — 모든 그리드 편집 기본화 (R3)

- `startEdit` 의 writeContract 게이트를 제거한다: **편집·복붙·행추가/삭제·undo·fill·단축키 = 항상**(서버 소스 화면 포함). 셀의 편집 가능 여부는 **그 셀의 편집기 타입만** 결정한다(readonly·key, ④).
- **미지정(`grid_editor` null) 기본 편집기 = colType 파생**: string→text · number→number · boolean→boolean · date→date · datetime→datetime. 메타 변경 0으로 모든 기존 화면이 즉시 편집 가능해진다.
- 이것은 **동작 변경**이다(§3.9) — 단독 슬라이스(S1)로 분리하고 기존 전 화면 회귀 게이트를 명시한다(스펙 §8).

## 3. 결정 ② — 저장 = 별개 관심사, 저장 버튼 게이트 (R4)

- **WriteContract 의 의미를 "편집 허가"에서 "영속 계약"으로 축소**한다: 저장 버튼 노출과 commit 만 게이트하고, 편집 자체는 게이트하지 않는다. 저장 버튼이 없는 화면은 편집은 되되 **휘발**(영속 안 됨 = 사실상 수정 불가와 동치 — 사용자 수용, 0026 ⑧ "편집되는 척 금지"의 재정의).
- 저장 경로: `menu_buttons` 의 save 액션 + `menus.grid_save_url` → **bulk POST `{created, updated, deleted}`**(B9 확정 유지) → 백엔드 **단일 트랜잭션 all-or-nothing**(§3.11 — 실패 시 전체 롤백+§7.6 원인 메시지) · 동시성 = **last-write-wins**(B9 확정 유지).
- `grid_save_url` 도 `resource_url` 과 동일 원칙: **각 모듈이 손수 만든 계약 엔드포인트**(제네릭 백엔드 데이터접근 기각 = ADR 0021 경계 유지).
- 서버 소스에서 dirty 존재 중 페이지/정렬/검색 변경 = **미저장 이탈 경고 후 폐기**(I-27 다이얼로그 재사용). dirty 오버레이를 페이지 간 유지하는 안은 기각(정렬/검색 변경과 의미 충돌·복잡).

## 4. 결정 ③ — 컨텍스트별 편집기 타입 = 공통코드 그룹 (R1)

편집기 타입을 **컨텍스트별 코드 그룹 4종**으로 관리한다. 그룹은 **공통코드 DB**(ADR 0032)에 시드한다 — 공통코드 레지스트리의 첫 소비처(자기참조 부트스트랩).

| 그룹(common_codes.name) | 값(details.name) |
|---|---|
| `ENTITY_FIELD_TYPE` | string · number · boolean · date · datetime (기존 ColType 카탈로그화 — 논리타입은 유지) |
| `GRID_COLUMN_EDITOR` | **readonly · key** · text · number · boolean · date · datetime · textarea · select · code-combo (10종) |
| `SEARCH_FIELD_EDITOR` | text · number · range · date · dateRange · boolean · select · multiSelect · code-combo |
| `FORM_FIELD_EDITOR` | (예약 — 빈 그룹. 폼엔진 N4에서 채움) |

- **이중 역할 명시**: DB 코드그룹 = **빌더 드롭다운 노출 카탈로그**(데이터 주도 열거) / 프론트 field-types 레지스트리 = **구현 권위**(DB에 키만 있고 프론트 def 가 없으면 렌더 불가 → §7.6 ⚠ fallback). 새 편집기 = 프론트 def 등록 + 코드그룹 행 추가.
- **`variant` → `search_editor` 컬럼 개명**: 닫힌 `SearchVariant` enum 폐기 → 자유 문자열(카탈로그 권위=코드그룹). 3컨텍스트 네이밍 완전 통일(grid_editor·search_editor·form_editor — 참조 스키마 동형 확인). 이행=정식 마이그레이션(~~dev synchronize+재시드~~ → 2026-06-06 개정·ADR 0034).
- **선언 = `ref_type`/`ref_name` 구조화**(2026-06-06 개정 — `"{editor}:{인자}"` 파라미터 문법 폐기): 편집기 컬럼(grid/search/form_editor)엔 **순수 편집기 키만**, 바인딩 인자는 별도 컬럼 — `editor='code-combo'`+`ref_type='CommonCode'`+`ref_name='{그룹명}'`(DB, ADR 0032) · `editor='select'|'multiSelect'`+`ref_type='OptionSet'`+`ref_name='{옵션셋}'`(프론트 정적 option-sets, ADR 0028). 파싱 0·빌더=편집기 드롭다운+참조 칸 분리 입력. 역할 구분: UI 전용 고정 선택지=OptionSet(코드 배포로 변경), 도메인 코드값 매핑=CommonCode(운영 변경).
- hidden 편집기 값은 **제외**: gridRank=null/0 이 이미 "그리드 미노출"을 담당(중복 정의 금지 §3.5). resource-*·image-* 는 deferred(등록 계약만 확정).

## 5. 결정 ④ — readonly·key 를 편집기 타입 값으로 수렴 (R2) **[2026-06-06 개정: ignore_on_save 분리 유지]**

- **`grid_editor='readonly'`** = 편집 진입 불가 + muted 렌더(기존 locked 셀 스타일 재사용) — **표시·편집만 관장**. ~~저장 payload 제외·`ignore_on_save` 드롭~~ → **개정(D2·참조 동형)**: 저장 payload 제외는 **`ignore_on_save` 컬럼이 단독 권위**(존치) — 두 직교 개념을 분리 유지("편집 가능하되 저장 제외" 표현 가능). 웹 `GridColumn.readonly` boolean prop 흡수는 유지(editor 키로).
- **`grid_editor='key'`** = 신규 행에선 text 편집, 저장된 행(serverId 有)에선 잠금, 저장 payload 에 포함(행 식별·생성에 필요). → 웹 `lockWhenSaved` prop **흡수**(첫 소비처=빌더 name 열).
- 기존 시드의 `ignore_on_save=true` 행은 그대로 둔다(이관 폐기) — 편집까지 막을 컬럼만 `grid_editor='readonly'` 를 병기한다(빌더 그리드셋업이 두 칸을 모두 노출).

## 6. 대안 / 기각

- **통합 단일 타입 + 컨텍스트 플래그**(D1 대안): 그리드 전용 값(readonly·key·textarea)과 검색 전용 값(range·multiSelect)이 절반 이상 겹치지 않아 플래그 행렬이 더 복잡. 기각 — 컨텍스트별 그룹.
- **프론트 정적 enum 으로 컨텍스트 서브셋 유지**: R1(코드 그룹 관리) 취지와 거리, 빌더 드롭다운이 코드 하드코딩으로 남음. 기각.
- **hidden 편집기 값**: gridRank 와 중복 정의(§3.5). 기각.
- **dirty 오버레이 페이지 간 유지**: 정렬/검색 변경과 의미 충돌·복잡도. 기각 — 경고 후 폐기.
- **bulk save 부분 성공 허용**: 클라/백엔드 양쪽 복잡도 상승, 드래프트가 살아 있어 재시도 쉬움. 기각 — all-or-nothing.
- **variant 이름 유지(값만 코드그룹)**: 마이그레이션 0이지만 grid_editor 와 네이밍 비대칭 영구 잔존. 기각 — 개명.

## 7. 트레이드오프

- 편집 기본화는 읽기 화면에서 "실수 편집"을 허용한다 — 휘발(저장 버튼 없음)이라 저위험이고 undo 가 있다. 수용.
- 저장 버튼 부재 = 영속 불가라는 신호가 암묵적이다 — dirty 카운터(기존)와 저장 버튼 부재로 충분하다고 보고, 혼동이 실측되면 §7.6 안내를 추가한다.
- `search_editor` 개명은 도메인·ORM·매퍼·API·시드·프론트·빌더를 한 번에 건드린다 — 단독 슬라이스(S2)+grep 게이트(잔존 `variant` 0)로 통제.

## 8. 슬라이스 (2026-06-06 재정의 — 스펙 §8 이 권위)

S1(편집 기본화+저장 게이트 골격 — **✅ 완료**) → S2(마이그레이션 체계+멀티테넌트 골격+스키마 정합·개명, ADR 0033/0034) → S3~S5 는 ADR 0032(공통코드). 상세·게이트=스펙 §8. **다음 /next = S2.**
