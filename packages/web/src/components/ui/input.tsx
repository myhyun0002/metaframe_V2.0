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
        // 쓴다(flex + line-height 조합이 한글 같은 키 큰 글자의 아래를 clip 하던 문제 회피). 높이·폭·여백은 그대로.
        'h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm leading-normal',
        'placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
