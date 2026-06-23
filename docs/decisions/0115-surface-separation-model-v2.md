# 0115 — 표면 분리 모델 v2: null=기본 표면(웹) · 예약 토큰 `*`=전 표면 · 코드=전용

상태: **구현 완료(2026-06-24·스펙 s2)** · ADR 0114 의 device 필터 의미를 **supersede(개정)** · device 의미 재정의 1건 = L2 통보 대상(사용자 지시 후)
관련: 스펙 [2026-06-24-mobile-app-redesign](../specs/2026-06-24-mobile-app-redesign.md) · [ADR 0114](0114-menu-meta-surface-dimension-via-category.md) · [ADR 0116](0116-mobile-app-visual-redesign-and-tab-nav.md)(탭바·MoreScreen)
시각 SSOT: `design_handoff_mobile_shell/` 시안 §4-05 의 **"표면 배지"**("모바일 전용 메뉴만 표시 · 웹 어드민은 숨김")가 이 계약의 시각 확인이다 — 이 ADR 의 필터가 실제로 모바일 표면 메뉴만 반환해야 그 배지가 참이 된다(死메타0).
공개 계약(§8.3): 메타 의미(`menus.category`) · `buildMenuTree` 표면 필터 · `GET /menus?device=` HTTP 형상 · `seedScreen`
— **device 필터 의미 재정의(L2 통보 대상)** + 나머지 additive

## 맥락 (왜 0114 로 부족한가)

ADR 0114 는 표면 차원을 `menus.category` 에 부여했다: `null`=전 표면(웹 포함)·값=해당 표면 전용. 모바일 필터는
`category IS NULL OR category = surface` 였다(menu-tree.ts:27 `menu.category !== null` 통과).

**실측된 결함**: 웹 어드민 메뉴(대시보드·계정/역할/메뉴/공통코드/엔티티/잡 관리 등)는 표면이 안 지정돼
`category=null` 이다. 0114 필터에서 `null` 은 "전 표면"이므로 이 웹 메뉴들이 **모든 모바일 표면 드로어에 새어든다**.
모바일 앱이 웹 어드민 메뉴로 가득 차 "모바일 앱이 아니게" 된다.

근본 원인: `null` 이 **두 가지**를 뭉뚱그렸다 — ① "표면 미지정(웹의 자연스러운 집)" 과 ② "전 표면 공용". 모바일은
①을 제외하고 싶지만 ②(예: 홈)는 보여야 하는데, 둘 다 null 이라 가를 수 없다.

## 결정 — 3-버킷 (한 컬럼·스키마 변경 0)

`menus.category` 에 세 버킷 의미 부여:

| category 값 | 의미 | no-device 쿼리(웹) | device=X 쿼리(모바일) |
|------------|------|-------------------|----------------------|
| `null` | **기본 표면(웹/데스크톱)**. 표면 미지정 메뉴의 자연스러운 집 | 포함(현행·불변) | **제외** |
| `*` (예약 토큰 `ALL_SURFACES`) | **전 표면 공용**(홈·프로필·설정 등) | 포함 | 포함 |
| `<surface-code>` | 그 표면 **전용** | 포함 | category=X 일 때만 |

### 필터 로직 (menu-tree.ts — 한 줄 교체)

- `surface === undefined`(웹·빌더): 표면 필터 없음 → 전체. **웹 경로 완전 불변**.
- `surface = X`(모바일): `category === ALL_SURFACES || category === X` 만 통과. `null`·타 표면 제외 → **웹 메뉴 누수 0**.

현행:
```
if (surface !== undefined && menu.category !== null && menu.category !== surface) continue;
```
v2:
```
if (surface !== undefined && menu.category !== ALL_SURFACES && menu.category !== surface) continue;
```
(`null !== '*'` 이고 `null !== X` 이므로 null 메뉴가 device 쿼리에서 자연히 제외된다.)

### 예약 토큰 `ALL_SURFACES = '*'`

- L1 상수(도메인색 0·중립 와일드카드). `@metaframe/app`·백엔드 공유 위치 한 곳에 정의(§3.5·§3.6).
- 공통코드 표면 그룹의 코드값과 **별개**(예약). 실제 표면 코드는 절대 `*` 일 수 없다(규약·문서화).
- `seedScreen` MenuSpec `category: '*'` 로 전 표면 공용 메뉴 지정(이미 string 필드·스키마 변경 0).

## 왜 이 방식인가 (대안 비교)

- **`null` 의미 보존 + 신규 "web" 토큰**(웹 메뉴 전부 `category='web'` 재태깅): 기존 웹 어드민 메뉴 전부 시드 수정
  필요 → 웹 비파괴 위반·L2 대규모 이전. **기각**. v2 는 웹 경로(no device)를 불변으로 두고 모바일 필터만 좁힌다.
- **M:N `menu_surfaces` 매핑 테이블**: 한 메뉴를 복수 표면에 깔끔히. 그러나 새 메타 테이블·시드 헬퍼·join — 0114
  에서 이미 over-engineering 으로 기각. `*`(전 표면) + 표면별 행으로 충분. 실수요(특정 복수 표면 한정)가 모이면 재검토.
- **device 쿼리에서 null 포함 유지 + 클라 필터**: 누수를 프론트에서 거름 → 데이터 주도 위반·중복 로직. 기각.

## 호환 불가 변경 절차 (§8.3) — device 필터 의미 재정의 1건

전체로는 웹 경로 불변이라 additive·비파괴지만, `device=` 필터의 의미가 바뀐다(`null`=전 표면 → 기본 표면[웹]·
`*`=전 표면). 이는 0114 가 막 도입한 신규 표면이라 영향이 작지만 계약이므로 절차를 따른다:

1. **왜 바꾸나**: 웹 어드민 메뉴(null)가 모든 모바일 표면에 새어들어 표면 분리가 실패한다. 3-버킷으로 분리해야
   모바일 앱이 자기 메뉴만 받는다.
2. **영향 범위**: `GET /menus?device=X` 응답에서 `null` 메뉴 제외·`*` 메뉴 포함. 웹(no device 파라미터)은 완전 불변.
   `seedScreen` 에 `category:'*'` 사용 가능(additive). device= 는 0114 에서 막 추가됐고 L2 미소비.
3. **소비측(L2) 이전 방법**: 웹 전용 메뉴(현행 null)는 **조치 불요** — 모바일에서 자동 미노출(원하던 동작). 모바일에
   띄울 공용 메뉴만 `category='*'`, 표면 전용은 표면 코드로 시드. 즉 "모바일에 보일 것만 명시 태깅".
4. **통보 계획**: L2 작업 채널 1회 통보(인증·디자인·모바일 묶음과 합류 가능) — 발송은 사용자 지시 후.

가능하면 깨지 않는 길을 먼저 택했다: 웹 경로를 그대로 두고(기본값 유지) 모바일 필터만 좁혔다(§8.4).

## 결과

스키마 변경 0(컬럼·테이블 0·§3.19). 死메타 유지(category 가 3-버킷 실기능). 웹 비파괴. 모바일 표면 누수 0.
ADR 0114 의 device 필터 의미 1줄을 supersede(이 ADR 이 단일 출처). 구현 = 스펙 s1(+백엔드 `it` 스파이크).
