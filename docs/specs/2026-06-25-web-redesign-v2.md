# 웹 어드민 비주얼 고도화 (Web Redesign v2)

> 설계 · 코드 0 · 2026-06-25
> 시각 SSOT: `design_handoff_web_redesign/`(README §0~§7 + `Web Redesign v2.dc.html` 전 화면 픽셀 마크업 + `Sample Shared Grid (component source).dc.html` 그리드 단독 소스). 22MB standalone 은 열지 않는다.
> 관련 ADR: [0118](../decisions/0118-web-admin-visual-redesign-v2.md). 선행: [0017](../decisions/0017-frontend-introduction-tokens-wiring.md)(토큰)·[0076](../decisions/0076-dynamic-theme-engine-and-dark-mode.md)(테마 엔진·다크)·[0111](../decisions/0111-design-system-enhancement-tokens-and-micro-interactions.md)(motion·shadow 토큰·마이크로 인터랙션)·[0112](../decisions/0112-soft-visual-tone-and-refined-motion.md).

---

## 1. 목적

기능·정보구조·라우팅·메타 구동은 **그대로 두고**, 셸·그리드·검색바·툴바·페이지네이션·팝업·상태·피드백·로그인·대시보드·워크스페이스의 **비주얼/타이포/모션을 시안 한 벌로 통일**한다. 화면별로 제각각인 폰트 크기·굵기·색·구분선·호버를 단일 공유 시스템(토큰 + 공통 컴포넌트)으로 수렴해 미감 상한을 시안 수준으로 끌어올린다.

핵심 원칙(불변):
- **색·radius·폰트 = 테마 엔진/`tokens.css` 런타임 소유.** 시안 hex 는 `var(--token)` 으로 매핑한다 — 화면 코드에 hex/px 하드코딩 금지. 시안값은 데모 **기본 프리셋**에만 정렬하고, 신규 팔레트는 단일 출처에 **additive** 로 추가한다.
- **카피 = `messages.ts` 단일 출처.** 시안 한글 문구는 메시지 키로 치환한다.
- **死메타 0.** 고도화는 전부 실제 런타임에 적용된다(설정 칸만 만들고 안 먹히는 것 금지). 타이포 토큰은 전 화면 실사용·글자크기 슬라이더 실연동·시안 모든 픽셀이 런타임 반영. grep/preview 로 증명한다.

## 2. 범위

### 포함
- §3 통일 결정(그리드 세로선 제거·우측 페이지네이션·타이포 단일 스케일·버튼/사이드바 호버·필드 라벨·이징)을 전 화면에 적용.
- §4 공유 컴포넌트 8종(DataGrid·SearchBar·Toolbar·Pagination·DateRangePicker·ValuePickerModal·States·Feedback)을 시안 픽셀로 정렬. DateRangePicker 듀얼먼스는 신규.
- §2 화면 8종(로그인·대시보드·워크스페이스·공통그리드·기간선택·테마설정·상태·피드백)의 비주얼·모션.
- §5 토큰(신규 색/그림자/타이포)·§6 폰트/아이콘 매핑.

### 제외 (불변)
- 기능·라우팅·메타 스키마·동적 화면 생성·HTTP 계약 형상.
- 공개 컴포넌트 **props 형상**(룩 교정은 비파괴 — props/동작 불변).
- 색·radius·폰트 토큰 **값**(테마 엔진이 런타임 소유·사용자가 14프리셋+커스텀으로 고름). 데모 기본 프리셋만 시안 정렬.
- E2E 자동화(YAGNI). 픽셀 검증은 demo-web(:4001) preview 수동 대조(§5.2).

## 3. 현재 시스템 실측 (대조 기준)

`@metaframe/web` 직독 실측 결과:
- **타이포 토큰 없음** — `tokens.css` 에 폰트(Pretendard)만, font-size/weight **스케일 토큰 0개**(16px 기준 rem 만).
- motion·shadow·색 토큰 **있음** — `--ease-ios`=`cubic-bezier(.32,.72,0,1)`(시안 표준 이징과 동일)·`--ease-standard/emphasized/soft`·`--duration-fast/base/slow`(150/300/500)·`--shadow-sm~xl`·`--primary`/`--cell-select`/`--muted`/`--border` 등.
- **그리드 세로 구분선 `border-r` 현존**(header/body) — 시안은 제거 대상.
- 그리드 헤더 `h-11`(44)·행 `h-12`(48)·헤더 bg `muted`·행 호버 `hover:bg-muted/50`.
- **DateRangePicker 듀얼먼스 부재 확정** — 현재 `dateRangePair` = 텍스트 2칸(`from ~ to`) 입력. `react-day-picker`(calendar.tsx) 기반 단일 `DatePopover` 만 존재.
- 시머/스켈레톤: `Skeleton`(`animate-pulse`)·busy 오버레이(`Loader2` 스핀) 있음 — 시안의 행별 `shimmer 1.4s`·빈 상태 104 원형 floating 은 신규.
- 사이드바 활성 = `bg-primary text-primary-foreground`(**솔리드 진파랑**) — 시안은 `accent-weak` 틴트+좌 3px 바(§7.3 "글자 뒤 큰 채움 솔리드 금지" 와도 정합).
- 버튼: transition·active(scale/brightness) 있음 — 시안의 **활성만 translateY(-2px)+버튼색 그림자** 호버는 신규.
- 페이지네이션: 우측 정렬(`justify-end`)·페이지당 select·번호 페이저 **구조 OK** — 픽셀만.
- 차트(ECharts): 팔레트 hex 고정 — 시안 팔레트로 토큰화.

## 4. 토큰 매핑표 (§5 — 시안 hex → `tokens.css` `var(--…)`)

> 규칙: 색·radius·폰트는 테마 엔진 소유. accent 계열은 **테마 primary 파생**(데모 기본 프리셋에서만 시안 hex 와 일치)·의미색/중립은 **additive 신규 토큰**. 모든 신규 토큰은 `:root` + `.dark` 양쪽 정의(HSL 채널 형식 유지).

### 4.1 색
| 시안 hex | 용도 | 토큰 | 구분 |
|---|---|---|---|
| `#2F6BFF` | accent(버튼·링크·활성·선택 포인트) | `--primary` | 기존(테마 소유·데모 프리셋 정렬) |
| `#EAF1FF` | accent-weak(선택값 배경·범위 밴드·사이드바 활성) | `--accent-weak` | primary 파생(없으면 additive) |
| `#DCE7FF` | accent-soft(저장/적용 soft 버튼 bg) | `--accent-soft` | primary 파생 |
| `#D6E4FF` | accent-line(선택 바 보더) | `--accent-line` | primary 파생 |
| `#00C566`/`#00A857` | up/success(상승·완료) | `--success` | additive(모바일 `--success` 와 공유 가능) |
| `#4C8DFF` | info(차트) | `--info` | additive |
| `#7B2DF5` | violet(아바타 그라데·차트) | `--violet` | additive |
| `#14B8A6` | teal(차트) | `--teal` | additive |
| `#22D3EE` | cyan(차트) | `--cyan` | additive |
| `#E5484D` | danger(삭제·코랄) | `--destructive` | 기존 |
| `#FDECEA`/`#FBDDD9` | danger-weak(삭제 soft bg·호버) | `--destructive-weak` | additive |
| `#17171C` | ink(주요 텍스트) | `--foreground` | 기존 |
| `#3A3C42`/`#4B4D55` | ink-2(데이터·헤더 라벨) | `--ink-2` | additive(또는 foreground 파생) |
| `#6B6E76`/`#8B8D98` | ink-3(라벨·meta) | `--muted-foreground` | 기존/파생 |
| `#A7AAB2`/`#B8BBC2`/`#C7CAD1` | ink-4(비활성·캐럿·플레이스홀더) | `--ink-4` | additive |
| `#FFFFFF` | surface(카드 bg) | `--card`/`--background` | 기존 |
| `#F4F5F7` | sunken/line-soft(가로 구분선·호버 bg) | `--line-soft` | additive(또는 muted 파생) |
| `#FAFBFC` | header-row(그리드 헤더 bg) | `--header-row` | additive |
| `#ECEEF1` | line(표준 보더) | `--border` | 기존 |
| `#E4E6EA` | field-line(입력 보더) | `--field-line` | additive(또는 input 파생) |
| `#F7FAFF` | 행 호버 | `--row-hover` | additive |
| `linear-gradient(150deg,#EEF3FF,#E7EEFF,#F2ECFF)` | brand-grad(로그인) | `--brand-grad` | additive |

### 4.2 radius (시안 → 기존 radius 토큰 파생)
| 시안 | 용도 | 토큰 |
|---|---|---|
| 18 | card/panel | `--radius-card`(또는 `calc(--radius + …)`) |
| 12 | button/input | `--radius`(기본) |
| 10~11 | sub | `--radius-sm` |
| 999 | pill | `--radius-pill` |
| 6~7 | select-box(체크박스) | `--radius-xs` |
| 16~18 | sheet/modal | `--radius-card` |
| 24 | big-frame | `--radius-xl` |

> radius 도 테마 엔진 소유(사용자가 둥근 정도 조절). 시안 수치는 **기본 프리셋 기준 상대 스케일**로 매핑하고, 슬라이더가 전체를 비례 조절하도록 둔다(死메타0 — 테마설정 radius 슬라이더 실연동).

### 4.3 그림자 (additive — 색별 호버 그림자)
| 시안 | 토큰 |
|---|---|
| `0 1px 2px rgba(20,21,26,.03)` (card) | `--shadow-sm`(기존) |
| `0 10px 22px rgba(47,107,255,.40)` (hover-blue) | `--shadow-hover-blue` |
| `0 8px 16px rgba(47,107,255,.20)` (hover-soft) | `--shadow-hover-soft` |
| `0 8px 16px rgba(229,72,77,.28)` (hover-coral) | `--shadow-hover-coral` |
| `0 7px 16px rgba(20,21,26,.12)` (hover-neutral) | `--shadow-hover-neutral` |
| `0 16~30px 40~80px rgba(20,21,26,.16~.24)` (popover/modal) | `--shadow-md`/`--shadow-lg`(기존 매핑) |

> 호버 그림자 색은 **버튼색을 따른다**(파랑 버튼=blue·삭제=coral·보조=neutral). 토큰명으로 분리해 컴포넌트가 variant 별로 고른다.

### 4.4 모션 (대부분 기존 재사용 + keyframe 신설)
- 표준 이징 = `--ease-ios`(`cubic-bezier(.32,.72,0,1)`) **기존**. 차트 드로잉은 `cubic-bezier(.4,0,.2,1)`(`--ease-standard` 기존).
- duration: hover `.16~.18s`(≈`--duration-fast` 150)·entrance `.5~.7s`·shimmer `1.4s`·차트 `.8~1.6s` — 신규 duration 은 keyframe 에 직접 명시(고정 제약·튜닝 대상 아님·이름 붙은 상수).
- **신규 @keyframes**(전역 1곳·`prefers-reduced-motion: reduce` 존중): `fadeUp`·`scaleIn`·`popIn`·`shimmer`·`sheen`·`glowRing`·`pulseDot`·`orbA`·`orbB`·`orbC`·`floatY`·`drawLine`·`ringGrow`·`countUp`·`barIn`·`growUp`. (정의는 시안 `Web Redesign v2.dc.html` lines 14~36 그대로. 예: `shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}`·`scaleIn{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:scale(1)}}`·`orbA{0%,100%{transform:translate(0,0)}50%{transform:translate(60px,-40px)}}`.)

## 5. 타이포 매핑표 (§3 ★ — 단일 스케일 통일)

신규 타이포 토큰을 `tokens.css` 에 additive 로 정의하고, 전 화면이 **이 스케일만** 쓴다(화면별 제각각 폰트 제거·死메타0=grep 증명). 글자크기 슬라이더는 base 를 비례 조절(실연동).

| 역할 | size | weight | letter-spacing | 토큰 | 적용처 |
|---|---|---|---|---|---|
| title | 18~20 | 800 | -0.02em | `--type-title` | 페이지/카드 제목·KPI 제목 |
| header | 13 | 700 | — | `--type-header` | 그리드 헤더 라벨·페이지네이션 |
| cell-key | 14 | 600 | — | `--type-cell-key` | 그리드 셀 핵심값·코드 |
| cell-sub | 14 | 500 | — | `--type-cell-sub` | 그리드 셀 보조값 |
| label | 13 | 600 | — | `--type-label` | 검색바·폼 필드 라벨 |
| meta | 13 | 500 | — | `--type-meta` | 부가 텍스트·총건수·비활성 |
| mono | — | — | — | `--font-mono` | 코드/컬럼명(기존 mono) |

> 큰 표제(로그인 28/800 -0.03em·대시보드 KPI 숫자 34/800 -0.03em·워크스페이스 24/800 -0.025em)는 title 스케일의 확장 변형으로 둔다(동일 토큰 계열·letter-spacing 만 강조).

## 6. 화면별·컴포넌트별·요소별 전수 차이표 (현재 × 시안)

> 열: 요소 — [폰트/bold]·[체크]·[버튼]·[input 포커스]·[애니] 관점. 시안 출처는 `Web Redesign v2.dc.html`·`Sample Shared Grid.dc.html` 실측 인라인스타일.

### 6.1 DataGrid (§4.1)
| 요소 | 현재 | 시안 | 조치 |
|---|---|---|---|
| 헤더 높이 | h-11(44) | 50 | 50 으로 |
| 행 높이 | h-12(48) | 60 | 60 으로 |
| 세로 구분선 | `border-r` 있음 | **없음** | 제거(header/body 전부) |
| 가로 구분선 | `border-b`(border) | `#F4F5F7` | `--line-soft` |
| 행 호버 | `bg-muted/50` | `#F7FAFF` | `--row-hover` |
| 헤더 bg | `muted` | `#FAFBFC` | `--header-row` |
| 헤더 라벨 | font-medium muted | 13/700 `#4B4D55` | `--type-header`·`--ink-2` |
| 셀 텍스트 | text-sm | 14/600(키)·14/500(보조) | `--type-cell-key`/`-sub` |
| 선택 체크박스 컬럼 | selection prop(폭 미정) | 56px·체크박스 20px·radius6·미선택 1.5px `#D6D8DE`·체크 시 `#2F6BFF`+흰 체크 | 폭/체크박스 픽셀 정렬 |
| 정렬 캐럿 | Chevron(있음) | ▲▼ 12px `#C7CAD1` | 색·크기 정렬 |
| 드래그 손잡이 | GripVertical(있음) | ⠿ | 유지·픽셀 |
| 인라인 편집 input | 보더0(셀 링 위임) | 1.5px `#2F6BFF`+포커스링 `0 0 0 4px rgba(47,107,255,.12)`·radius 9~11·h40 | 파란 보더+포커스링 적용 |
| 인라인 선택 드롭다운 | Radix Select | 트리거→팝오버(top:48·radius13·`shadow 0 16px 40px rgba(20,21,26,.16)`·`scaleIn .22s`)·항목 h40·선택값 `#EAF1FF`+`#2F6BFF` 체크·호버 `#F4F5F7` scale(1.04) | 룩 교정(비파괴) |
| 불리언 | 체크박스 중앙(있음) | 중앙 체크박스 | 픽셀 정렬 |

### 6.2 SearchBar (§4.2)
| 요소 | 현재 | 시안 | 조치 |
|---|---|---|---|
| 카드 | `rounded-lg border bg-muted/30 p-4` | radius18·padding22/24·bg `#fff`·`shadow-sm` | radius18·패딩·흰 카드 |
| 라벨 | `pl-3 text-xs(12) medium` | 13/600 `#6B6E76`·좌 12 위 | `--type-label`·들여쓰기 12 |
| 텍스트 입력 | h-10 | h48·radius12·보더 `#E4E6EA`·호버 `#C7D4FF` | h48·`--field-line` |
| 라디오 그룹 | fieldType | 바깥 보더 컨테이너 h48·내부 버튼 radius9·호버 `#F4F7FF` | 컨테이너형 정렬 |
| 날짜범위 | dateRangePair 2칸 | 듀얼먼스 트리거(§4.5) | DateRangePicker 연결 |
| 값 선택 | lookup | 룩업 인풋→ValuePickerModal | 유지·픽셀 |
| 리셋/조회 | size sm(h-9) | 리셋 아웃라인·조회 solid+`sheen 3.6s`·호버 translateY+blue 그림자 | 우측·sheen·호버 |

### 6.3 Toolbar (§4.3) — h 38·radius12·아이콘17·호버 §3
| 버튼 | 시안 |
|---|---|
| 행 추가 | solid `#2F6BFF`/흰·700·호버 translateY(-2px)+blue 그림자 |
| 삭제 | soft `#FDECEA`/`#E5484D`·호버 bg `#FBDDD9`+coral 그림자 |
| 저장·적용 | soft `#DCE7FF`/`#2F6BFF`·호버 bg `#CBDCFF` |
| 동기화 | disabled `#F2F4F6`/`#A7AAB2`·**호버 없음** |

> 현재 Button variant(default/secondary/destructive/outline/ghost) 위에 시안 호버(활성만 lift+색별 그림자)를 **비파괴**로 얹는다. soft 톤 2종(저장/적용 = accent-soft·삭제 = destructive-weak)이 신규 표면이나 variant 추가로 흡수(props 형상 불변).

### 6.4 Pagination (§4.4)
| 요소 | 현재 | 시안 | 조치 |
|---|---|---|---|
| 정렬 | 우측(`justify-end`) | 우측 1클러스터 gap16 | 구조 OK |
| 총건수 | "총 N건" muted | 13 `#8B8D98` | 픽셀 |
| 페이지당 | select h-8 | pill h34·radius9·보더 `#E4E6EA`·13/600 | pill 픽셀 |
| 페이지 버튼 | primary/outline | `‹`(32 보더)·`[1]`(32 solid blue·13/700)·`›` | 32px·픽셀 |

### 6.5 DateRangePicker 듀얼먼스 (§4.5 — 신규)
시안 픽셀: 트리거 h50·1.5px `#2F6BFF`+`0 0 0 4px rgba(47,107,255,.12)`·radius13. 팝오버 컨테이너 radius18·`shadow 0 24px 60px rgba(20,21,26,.18)`·`scaleIn .35s`. 프리셋 컬럼 132px(우측 보더 `#F2F4F6`·버튼 13.5px·'사용자 지정'=`#EAF1FF`/`#2F6BFF`/700·호버 scale1.04). 년/월 드롭다운 h32·radius9·14/700. 요일 행 h30·12/600(일 `#EB6F6A`·토 `#5B8DEF`·기타 `#8B8D98`). 6×7 셀 38px·13.5px·범위 내 `#EAF1FF` 밴드(주 단위 라운드 19px)·시작/끝 34px 원 `#2F6BFF`/흰+`0 2px 6px rgba(47,107,255,.4)`·다른 달 `#CBCDD4`. 첫 클릭=시작·다음=끝. 푸터 패딩15/20·날짜 14/700·N일 칩(`#EAF1FF`/`#2F6BFF`/pill)·취소(아웃라인)/적용(solid+sheen·호버 lift).

### 6.6 ValuePickerModal (§4.6)
풀블리드 모달(밝은 backdrop)·헤더(제목+대상+X)·내부 = §4.2 미니 검색 + §4.1 그리드(정렬 캐럿·날짜 컬럼 음영) + §4.4 페이지네이션·푸터 닫기/선택(미선택 비활성). 현재 lookup-modal 룩 교정.

### 6.7 States (§4.7)
| 상태 | 현재 | 시안 |
|---|---|---|
| 로딩 | `Loader2` 오버레이·Skeleton(animate-pulse) | 헤더 스피너 + 행마다 시머 바(`linear-gradient(90deg,#EEF0F3,#F6F7F9,#EEF0F3)`·`shimmer 1.4s`·행별 지연) |
| 비어있음 | (기본 안내) | 104 원형 `#F2F4F6` + 아웃라인 아이콘 `floatY` floating + 제목 19/800 + 설명 + `필터 초기화`/`행 추가` |

### 6.8 Feedback (§4.8)
| 요소 | 시안 |
|---|---|
| 선택 바 | `#D6E4FF` 보더 + 블루 그림자·`[N]개 선택됨`+선택 해제+삭제(코랄) |
| 삭제 확인 | 코랄 아이콘 원 + 제목 + "되돌릴 수 없어요" + 취소/삭제(solid 코랄)·`scaleIn`·뒤 스크림 |
| 토스트 | 다크 pill + 그린 체크 + 메시지 + 실행취소(`#7DA2FF`)·하단 fade-up |

> 현재 sonner 토스트는 우측 상단·라이트 pill — 시안 다크 pill+하단으로 룩 교정(position·스타일·실행취소 액션). 확인 다이얼로그는 기존 `useConfirmDialog` 위 코랄 룩.

### 6.9 화면별 비주얼·모션
- **로그인**: 좌 브랜드 패널(`--brand-grad` + 오브 3개 `orbA/B/C` 13/21/17s·radial 그라데·스탯 카드 blur+`popIn` stagger) / 우 카드(input 활성 1.5px `#2F6BFF`+`glowRing 2.4s`+`pulseDot` 커서·로그인 버튼 h54·`sheen 3.4s`+호버 lift). 인증 흐름 불변.
- **대시보드**: 블러 헤더(`backdrop-filter saturate(180%) blur(20px)`)·KPI 4(숫자 34/800·`countUp`·호버 translateY(-4px)+그림자)·Traffic 영역차트(`drawLine 1.6s`)·Channels 레이더(`scaleIn`)·Visit 도넛(`ringGrow` 순차)·Category 파이(conic·`scaleIn`). 차트는 **기존 ECharts 에 시안 팔레트(`--info`/`--violet`/`--teal`/`--cyan`/`--primary`)만** 적용.
- **워크스페이스**: Welcome 카드(`fadeUp`·아이콘 `floatY`)·Projects(`fadeUp` stagger·호버 lift)·QuickNav(`popIn`·호버 translateY(-3px))·Activity 피드·To-Do(체크 `popIn`).
- **테마설정**: 모드(라이트/다크/시스템)·테마색 스와치·둥근 정도·글자 크기 슬라이더·레이아웃 모드·토글. **글자 크기 슬라이더는 §5 타이포 base 에 실연동**(死메타0). 기존 theme-drawer 위 정렬.
- **공통그리드·기간선택·상태·피드백**: §6.1~6.8 공유 컴포넌트가 그대로 렌더(화면별 추가 코드 0).

### 6.10 전 화면 공통(§3 통일 결정)
- 사이드바 메뉴: 호버 `scale(1.04)`(기존 아이콘 scale 1.2 와 별개 — 항목 자체)·활성 `--accent-weak`+좌 3px 바(현 솔리드 진파랑 교체·§7.3 정합).
- 버튼 호버: 활성만 `translateY(-2px)`+버튼색 그림자·비활성(동기화) 안 뜸.
- 필드 라벨: 컨트롤 위·좌 들여쓰기 12px.
- 이징: `--ease-ios`(`cubic-bezier(.32,.72,0,1)`) 표준.

## 7. 메타/계약 (공개 API §8.3)

`@metaframe/web` 토큰·공개 컴포넌트 표면에 닿는다. **호환 불가 변경 0.**
- 신규 토큰(타이포·신규 색·호버 그림자·brand-grad·keyframe) = **additive**.
- 공통 컴포넌트(DataGrid·SearchBar·Toolbar·Pagination·ValuePickerModal·States·Feedback·AppShell·로그인·대시보드) 시각 변화 = **비파괴**(룩만 시안 정렬·props/형상/동작 불변).
- **DateRangePicker(듀얼먼스)** = **신규 공개 컴포넌트**(additive). 검색바 날짜범위·필드타입(date range 선택)에서 소비. 기존 `dateRangePair` 2칸 텍스트 입력은 보존(계약 불변)·이 피커는 추가 선택 경로.
- 색·radius·폰트 토큰 **값** = 불변(테마 엔진 소유).
- **L2 통보**: 룩 갱신(소비 화면 코드 변경 0·DateRangePicker·신규 토큰만 신규 표면)·미발송 묶음(0111/0115)에 합류(사용자 지시 후).

## 8. 데이터
신규 DB/스키마/HTTP 형상 **없음**. 순수 프론트 비주얼/토큰/컴포넌트.

## 9. 성공 기준
- **타이포**: 전 화면 메뉴명·제목·라벨·셀 font-size/weight 가 §5 토큰만 참조(grep 으로 화면별 하드코딩 0 증명).
- **그리드**: 세로선 0·헤더50/행60·헤더 `--header-row`·행 호버 `--row-hover`·인라인 편집 파란 보더+포커스링·인라인 select 팝오버 룩.
- **DateRangePicker**: 두 달 나란히·프리셋·년월·범위 밴드·첫클릭 시작/다음 끝·푸터 N일 칩이 검색바/필드에서 실동작(死메타0).
- **States/Feedback**: 시머 1.4s·104 빈상태·선택 바·삭제 확인 코랄·토스트 다크 pill+실행취소 실동작.
- **호버 모션**: 버튼 활성만 색별 lift·사이드바 항목 scale·로그인 sheen/glowRing·대시보드 차트 드로잉·`prefers-reduced-motion` 존중.
- **계약**: 공개 컴포넌트 props 불변·DateRangePicker/토큰 additive. 게이트 green(build·test·test:it·depcruise·dist·demo:check).
- **시각**: demo-web(:4001) preview 로 화면별·요소별 1:1 시안 대조(사용자·§5.2).

## 10. 리스크
- **시안 픽셀 ↔ 테마 엔진 충돌**: 시안 hex 를 그대로 박으면 테마/다크가 깨진다 → 전부 `var(--token)` 매핑·데모 기본 프리셋만 시안 정렬·`.dark` 양쪽 정의로 흡수.
- **타이포 토큰이 죽은 설정 위험**: 토큰만 만들고 화면이 안 쓰면 死메타 → grep 증명 + 글자크기 슬라이더 실연동을 슬라이스 게이트로.
- **DateRangePicker 신규 복잡도**: `react-day-picker`(기존) `mode="range" numberOfMonths={2}` 위 프리셋/년월/푸터 래퍼 — 새 의존성 0. 키보드·접근성·범위 엣지(역순·동일일)는 it/preview 로 고정.
- **차트 팔레트 토큰화**: ECharts 옵션은 CSS 변수 직접 불가 → 런타임에 computed style 로 토큰값 읽어 주입(기존 다크 MutationObserver 경로 재사용).
- **화면 검증 한계(§5.2)**: 픽셀 충실도는 preview 수동 대조에만 의존(자동 0).

## 11. 슬라이스 (README §7)
- **s1 — 공유 그리드 + 검색바 + 툴바 + 페이지네이션 + 타이포 통일**: 타이포 토큰 신설·세로선 제거·헤더50/행60·헤더bg·행호버·체크박스 컬럼·인라인 편집/선택 룩·검색바 카드/라벨/컨트롤·툴바 4종·페이지네이션 픽셀. (1순위 — 모든 목록 화면 기반)
- **s2 — DateRangePicker(듀얼먼스) + ValuePickerModal**: 신규 피커·검색바/필드 연결·값선택 모달 룩.
- **s3 — States + Feedback**: 시머 로딩·104 빈상태·선택 바·삭제 확인·토스트.
- **s4 — 셸 비주얼 + 호버 모션**: 사이드바(활성 틴트+좌바·호버 scale)·헤더(블러)·탭·버튼 색별 lift·이징 통일.
- **s5 — 대시보드 차트 팔레트 + 로그인 + 워크스페이스**: 차트 팔레트 토큰·로그인 브랜드/오브/glowRing/sheen·워크스페이스 카드/모션.

각 슬라이스마다 死메타0·게이트 통과·preview 시각 대조 확인. 구현은 `/next` s1 부터.

### 구현 상태 (2026-06-25 · 코드 게이트 green · 데모 시각 픽셀 대조=사용자 §5.2)
- **s1 ✅ 구현 완료** — 타이포 토큰6+`.type-*` 유틸·시안 색/호버 그림자 토큰·keyframe16 전역·그리드 세로선0/헤더50/행60/헤더bg/행호버/체크박스56·20·인라인편집 링·툴바4종·페이지네이션32px·검색바 radius18+sheen·Select 선택 accent-weak. 死메타0=프로덕션 CSS 컴파일 grep.
- **s2 ✅ 구현 완료** — DateRangePicker 듀얼먼스 신규 공개 컴포넌트(프리셋·년월·범위밴드·첫클릭/다음끝·N일칩·새 의존성0)·검색 dateRange 연결(_gte/lte 보존)·데모 period 검색 실렌더·ValuePickerModal=GridChrome 상속.
- **s3 ✅ 구현 완료** — 토스트 하단중앙 다크 pill·Skeleton 시머 sweep·빈상태 104원형+floatY+type-title·삭제확인 코랄(기존 부합). **보류**: 선택 바(별도 UI 부재·새 UX 배선 필요).
- **s4 ✅ 구현 완료** — 사이드바 활성 accent-weak+좌3px바·항목 hover scale1.04+ease-ios·헤더 backdrop-blur·버튼 색별 lift(s1)·셸 내비 타이포 토큰. **부분**: 2차 패널 타이포 스윕은 후속.
- **s5 ✅ 구현 완료** — ECharts 토큰 팔레트 런타임 주입·로그인 brand-grad+오브 orbA/B/C+버튼 sheen·KPI fadeUp+type-title34·차트 drawLine/ringGrow=ECharts 자체 애니.
- **남은 것**: 사용자 preview 픽셀 1:1 대조(:4001)·2차 패널 타이포 스윕·선택 바·L2 통보(룩 갱신 묶음·사용자 지시 후).
