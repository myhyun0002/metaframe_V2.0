# 0090 — 공용 액션 모달 셸 + 배정 체크리스트 컴포넌트

> 상태: 채택 · 날짜: 2026-06-13 · 스펙: [2026-06-13 vben UI/UX 이식](../specs/2026-06-13-vben-uiux-port.md)
> 기반: [0079 마이크로 인터랙션·애니](0079-micro-interactions-and-animation.md)·[0085 버튼 컬럼·셀 액션](0085-button-field-type-and-meta-role-screen.md)·[0071 Card/Label 공용 프리미티브](0071-card-and-label-primitives.md)

## 맥락

역할/계정/권한 관리의 팝업이 제각각이라는 사용자 피드백. 코드 진단(추측 0):

- **셀 앵커 팝업 잔재 없음.** 담당 계정·역할 부여·권한 설정 모달은 셋 다 이미 공용 Dialog(중앙 모달·vben dialog 동형·fade+zoom95+slide 300ms·0079)를 쓴다. 셀에 좌표 앵커한 자체 div 팝업은 탭바 우클릭 컨텍스트 메뉴 1곳뿐(별개·정당). vben 실측에도 셀 앵커 팝업은 없고 **중앙 Modal + 다중선택 체크리스트(Tree/Checkbox)** 가 표준 → 중앙 Dialog 유지가 vben 정합.
- **진짜 불일치 셋**: ① 공용 "모달 셸" 컴포넌트가 없어 모달 6종이 각자 Dialog 조각(헤더 타이틀·설명·로딩/에러 3상태·푸터)을 인라인 조립(중복·드리프트) ② 공용 `Checkbox`(0071 계열 토큰 프리미티브)가 있는데 모달들은 네이티브 `<input type="checkbox">`(각짐·OS 기본·토큰 무시)를 사용 ③ 같은 "부여/회수"인데 담당 계정=체크박스 리스트 / 역할 부여=칩+Select 드롭다운으로 UX가 갈림.

## 결정

### 1. `ActionModal` — 표준 액션 모달 셸 (L1·`components/ui/action-modal.tsx`)

공용 Dialog 위에 "헤더(타이틀·muted 보조문구·우측 슬롯) + 본문(로딩/에러/내용 3상태) + 푸터" 레이아웃을 한 번 정의한 래퍼. 소비 화면은 데이터·제출 로직만 children/footer 로 넘긴다. `status`(loading/error/ready)로 비동기 3상태(§7.5)를 셸이 대신 그리고, `size`(sm/md/lg/xl/wide)로 너비를 단계화한다(기본 lg=vben dialog 약 520px). 폼 모달은 submit 버튼이 form 안에 있어야 하므로 footer 를 비우고 children 에 폼 전체를 담는다.

### 2. `AssignmentList` — 배정 체크리스트 (L1·`components/ui/assignment-list.tsx`)

"여러 항목 중 보유한 것을 체크로 켜고 끄는" 다중 부여/회수 UI 의 공용 컴포넌트. 공용 `Checkbox`(포인트 컬러 채움·radius·접근성)로 행을 그리고, 토글은 `onToggle(id)`로 부모에 위임(부여/회수 API·낙관 반영은 부모 소유). caption(상단 라벨)·emptyText(0건 빈 상태)·itemAriaLabel(접근명) props.

### 3. 모달 6종 전면 통일 (데모 호스트)

- **담당 계정**(role-action-modals): ActionModal + AssignmentList.
- **역할 부여**(account-action-modals): 칩+Select 폐기 → ActionModal + AssignmentList(담당 계정과 동일 체크리스트·사용자 확정). 로딩/에러 3상태 추가.
- **권한 설정**(role-permission-modal): ActionModal(size=wide·headerSlot=저장 상태) + 격자 네이티브 체크박스 → 공용 Checkbox.
- **역할 생성·계정 추가·비밀번호 변경**(폼): ActionModal(footer 에 제출/닫기 + form 속성 연결).

### 4. 셸 시각 디자인 vben 정합 (헤더/본문/푸터 구분선 + 패딩)

초기 셸은 패딩·구분선 없이 조각만 세로로 쌓아 콘텐츠가 모달 가장자리에 붙고 "간이로 막 만든" 꼴이었다(사용자 스샷). vben Modal(`@core/ui-kit/popup-ui/modal.vue` + shadcn dialog) 실측에 맞춰 셸을 세 섹션으로 재설계한다 — 본체는 패딩 없는 세로 flex(`flex flex-col gap-0 overflow-hidden p-0` + `max-h-[85vh]`)이고 여백·구분선은 각 섹션이 소유한다:

- **헤더**: `px-5 py-4 border-b` · 타이틀 `text-lg font-semibold`(+titleNote muted·headerSlot) · 설명 `text-sm text-muted-foreground` · `pr-8` 로 우상단 닫기 X 자리 확보(X 는 DialogContent 가 absolute 로 그림).
- **본문**: `px-5 py-4 min-h-0 overflow-y-auto` · 헤더/푸터와 같은 px-5 선에 정렬 · 셸 max-h 안에서 넘치면 본문만 스크롤 · status 로딩/에러도 이 섹션 안에서 같은 패딩으로 그린다.
- **푸터**: footer prop 있을 때만 `px-5 py-3 border-t justify-end gap-2`.

**폼 모달도 같은 구조로 통일**: 제출/닫기 버튼을 children 인라인 행에서 footer prop 으로 올리고, footer 의 submit 버튼은 `form="{id}-form"` 속성으로 children 안 `<form id>` 에 연결해 폼 밖 버튼에서도 제출되게 한다(account-create-form·account-password-form·role-create-form). children 엔 입력 필드만 남아 본문 패딩 안에 정렬된다. AssignmentList·권한 격자는 본문 섹션 패딩 안에서 좌우 정렬(자체 바깥 마진 없음 — 이중 여백 0). DialogContent(계약)는 불변 — 여백·구분선·타이포는 전부 ActionModal 셸 책임.

### 5. 닫기 시각 신호 + 체크박스 가시성 상향 (시각·비파괴)

모달 체크박스가 흐려 "어디를 클릭할지" 모르겠고 닫기 신호가 약하다는 사용자 피드백:

- **공용 `Checkbox` 미체크 테두리 대비 상향**: `border border-input`(90% 라이트 그레이·거의 안 보임) → `border-2 border-muted-foreground/50`(또렷한 2px 중간 그레이). 체크 시 포인트색 채움·`rounded-sm`(라디오와 구분)은 유지. 단일 출처라 그리드 boolean 셀·검색폼 multiSelect·배정 리스트·권한 격자에 일관 적용(§7.3 흐릿 금지·§3.5).
- **DialogContent 우상단 X 닫기 hover 빨강**: opacity 변화만 있던 X 에 `hover:text-destructive` 추가 — 올리면 빨강으로 "닫는다"는 신호. 동작(클릭=닫기) 불변. DialogContent(계약)지만 시각·비파괴 변경이라 허용 — 모든 모달·커맨드 팔레트에 일관 적용.
- **닫기/취소 버튼 빨강(`destructive-outline` 버튼 변형 신설)**: Button cva 에 `border-destructive text-destructive bg-background hover:bg-destructive/10` 변형 추가(큰 솔리드 빨강 채움 금지·테두리/글자/연한 hover 틴트로 또렷·§7.3). 6개 모달의 닫기/취소에 적용, 주 동작(생성·변경·저장 포인트색)은 불변.

## 기각

- **셀 앵커 Popover 로 전환**: vben·기존 코드 둘 다 중앙 모달이 표준 — 앵커 팝업은 회귀·근거 없음.
- **역할 부여 칩+Select 유지**: 같은 부여/회수의 UX 이원화를 남김 — 사용자가 체크리스트 통일을 확정.
- **3상태를 별도 컴포넌트로 추가 분리**: ActionModal `status` 한 곳으로 충분(YAGNI).

## 계약 영향

- **비파괴 additive**: `@metaframe/web/components/ui/action-modal`(`ActionModal`)·`@metaframe/web/components/ui/assignment-list`(`AssignmentList`·`AssignmentItem`) 신규 공개 표면(§8.3 — exports `./*` 와일드카드로 자동 노출). Button 에 `destructive-outline` 변형 추가도 additive(기존 변형·기본값 불변). Checkbox 미체크 테두리·DialogContent X hover 색은 시각 강화만(props·동작 불변). 기존 표면(Dialog·Checkbox·시드·메타 타입) 계약 불변. 동작·데이터 회귀 0(순수 UI 통일).
- **L2 통보**: vben UI/UX 이식 묶음 합류 — 도메인 중립·발송 사용자 지시 후.

## 검증

게이트 green: build·test 280·test:it 233·depcruise(258+113·0위반)·dist 실재·web .mjs 98·demo:check(next build exit 0·Compiled successfully). **死메타0**: 모달 3종 전부 ActionModal·배정 2종 AssignmentList 채택·직접 Dialog 조립/네이티브 체크박스/칩+Select 잔재 0(grep)·셸 props(헤더 구분선·본문 패딩·footer 구분선·form 연결 submit) 전부 실제 적용. **데모 시각(§5.2)**: 5종 모달(담당 계정·역할 부여·권한 설정·역할 생성·계정 추가·비밀번호)이 같은 vben 셸(중앙 카드·헤더/푸터 구분선·넉넉한 본문 패딩·일관 타이포·토큰 체크박스·fade+zoom 애니)로 열림·콘텐츠가 가장자리에 붙지 않음·회귀 0 — 사용자 확인 몫.

§5 시각 보강 라운드(체크박스 가시성·X hover·닫기 빨강) 게이트도 green: build·test 280·test:it 233·depcruise(258+113·0위반)·dist 실재·web .mjs 98·demo:check exit 0. **死메타0**: 미체크 체크박스 `border-2 border-muted-foreground/50` 전 6모달·그리드·검색폼 일관 적용·X `hover:text-destructive`·닫기 6버튼 `destructive-outline` 실제 적용(grep). **데모 시각**: 체크 위치 또렷·X 올리면 빨강·닫기 빨강 — 사용자 확인 몫.
