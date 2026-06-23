import { useEffect } from 'react';
import { AppIcon } from './AppIcon';

/**
 * 토스트(시안 §4-07) — 상단에서 내려오는 알림(체크 + 메시지 + 선택적 실행취소). 액션 성공 피드백(§7.5).
 *
 * 무엇: 어두운 pill 배경에 success 체크 + 메시지 + 선택적 "실행취소" 링크. isOpen 이 true 면 잠깐 떠 있다가
 *       duration 후 자동으로 닫힌다(onClose). 실행취소를 누르면 onAction 후 닫힌다.
 * 운영: 데모/L2 가 isOpen/message/onClose 를 제어한다(문구는 소비측 messages 단일 출처). 시안 결의 커스텀
 *       div(IonToast 대신) — 상단 고정·체크·실행취소 레이아웃을 픽셀로 맞춘다.
 */
export interface ToastProps {
  isOpen: boolean;
  message: string;
  // 실행취소 등 액션 — 라벨/핸들러가 있으면 우측에 링크로 보인다.
  actionLabel?: string;
  onAction?(): void;
  onClose(): void;
  // 자동 닫힘(ms). 기본 2600. 0 이면 자동 닫힘 없음.
  duration?: number;
}

export function Toast(props: ToastProps) {
  const { isOpen, onClose, duration = 2600 } = props;
  useEffect(() => {
    if (!isOpen || duration <= 0) return;
    const id = setTimeout(onClose, duration);
    return () => clearTimeout(id);
  }, [isOpen, duration, onClose]);

  if (!isOpen) return null;
  return (
    <div className="mf-toast" role="status">
      <span className="mf-toast__check">
        <AppIcon name="check" size={13} strokeWidth={3} />
      </span>
      <span className="mf-toast__msg">{props.message}</span>
      {props.actionLabel && (
        <button
          type="button"
          className="mf-toast__action"
          onClick={() => {
            props.onAction?.();
            onClose();
          }}
        >
          {props.actionLabel}
        </button>
      )}
    </div>
  );
}
