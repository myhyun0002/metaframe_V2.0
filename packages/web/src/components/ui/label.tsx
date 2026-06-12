import * as React from 'react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Label 프리미티브 — 디자인 토큰 기반의 공용 폼 라벨.
 *
 * 역할: 입력(Input·Select 등)의 이름표다. htmlFor 로 입력과 연결해 라벨 클릭이 그 입력에 포커스를 주고
 *  스크린리더가 입력의 접근명을 읽게 한다(접근성). placeholder 만으로 칸의 의미를 떠넘기지 않고 라벨을
 *  항상 보이게 두는 게 목적 — 모든 폼 입력은 Label+Input 쌍으로 짠다. 크기·색은 토큰에서 온다.
 * 운영: 상태 없는 표현 컴포넌트. 비활성 입력 옆 라벨은 peer-disabled 로 같이 흐려진다.
 */
function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return (
    <label
      className={cn(
        'text-xs font-medium text-muted-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
        className,
      )}
      {...props}
    />
  );
}

export { Label };
