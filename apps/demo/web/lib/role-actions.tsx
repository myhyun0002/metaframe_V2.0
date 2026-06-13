'use client';

import { toast } from 'sonner';
import { registerButtonHandler } from '@metaframe/web/lib/grid/buttons';
import { registerCellAction } from '@metaframe/web/lib/grid/cell-actions';
import { RoleView } from '@metaframe/web/lib/tenant-admin-client';
import { messages } from '@/lib/messages';

/**
 * 역할 관리 화면(메타 grid)의 버튼·셀 동작 등록 — 부팅(클라 모듈 로드) 시 한 번.
 *
 * 역할: 역할 생성(그리드 버튼)·권한 설정(그리드 버튼·선택 역할 대상)·담당 계정(버튼 컬럼 셀 액션)을
 *       L1 확장점(registerButtonHandler·registerCellAction)으로 붙인다(프레임워크 수정 0). 모달이 필요하므로
 *       모듈 이벤트 버스로 모달 호스트(RoleActionModals)에 열기 신호를 보낸다.
 * 운영: layout 이 RoleActionModals 를 마운트하며 이 모듈을 import 해 등록된다.
 */

/** 역할 모달 열기 요청 — 생성·권한 설정(역할 동반)·담당 계정(역할 id). */
export type RoleModalRequest =
  | { kind: 'create' }
  | { kind: 'permissions'; role: RoleView }
  | { kind: 'accounts'; roleId: string };

let modalListener: ((req: RoleModalRequest) => void) | null = null;

/** 모달 호스트가 마운트 시 구독한다 — 언마운트 시 null 로 해제. */
export function setRoleModalListener(fn: ((req: RoleModalRequest) => void) | null): void {
  modalListener = fn;
}

function openRoleModal(req: RoleModalRequest): void {
  if (!modalListener) {
    toast(messages.b2b.error);
    return;
  }
  modalListener(req);
}

registerButtonHandler('role-create', () => openRoleModal({ kind: 'create' }));

registerButtonHandler(
  'role-permissions',
  (ctx) => {
    const row = ctx.grid?.activeRow;
    if (!row || typeof row.id !== 'string' || !row.id) {
      toast(messages.b2b.account.pickHint);
      return;
    }
    openRoleModal({
      kind: 'permissions',
      role: {
        id: row.id,
        name: typeof row.name === 'string' ? row.name : '',
        description: typeof row.description === 'string' ? row.description : null,
      },
    });
  },
  { disabled: (c) => !c.grid?.activeRow },
);

// 버튼 컬럼([담당 계정]) — 셀 값이 역할 id. 클릭하면 그 역할의 담당 계정 팝업을 연다.
registerCellAction('role-accounts', (roleId) => openRoleModal({ kind: 'accounts', roleId }));
