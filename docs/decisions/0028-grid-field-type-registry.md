# 0028 — 그리드 필드 타입 레지스트리: 표시·편집·검색 일원화 + 전 위젯 실구현 + dirty 전체 블루 + 컬럼/행 재정렬 + picker 1클릭

- 상태: **구현 완료** (2026-06-04, 8단계 전부 + 실 브라우저 게이트 50/50 green — §11 참고. 단 결정 ④(dirty solid)·⑤(picker 1클릭)는 구현 중 사용자 CLAUDE.md 개정으로 §11 과 같이 supersede)
- 관련: [스펙](../specs/2026-06-04-grid-field-type-registry.md) · ADR 0021(메타 주도)·0022(컬럼별 검색·op 이중 소유)·0025(EditGrid)·0026(범위선택+클립보드)·0027(셀 2상태 편집)
- supersede: **ADR 0027 의 타입별 하드코딩 셀 렌더**(EditorCell if/else·displayText·checkbox 특례)와 **0027 후속 ① dirty 코너 삼각**, **columns.tsx renderCell switch·search-filters widgetInput 맵**을 이 레지스트리가 흡수·대체한다(동작 회귀 0). 0027 의 편집 모델(클릭=선택·진입 편집·커밋/원복)·0026 의 범위선택/클립보드 자체는 그대로 유효.

## 1. 맥락 — 무엇이 문제인가

ADR 0025/0026/0027+후속 8종으로 그리드 기본기는 섰지만, **필드 타입 로직이 세 곳에 하드코딩**되어 있다:

1. 읽기 표시: `web/lib/grid/columns.tsx` `renderCell`(badge/link/image/tag switch)+`formatValue`
2. 셀 편집: `web/components/data-grid/edit-grid.tsx` `EditorCell`(text/number/select if/else)+`displayText`+checkbox 특례(모드리스 토글·clearRange false·붙여넣기 TRUTHY_RE)+`applyPaste` 타입 강제
3. 검색 위젯: `web/components/data-grid/search-filters.tsx` `widgetInput` 맵(text/number/date/boolean 4종)

같은 "타입" 지식이 삼원화되어(§3.5 위반 상태) 새 타입 1개를 붙이려면 세 파일을 고쳐야 한다. 추가로:
- range·dateRange·select·multiSelect 검색 위젯 미구현("(준비 중)"), 편집 셀에 date·boolean(통일된) 타입 없음.
- 콤보/피커 셀은 클릭→(선택)→더블클릭→(input)→클릭 3동작이 필요(자동 open 없음).
- dirty 표시=코너 삼각 — 사용자 결정으로 "누가 봐도" 수준(셀 전체 블루)으로 격상.
- 컬럼 좌우 순서·행 순서를 화면에서 못 바꾼다(빌더 rank 숫자 입력만).

## 2. 결정 ① — 단일 FieldTypeDef 레지스트리 (완전 일원화)

**fieldType(키) → FieldTypeDef** 단일 레지스트리(`web/lib/grid/field-types/`)를 신설하고, 읽기 DataGrid·편집 EditGrid·검색폼이 **전부 이 레지스트리로만 렌더**한다. 그리드/검색폼 컴포넌트에서 **타입별 if/else 0**(게이트로 grep 증명).

FieldTypeDef 는 한 타입의 모든 측면을 한 곳에 담는다(정확한 형상은 스펙 §3):
- `display`(읽기 표시 + 편집 그리드 표시 모드 — 모드는 ctx 로 구분, 0027 "드래프트=원시 문자열" 의미 유지)
- `edit`(편집 위젯 렌더·진입 방식 `clickToEdit`·자동 open·모드리스 여부·빈 값)
- `paste`(붙여넣기 타입 강제 — 0026 TRUTHY_RE·select label 매칭이 여기로 이동)·`copy`(원시 값)
- `search`(검색 위젯 렌더·URL 키 인코딩 — range/dateRange=2키)
- `options`(정적/동적 옵션 소스 계약)

**"완전 일원화 vs 표시 공유" fork → 완전 일원화 채택.** 단 capability 는 옵셔널이다: badge/link/image/tag=표시 전용(edit·search 없음), range/dateRange=검색 전용 composite(셀 편집 타입 아님). 부분 구현이 자연스럽고, 호출측은 "있으면 쓰고 없으면 그 표면에 안 나온다"로 균일 처리한다.

**타입 키 네임스페이스 통일**: 메타의 `variant`(검색)·`gridEditor`(표시)·빌더 `EditColumn.editor`(편집)가 전부 이 한 레지스트리의 키를 참조한다. `checkbox`→`boolean` 으로 키를 통일(기존 'checkbox' 는 별칭으로 해석 — 메타·코드 회귀 0).

기각: 표시만 공유하고 편집/검색은 따로(=삼원화가 이원화로 줄 뿐 같은 문제 잔존) · AG Grid 등 라이브러리 교체(ADR 0026 ① 기각 계승 — 전 그리드 재작성·범위/클립보드 Enterprise 유료).

## 3. 결정 ② — 전 위젯 실구현 범위 (프론트 vs Phase 4)

**지금(이 ADR) 실구현**: text · number · **date** · **boolean** · **range(gte+lte 2키)** · **dateRange(2키)** · **select(정적)** · **multiSelect(정적)** — 검색 위젯 8종 전부 + 편집 셀에 date·boolean(통일)·select. "(준비 중)" 으로 남는 건 **진짜 백엔드 의존(lookup/apiSelect 동적 데이터 소스)뿐**이며 그 **등록 계약(OptionSource)은 지금 확정**한다(스펙 §5) — Phase 4 는 데이터 소스 구현만 꽂는다.

**정적 옵션 선언 = variant 파라미터 문법(신규 DB 필드 0)**: `variant = "select:{optionSetKey}"` / `"multiSelect:{optionSetKey}"`. optionSet 은 프론트 option-set 레지스트리(한 곳)에 등록한 이름 붙은 정적 선택지 집합. `variant` 는 자유 문자열 컬럼이라 백엔드·마이그레이션 0. 빌더 조회셋업의 variant 드롭다운은 레지스트리에 등록된 세트를 열거해 자동 확장된다(데이터 주도). Phase 4 동적 소스도 같은 문법(`select:ref_brand` 등)으로 키만 등록한다.

기각: `menu_columns.search_options` 신규 컬럼(백엔드+마이그레이션 — variant 파라미터로 충분, YAGNI) · `searchInitVal` 재사용(이미 다른 의미).

## 4. 결정 ③ — 백엔드 최소 편차 2건 (명시·이것뿐)

원칙은 "프레임워크=전부 `web/`·백엔드 변경 0"이나, 다음 2건은 물리적으로 프론트만으로 불가해 **명시 편차로 채택**한다:

1. **`grid-query.ts` 에 op `in` 1개 추가**(`src/shared/query/`): multiSelect 의 "선택값 N개 중 하나(OR)" 매칭은 기존 like/eq/gte/lte 로 표현 불가. 값=콤마 결합 문자열, 매칭=대소문자 무시 eq-any(순수 함수 case 1개+단위 테스트). 모듈별 커스텀 쿼리 신설이 아니라 **공유 프리미티브의 표준 op 확장**이다(ADR 0019/0022 계약의 자연 연장).
2. **recommendation 화이트리스트 동기화 몇 줄**(`ranked-brand.ts`): 실측 게이트가 range/dateRange/select/multiSelect 실동작을 증명하려면 `/brands` 에 `searchVolume_lte`·`sourceCount`(eq/in) 등 키가 필요. 이는 ADR 0022 ④ 가 설계한 **"모듈 소유자 동기화" 절차 그 자체**다(op 권위=백엔드 화이트리스트).

date/dateRange 의 gte/lte 는 grid-query 변경 없이 동작한다 — 모듈 `extract` 가 epoch(ms) 숫자를 돌려주면 기존 수치 비교를 그대로 탄다(모듈 소유 영역, 스펙 §6). platform 모듈·admin-api·데이터 모델·메타 스키마 변경 0.

## 5. 결정 ④ — dirty = 셀 전체 블루 + 상태 색 레이어 규칙 (§7.3, 사용자 직접 결정)

dirty 셀은 코너 삼각이 아니라 **셀 배경 전체를 포인트 컬러(블루) solid 로 칠하고 텍스트를 `--primary-foreground`(흰색)로 반전**한다 — 옅은 틴트 금지(§7.3), 누가 봐도 수정됨. 상태가 겹쳐도 읽히는 **채널 분리 레이어 규칙**(단일 출처 = `globals.css` 토큰 + 셀 상태 클래스 한 곳, 스펙 §7):

- **배경(fill) 채널** — 우선순위 `error > dirty > locked > 범위선택 틴트 > 기본`: 에러 셀=`--destructive` 배경+흰 텍스트(에러가 dirty 보다 급함 — 에러 셀은 사실상 항상 dirty 이므로 정보 손실 없음·에러 해소 시 dirty 블루로 자연 복귀), dirty=`--primary` 배경+흰 텍스트, 잠금=muted(현행).
- **링(테두리) 채널** — 활성(앵커) 셀 전용: `ring-primary` 를 또렷하게(현행 `/60` 폐기, §7.3). dirty/에러 배경 위에서는 링 색을 흰색(`--primary-foreground`)으로 반전해 항상 보이게.
- **텍스트 채널** — 배경을 따라 반전. 에러/경고 줄(셀 아래 작은 줄)은 현행 유지하되 색 배경 위에서는 흰색.
- 범위선택 틴트(`primary/10`)는 dirty/에러 solid 배경 위에서 안 보임을 수용한다 — 범위 인지는 이웃 셀 틴트+활성 링으로 충분(트레이드오프 명시).

0027 후속 ① 의 코너 삼각·`data-dirty` 마커는 제거(supersede). 신규 토큰 없음(`--primary`·`--destructive`·`--warning` 재사용).

## 6. 결정 ⑤ — picker 1클릭 (사용자 직접 결정)

select·date·dateRange(셀 편집 시)·향후 lookup 등 **picker 류 def 는 `clickToEdit` 를 선언**한다: 단일 클릭 = 셀 선택(앵커 이동, 0027 모델 유지) **+ 즉시 편집 진입 + 피커 자동 open**(`showPicker()`, 미지원 브라우저 폴백=포커스만 — 게이트는 Chromium 실측). 더블클릭·3클릭 제거, 모든 picker 타입 uniform. text/number 는 현행(클릭=선택, 더블클릭/타이핑=진입) 유지 — 텍스트 셀까지 1클릭 진입하면 범위선택 드래그와 충돌한다. 드래그(≥4px)=범위선택은 picker 셀에서도 그대로(클릭 판정 MOVED_PX 재사용). boolean 은 현행 모드리스 토글(클릭=토글)이 이미 1클릭.

기각: 네이티브 select→자체 팝오버 교체(제어는 좋으나 지금 필요 없음 — showPicker 로 충분, YAGNI).

## 7. 결정 ⑥ — 컬럼 헤더 드래그 재정렬(gridRank 영속) + 행 드래그 재정렬 (사용자 직접 결정)

- **컬럼(좌우)**: 읽기 그리드 헤더를 드래그해 순서를 바꾸면 **표시 중인 컬럼에 gridRank 1..N 재부여 → 바뀐 행만 기존 `updateColumn` PATCH 배치 → `fetchScreenMeta`+`router.refresh()`**(신규 필드·API 0). "뷰 한정 vs 영속" fork → **영속 채택**(사용자 결정 — 단일 운영자 도구라 즉시 영속이 곧 의도). 클릭(<4px)=정렬 토글 유지·드래그(≥4px)=재정렬(리사이즈 핸들과 영역 분리), 드롭 경계 하이라이트, 실패=토스트+원복(§7.6). 이를 위해 렌더 모델 `GridColumn` 에 `id`(menu_columns id) 추가(직렬화 가능 필드 1개).
- **행(상하)**: EditGrid 에 옵셔널 `reorder: { field }` — 행 드래그 핸들로 순서를 바꾸면 **그 field(searchRank·gridRank 등) 드래프트 값을 1..N 재부여**(dirty 로 표시되고 저장은 기존 PATCH 경로). 빌더 마스터/파생 탭이 각자 rank 필드로 켠다. 읽기 그리드 행 재정렬은 없음(순서=서버 정렬의 소관).

## 8. 비하드코딩 강제 (게이트로 증명)

- 그리드·검색폼 컴포넌트에 **fieldType 분기(switch/if-else) 0** — `grep` 게이트로 증명.
- **새 타입 추가 = 레지스트리 등록 1곳** — 게이트가 데모 타입을 defs 에 1개 등록해 표시·편집·검색 세 표면에 그리드/화면 코드 수정 0 으로 뜨는 것을 실증 후 제거.
- 표시·편집·검색·상태색·문구·토큰 = 단일 출처(§3.5·§7.1): defs=field-types 한 곳, 옵션=option-sets 한 곳, 상태 클래스=셀 상태 모듈 한 곳, 문구=messages, 색=globals.css.

## 9. 범위 밖 (ADR 0022 Phase 4 로 분리 — 변경 없음)

동적 lookup(ref_*/공통코드 데이터 소스)·도메인 행 쓰기(save_url)·master-detail 은 백엔드가 필요하므로 Phase 4 그대로. 이 ADR 은 **프론트 프레임워크 + 프론트만으로 되는 위젯 전부 + §4 의 명시 편차 2건**까지다. 회귀 0 경계(협상불가): 0026 범위선택+복붙·빌더 CRUD/저장·읽기 그리드(정렬·검색·페이저·리사이즈)·기존 화면(/brands·/demo·/overview·/settings/menus).

## 10. 트레이드오프

- 레지스트리 간접화로 파일 1~3개가 새로 생기지만, 타입 지식 삼원화(세 파일 동시 수정)가 사라지고 새 타입=등록 1곳이 된다 — 메타 주도 1원칙의 프론트 완성.
- dirty solid 블루는 시각적으로 강하다 — 의도된 강함(사용자 결정·§7.3). 범위선택 틴트가 dirty 셀 위에서 안 보이는 것은 수용(활성 링·이웃 셀로 인지).
- 읽기 그리드에서 컬럼 드래그=즉시 영속은 실수 드래그도 저장한다 — 단일 운영자 도구라 수용하고, 실패·성공을 토스트로 보인다. 다시 드래그하면 복귀.
- grid-query `in` 은 백엔드 편차지만 ~10줄 순수 함수 확장이며, 이것 없는 multiSelect 는 "동작하는 척"(§7.6 위반)이 된다.

## 11. 구현 결과 — 사용자 개정 2건 (이 ADR 의 결정 ④·⑤를 supersede — 권위는 CLAUDE.md §7.3·§7.5)

구현 결과를 보고 사용자가 CLAUDE.md 를 직접 개정해 두 결정이 다음으로 대체됐다(코드도 그렇게 반영·게이트도 개정판 기준):

1. **결정 ④ dirty=셀 전체 solid 블루 → 폐기.** §7.3 개정: *글자 뒤 큰 채움은 솔리드 진파랑(흰 글자) 금지* — dirty/error 셀은 **연한 틴트(`primary/10`·`destructive/10`) + 또렷한 1.5px 포인트 테두리(inset box-shadow) + 진한 글자**로 표현한다(또렷함=채도가 아니라 테두리·대비). 솔리드는 1차 버튼·포커스 링 같은 작은 포인트만. 활성 링은 또렷한 `ring-primary`(흰 반전 분기 불필요해져 삭제). 단일 출처=`web/lib/grid/cell-state.ts` 그대로.
2. **결정 ⑤ picker 1클릭 → 폐기.** §7.5 개정: *편집 셀=엑셀식 2단계(협상 불가)* — ① 첫 클릭=선택/활성만(피커 강제 오픈 금지) ② **선택된 셀 재클릭**(또는 Enter·더블클릭·타이핑)=편집 진입, 피커 류(select·date)는 **그때** 자동 open ③ 편집 글자 항상 또렷(`text-foreground` 명시) ④ 팝업은 셀 앵커·불투명. def 플래그는 `clickToEdit`→**`picker`** 로 개명(의미=진입 시 자동 open 대상).

구현 편차(설계 대비 — 전부 §3.9 보고용 기록): `GridColumn` 에 `id` 외에 `gridRank` 도 추가(재정렬 시 "바뀐 컬럼만 PATCH" 판별은 원래 rank 를 알아야 정확 — 직렬화 가능 숫자 1개) / `cellClass`(숫자 등폭 등 셀 표시 클래스)도 def 로 일원화(columns.tsx 의 colType 분기 잔재 제거) / 붙여넣기 스킵 통계 `selectSkipped`→`typeSkipped` 일반화(타입 강제 불일치 전반·date 등).
