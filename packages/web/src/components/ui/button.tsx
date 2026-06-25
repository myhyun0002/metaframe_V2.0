'use client';

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { Loader2 } from 'lucide-react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Button 프리미티브 — 디자인 토큰 기반의 공용 버튼.
 * 모든 화면이 같은 버튼을 쓰도록 변형(variant)·크기(size)를 한 곳에 정의한다. hover·focus·active(눌린 티)·
 * disabled·로딩 상태를 전부 갖춰(§7.5) 클릭·로딩이 화면에 드러나게 한다.
 *
 * 공통 동작(모든 버튼 자동): onClick 이 Promise 를 반환하면 그 사이 스피너+비활성으로 두어 연타해도 한 번만
 * 실행한다(중복 클릭 방지·로딩 표시를 화면마다 수동 배선할 필요 없음). 동기 onClick 은 기존대로 즉시 실행한다.
 */
const buttonVariants = cva(
  // 전환 타이밍은 토큰(fast·표준 가속)으로 — hover 색·active 눌린 티가 부드럽게 든다.
  // active: 눌린 티(살짝 축소+어둡게) — 모든 variant 공통 즉각 피드백
  // 전환에 box-shadow·transform 포함 — 호버 lift(살짝 떠오름)+버튼색 그림자가 부드럽게 든다(활성만·시안 §3).
  // 기본 굵기는 600(보조·취소). 채워진 1차 액션(default·destructive·soft-*)은 variant 에서 700 으로 올린다(시안).
  'relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-[color,background-color,transform,box-shadow,filter] duration-(--duration-fast) ease-ios active:scale-[0.98] active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        // 포인트 컬러(blue-600) → hover 시 blue-700 + 살짝 떠오름 + 파란 그림자(시안 1차 버튼·weight 700)
        default:
          'font-bold bg-primary text-primary-foreground hover:bg-primary-hover hover:-translate-y-0.5 hover:shadow-hover-blue',
        // 채워진 중립 버튼(흰 outline 아님) — 보조 액션용
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        // 위험 의미색(빨강) — 삭제 확인 등 되돌리기 어려운 1차 액션용(weight 700)
        destructive: 'font-bold bg-destructive text-destructive-foreground hover:bg-destructive/90',
        // soft accent(연한 파랑 채움 + 파란 글자) — 저장/적용 같은 보조 1차 액션. 호버 시 떠오름+soft 그림자.
        'soft-accent':
          'font-bold bg-accent-soft text-primary hover:bg-accent-line hover:-translate-y-0.5 hover:shadow-hover-soft',
        // soft coral(연한 코랄 채움 + 코랄 글자) — 삭제 보조 액션. 큰 솔리드 빨강 금지(§7.3) 톤.
        'soft-destructive':
          'font-bold bg-destructive-weak text-destructive hover:bg-[hsl(var(--destructive)/0.16)] hover:-translate-y-0.5 hover:shadow-hover-coral',
        outline: 'border border-border bg-background hover:bg-muted',
        // 위험 의미를 테두리·글자로만 — 닫기/취소처럼 "되돌아간다"는 신호용(큰 솔리드 빨강 채움 금지·§7.3)
        'destructive-outline':
          'border border-destructive bg-background text-destructive hover:bg-destructive/10',
        // 테두리·배경 없는 버튼 — 행 안 아이콘 액션(편집·삭제·순서) 등 밀집한 곳용
        ghost: 'hover:bg-muted',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 px-3',
        // 정사각형 아이콘 전용(글자 없는 버튼)
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  // 자식 요소를 버튼으로 위임할 때(<Link> 등) true — 기본은 <button> 렌더
  asChild?: boolean;
  // 외부에서 로딩을 강제할 때 true(스피너+비활성). 비동기 onClick 은 자동 pending 이라 보통 생략.
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading, onClick, disabled, children, ...props }, ref) => {
    // onClick 이 Promise 면 그 사이 자동 pending — 연타해도 settle 전까진 다시 실행되지 않는다.
    const [pending, setPending] = React.useState(false);
    const busy = loading || pending;

    // asChild(Slot)는 자식 1개만 받으므로 스피너·자동 pending 을 끼우지 않고 그대로 위임한다(보통 네비 링크).
    if (asChild) {
      return (
        <Slot className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props}>
          {children}
        </Slot>
      );
    }

    function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
      if (!onClick) return;
      const result = onClick(event) as unknown;
      // 반환값이 thenable 이면 끝날 때까지 pending — 동기 핸들러는 그대로 즉시 끝난다.
      if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
        setPending(true);
        Promise.resolve(result).finally(() => setPending(false));
      }
    }

    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || busy}
        // pending 중엔 onClick 을 떼어 연타를 무시한다(중복 실행 방지)
        onClick={busy ? undefined : handleClick}
        aria-busy={busy || undefined}
        {...props}
      >
        {/* 스피너는 절대 위치로 겹쳐 보여(자식은 invisible) 버튼 폭이 튀지 않게 한다 */}
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="h-4 w-4 animate-spin" />
          </span>
        )}
        <span className={cn('inline-flex items-center gap-2', busy && 'invisible')}>{children}</span>
      </button>
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
