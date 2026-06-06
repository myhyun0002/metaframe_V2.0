import * as React from 'react';

/**
 * 빌더 폼 공용 조각 — 메뉴·컬럼·버튼 폼이 함께 쓰는 입력 컨트롤 스타일과 한 칸(Field) 레이아웃.
 *
 * 역할: /settings/menus 의 여러 rhf+zod 폼(메뉴/컬럼/버튼)이 같은 모양의 select·입력칸과 라벨+힌트+에러
 *  레이아웃을 쓰도록 한 곳에서 정의·공유한다(§7.1 공통 컴포넌트 단일 출처). 화면마다 새로 만들지 않는다.
 * 운영: 순수 표현 컴포넌트라 동작·상태가 없다. 검증 실패 시 힌트 대신 에러를 빨강으로 보인다(§7.6).
 */

/** select·일반 입력칸 공통 클래스 — 높이·테두리·포커스 링·비활성 처리를 토큰으로 통일한다. */
export const controlClass =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

/**
 * 폼 한 칸 — 라벨 + 컨트롤 + 힌트/에러(에러가 있으면 힌트 대신 에러를 빨강으로 보인다).
 * htmlFor 가 주어지면 라벨을 <label> 로 그려 같은 id 의 입력에 묶는다(라벨 클릭 포커스·스크린리더
 * 연결, §7.5). 단일 컨트롤이 없는 칸(라디오 그룹·체크박스 묶음)은 htmlFor 없이 쓰면 <span> 으로 남는다.
 */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  const labelClass = 'block text-sm font-medium';
  return (
    <div className="space-y-1.5">
      {htmlFor ? (
        <label htmlFor={htmlFor} className={labelClass}>
          {label}
        </label>
      ) : (
        <span className={labelClass}>{label}</span>
      )}
      {children}
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
