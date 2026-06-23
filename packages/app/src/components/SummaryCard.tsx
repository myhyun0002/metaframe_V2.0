/**
 * 요약 카드(시안 §4-02) — 큰 숫자 한 개 + 증감 배지 + 미니 바차트(스파클라인). 토스식 대시보드 카드.
 *
 * 무엇: 라벨·큰 값·단위·증감 배지와, 0~100 높이 비율 배열(bars)을 막대로 그리는 요약 카드. 가장 큰 막대를
 *       포인트색으로 강조한다(나머지는 옅은 포인트 채움).
 * 운영: 데모/L2 가 자기 지표를 props 로 넘긴다(도메인 중립). 값·문구는 호출측이 만든 문자열(messages 단일
 *       출처는 소비측 책임) — 이 컴포넌트는 표시만 한다.
 */
export interface SummaryCardProps {
  label: string;
  // 큰 숫자(이미 포맷된 문자열 — 천단위 등은 호출측이 만든다).
  value: string;
  unit?: string;
  // 증감 배지(예: "▲ 12.4%") — positive 면 success, 아니면 alert 톤.
  delta?: { text: string; positive?: boolean };
  // 스파클라인 막대 높이 비율(0~100). 최댓값 막대를 포인트색으로 강조.
  bars?: number[];
}

export function SummaryCard(props: SummaryCardProps) {
  const bars = props.bars ?? [];
  const max = bars.length > 0 ? Math.max(...bars) : 0;
  return (
    <div className="mf-summary">
      <div className="mf-summary__top">
        <span className="mf-summary__label">{props.label}</span>
        {props.delta && (
          <span className={`mf-summary__delta${props.delta.positive === false ? ' mf-summary__delta--down' : ''}`}>
            {props.delta.text}
          </span>
        )}
      </div>
      <div className="mf-summary__value">
        <strong>{props.value}</strong>
        {props.unit && <span>{props.unit}</span>}
      </div>
      {bars.length > 0 && (
        <div className="mf-summary__bars">
          {bars.map((h, i) => (
            <span
              key={i}
              className={`mf-summary__bar${h === max ? ' mf-summary__bar--peak' : ''}`}
              style={{ height: `${Math.max(4, Math.min(100, h))}%` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
