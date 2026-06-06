'use client';

import * as React from 'react';
import { ConfirmDialogView } from '@metaframe/web/components/data-grid/confirm-dialog';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 미저장 이탈 가드 — 드래프트(미저장 편집)가 있을 때 떠나는 동작·페이지 이탈을 확인받는 공용 훅.
 * 빌더(탭/메뉴 이동)와 서버 소스 그리드(검색·정렬·페이지 변경=RSC 재조회로 드래프트 폐기)가 함께 쓴다.
 *
 * 역할: 네이티브 window.confirm 대신 앱 토큰의 커스텀 다이얼로그(§7.1)로 이탈을 확인한다. 호출측은
 *  requestLeave(action) 로 "떠나려는 동작"을 넘긴다 — 드래프트가 없으면 즉시 실행, 있으면 다이얼로그를
 *  띄우고 사용자가 '이동'을 누를 때 그 동작을 실행한다(취소면 버린다). 동시에 드래프트가 있는 동안
 *  beforeunload 를 걸어 새로고침·탭닫기·외부이동 같은 페이지 이탈에도 브라우저 경고를 띄운다.
 * 운영: confirm 이 동기였던 자리를 비동기(다이얼로그) 흐름으로 바꾸므로, 호출측은 "검사 후 곧장 진행"
 *  대신 진행 코드를 requestLeave 콜백으로 감싼다.
 *
 * isDirty: 현재 미저장 드래프트가 있는지 알려주는 게터(렌더와 무관한 ref 값을 읽어도 됨).
 * 반환 dialog: 화면 어딘가에 한 번 렌더하면 되는 다이얼로그 엘리먼트.
 */
export function useUnsavedGuard(isDirty: () => boolean): {
  requestLeave: (action: () => void) => void;
  dialog: React.ReactNode;
} {
  // 다이얼로그에서 '이동'을 눌렀을 때 실행할 동작(대기 중인 이탈) — 없으면 다이얼로그가 닫힌 상태.
  const [pending, setPending] = React.useState<(() => void) | null>(null);

  const requestLeave = React.useCallback(
    (action: () => void) => {
      // 드래프트가 없으면 막을 이유가 없으니 즉시 실행한다.
      if (!isDirty()) {
        action();
        return;
      }
      // 동작을 그대로 상태에 담는다(함수형 setState 가 호출되지 않도록 래핑).
      setPending(() => action);
    },
    [isDirty],
  );

  // 드래프트가 있는 동안만 beforeunload 를 걸어 새로고침·탭닫기·외부 링크 이동에도 경고가 뜨게 한다.
  React.useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isDirty()) return;
      event.preventDefault();
      event.returnValue = ''; // 일부 브라우저가 경고를 띄우려면 returnValue 설정이 필요하다.
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  // 공용 확인 뷰 재사용(톤 통일) — '이동'=확인(드래프트 폐기), '머무르기'=취소.
  const u = messages.builder.grid.unsavedDialog;
  const dialog = (
    <ConfirmDialogView
      open={pending !== null}
      req={{ title: u.title, body: u.body, confirmText: u.leave, cancelText: u.stay }}
      onSettle={(ok) => {
        const action = pending;
        setPending(null);
        if (ok) action?.();
      }}
    />
  );

  return { requestLeave, dialog };
}
