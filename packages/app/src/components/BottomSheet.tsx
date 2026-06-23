import { IonContent, IonModal } from '@ionic/react';
import { AppIcon } from './AppIcon';

/**
 * 바텀시트(시안 §4-07) — 아래에서 올라오는 옵션 시트(핸들 + 제목 + 옵션 행). IonModal breakpoints 로 구현.
 *
 * 무엇: 핸들 바 + 제목/서브 + 옵션 행 리스트(아이콘 + 라벨). 파괴 액션(destructive)은 위험색으로 가른다.
 *       옵션을 고르면 onSelect 후 시트를 닫는다.
 * 운영: 데모/L2 가 isOpen/onClose 상태와 옵션을 넘긴다(도메인 중립). 길게누름·⋯ 등에서 연다(시안 §5).
 *       initialBreakpoint 만큼 올라오고 아래로 내리거나 스크림을 탭하면 닫힌다.
 */
export interface BottomSheetOption {
  icon: string;
  label: string;
  // 파괴 액션(삭제 등) — 위험색으로 표시.
  destructive?: boolean;
  onSelect(): void;
}

export interface BottomSheetProps {
  isOpen: boolean;
  onClose(): void;
  title?: string;
  subtitle?: string;
  options: BottomSheetOption[];
  // 시트 높이 비율(0~1). 기본 0.5.
  height?: number;
}

export function BottomSheet(props: BottomSheetProps) {
  const h = props.height ?? 0.5;
  return (
    <IonModal
      isOpen={props.isOpen}
      onDidDismiss={props.onClose}
      breakpoints={[0, h]}
      initialBreakpoint={h}
      handle={false}
      className="mf-sheet"
    >
      <IonContent className="mf-sheet__content">
        <span className="mf-sheet__handle" />
        {props.title && <div className="mf-sheet__title">{props.title}</div>}
        {props.subtitle && <div className="mf-sheet__sub">{props.subtitle}</div>}
        <div className="mf-sheet__options">
          {props.options.map((opt, i) => (
            <button
              key={i}
              type="button"
              className={`mf-sheet__opt${opt.destructive ? ' mf-sheet__opt--danger' : ''}`}
              onClick={() => {
                opt.onSelect();
                props.onClose();
              }}
            >
              <AppIcon name={opt.icon} size={22} />
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </IonContent>
    </IonModal>
  );
}
