# 0071 — 공용 Card·Label 프리미티브 신설

> 상태: 채택·구현 완료(2026-06-12) · 공개 표면 추가(비파괴 additive)

## 배경

`@metaframe/web/components/ui/` 의 shadcn 프리미티브 묶음에 **Card·Label 이 없었다.** 그래서 운영
화면(통합 계정 관리 등)이 영역을 카드로 묶지 못하고 섹션을 맨 나열했고, 폼 입력이 라벨 없이
placeholder 에만 의존했다(라벨이 공중에 뜸·§7.5 위배). 근본 원인은 컴포넌트 부재였다 — 화면마다
임시 `<div className="rounded border …">` 를 흩뿌리면 §7.1 단일 출처가 깨진다.

## 결정

shadcn/ui 표준 형태의 **Card·Label 을 공용 프리미티브로 신설**한다(`ui/card.tsx`·`ui/label.tsx`).

- **Card** = `Card`·`CardHeader`·`CardTitle`·`CardDescription`·`CardContent`·`CardFooter` 조각.
  표면은 `bg-card`·`border-border`·`shadow-sm`·radius 토큰만 참조(임의 hex·px 0).
- **Label** = `htmlFor` 로 입력과 연결되는 폼 라벨. 크기·색은 토큰(`text-muted-foreground`).

### radix-label 미도입(native `<label>`)

shadcn Label 표준은 `@radix-ui/react-label` 위에 얹지만, 이 패키지는 미설치다. 라벨의 핵심 가치인
입력 연결은 native `<label htmlFor>` 로 충분하고, **이 repo 의 의존성은 모든 소비 서비스(L2)에 그대로
퍼지므로 가장 보수적으로 판단한다**(§3.20). 한 줄짜리 컴포넌트를 위해 런타임 의존을 늘리지 않는다 —
native `<label>` + 토큰 클래스로 둔다.

## 계약 영향

- `@metaframe/web` 공개 컴포넌트 표면에 Card·Label **추가**(§8.3 ③). 기존 표면 변경 0·소비측 코드 0.
  순수 additive 라 L2 는 당길 때 새 컴포넌트를 선택적으로 쓰면 된다(통보는 묶음에 합류).
- 의존성 추가 0(native label).

## 기각안

- **radix-label 도입**: 의존성 전파 비용 > native label 로 못 얻는 이득(§3.20).
- **화면마다 임시 div**: §7.1 단일 출처 위배(drift 원천) — 부재가 바로 이 문제를 낳았다.
