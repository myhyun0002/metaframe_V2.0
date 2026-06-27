import * as React from 'react';
import { cn } from '@metaframe/web/lib/utils';

/**
 * shadcn/ui Input 프리미티브 — 디자인 토큰 기반의 공용 텍스트 입력.
 * 검색창·폼 입력을 화면마다 새로 만들지 않고 이걸 재사용한다. 포커스 링·placeholder·disabled
 * 상태를 토큰으로 갖춰(§7.5) 입력 중임이 화면에 드러나게 한다.
 */
function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      // 기본은 브라우저 자동완성을 끈다 — 어드민 검색·데이터 입력칸에 브라우저가 저장한 이름·주소가
      // 드롭다운으로 뜨는 것을 막는다. 자동완성이 필요한 입력(로그인 아이디·비밀번호)은 호출처가
      // autoComplete 를 명시해 이 기본값을 덮는다(아래 props 스프레드가 뒤에 와서 우선한다).
      autoComplete="off"
      className={cn(
        // input 은 단일행 텍스트라 flex 컨테이너가 아니다 — display:flex 를 빼 브라우저 네이티브 세로 중앙정렬을
        // 쓴다(flex + line-height 조합이 한글 같은 키 큰 글자의 아래를 clip 하던 문제 회피). 상하 패딩(py)은 두지
        // 않는다 — 고정 높이(h-10) 안에서 글자가 차지할 세로 공간을 넉넉히 비워 한글 받침이 잘리지 않게 한다.
        'h-10 w-full rounded-md border border-input bg-background px-3 text-sm leading-normal',
        // focus 링·테두리가 부드럽게 들어오게 토큰 타이밍으로 전환한다(딱 켜지지 않고 스며든다).
        'transition-[color,box-shadow,border-color] duration-(--duration-fast) ease-standard',
        // 포커스 표현은 .focus-ring SSOT(tokens.css)가 정의한다 — 가는 보더 + 바깥 옅은 헤일로(전 컨트롤 공통).
        'focus-ring',
        'placeholder:text-muted-foreground',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
