import { AppIcon } from './AppIcon';

/**
 * 빈 상태(시안 §4-06) — 원형 아이콘 + 제목 + 설명 + 선택적 CTA. 3상태의 "비어있음"(§7.5·빈 화면 금지).
 *
 * 무엇: 데이터가 없을 때 무엇이 비었고 어떻게 채우는지 안내한다(에러 아님 — 중립 톤). 선택적 행동 버튼으로
 *       채우기 경로를 준다.
 * 운영: 데모/L2 가 화면별 문구·아이콘·행동을 넘긴다(문구는 소비측 messages 단일 출처). 빈 결과를 빨간
 *       에러로 띄우지 않는다(§7.6).
 */
export interface EmptyStateProps {
  icon?: string;
  title: string;
  body?: string;
  action?: { label: string; icon?: string; onClick(): void };
}

export function EmptyState(props: EmptyStateProps) {
  return (
    <div className="mf-empty">
      <span className="mf-empty__icon">
        <AppIcon name={props.icon ?? 'star'} size={48} strokeWidth={1.8} />
      </span>
      <div className="mf-empty__title">{props.title}</div>
      {props.body && <div className="mf-empty__body">{props.body}</div>}
      {props.action && (
        <button type="button" className="mf-empty__cta" onClick={props.action.onClick}>
          {props.action.icon && <AppIcon name={props.action.icon} size={19} strokeWidth={2.4} />}
          {props.action.label}
        </button>
      )}
    </div>
  );
}
