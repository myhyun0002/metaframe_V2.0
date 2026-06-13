'use client';

import { toast } from 'sonner';
import {
  registerButtonHandler,
  type ButtonContext,
} from '@metaframe/web/lib/grid/buttons';
import {
  unlockAccount,
  updateAccount,
} from '@metaframe/web/lib/tenant-admin-client';
import { messages } from '@/lib/messages';

/**
 * 계정 관리 화면(메타 master-detail)의 그리드 버튼 동작 등록 — 부팅(클라 모듈 로드) 시 한 번.
 *
 * 역할: 계정 운영 버튼(account-* 액션)의 동작을 L1 확장점 registerButtonHandler 로 붙인다(프레임워크 수정 0).
 *       입력이 필요 없는 동작(활성화·비활성화·잠금 해제)은 선택 계정에 바로 적용하고 그리드를 재조회한다.
 *       입력이 필요한 동작(추가·비밀번호·역할)은 모달을 열어야 하므로, 모듈 이벤트 버스로 모달 호스트
 *       (AccountActionModals)에 열기 신호를 보낸다 — 명령형 핸들러가 React 모달을 띄우는 다리.
 * 운영: layout 이 이 모듈(account-actions)을 import 해 부팅 시 등록되고, 같은 layout 이 모달 호스트를 마운트한다.
 */

/** 모달이 다룰 계정 식별 — 선택 행에서 뽑은 최소 정보(없으면 생성 모달). domainId 는 super 그리드에만 있다(도메인 배정 초기 선택). */
export interface AccountRef {
  id: string;
  loginId: string;
  domainId?: number;
}

/** 입력 모달 종류 — 계정 추가·비밀번호 변경·역할 설정·도메인 배정(super 전용). */
export type AccountModalKind = 'create' | 'password' | 'roles' | 'domain';

/** 모달 열기 요청 — 종류 + 대상 계정(생성은 null). */
export interface AccountModalRequest {
  kind: AccountModalKind;
  account: AccountRef | null;
}

// 단일 리스너(모달 호스트 1개 마운트) — 핸들러가 open 으로 신호, 호스트가 setListener 로 구독.
let modalListener: ((req: AccountModalRequest) => void) | null = null;

/** 모달 호스트가 마운트 시 구독한다 — 언마운트 시 null 로 해제. */
export function setAccountModalListener(fn: ((req: AccountModalRequest) => void) | null): void {
  modalListener = fn;
}

/** 입력 모달 열기 — 호스트가 없으면(아직 마운트 전) 안내 토스트. */
function openAccountModal(req: AccountModalRequest): void {
  if (!modalListener) {
    toast(messages.b2b.error);
    return;
  }
  modalListener(req);
}

/** 활성 행에서 대상 계정을 뽑는다 — 미선택이면 안내 후 null(행 대상 동작의 공통 가드). */
function pickAccount(ctx: ButtonContext): AccountRef | null {
  const row = ctx.grid?.activeRow;
  if (!row || typeof row.id !== 'string' || !row.id) {
    toast(messages.b2b.account.pickHint);
    return null;
  }
  return {
    id: row.id,
    loginId: typeof row.loginId === 'string' ? row.loginId : row.id,
    // super 그리드 행에만 있는 소속 도메인 id — 도메인 배정 모달의 초기 선택값.
    domainId: typeof row.domainId === 'number' ? row.domainId : undefined,
  };
}

/** 입력 없는 동작 공통 실행 — 서버 호출→성공 토스트→그리드 재조회, 실패는 서버 안내 토스트(§7.6). */
async function runDirect(ctx: ButtonContext, work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
    toast(messages.b2b.account.done);
    ctx.screen?.refresh();
  } catch (err) {
    toast(err instanceof Error ? err.message : messages.b2b.error);
  }
}

// 행 대상 버튼의 공통 UI — 활성 행이 있어야 활성화(삭제 버튼의 선택 게이트와 같은 관례).
const NEEDS_ROW = { disabled: (c: ButtonContext) => !c.grid?.activeRow };

registerButtonHandler('account-create', () => openAccountModal({ kind: 'create', account: null }));

registerButtonHandler(
  'account-activate',
  (ctx) => {
    const account = pickAccount(ctx);
    if (account) void runDirect(ctx, () => updateAccount(account.id, { status: 'active' }));
  },
  NEEDS_ROW,
);

registerButtonHandler(
  'account-deactivate',
  (ctx) => {
    const account = pickAccount(ctx);
    if (account) void runDirect(ctx, () => updateAccount(account.id, { status: 'disabled' }));
  },
  NEEDS_ROW,
);

registerButtonHandler(
  'account-unlock',
  (ctx) => {
    const account = pickAccount(ctx);
    if (account) void runDirect(ctx, () => unlockAccount(account.id));
  },
  NEEDS_ROW,
);

registerButtonHandler(
  'account-password',
  (ctx) => {
    const account = pickAccount(ctx);
    if (account) openAccountModal({ kind: 'password', account });
  },
  NEEDS_ROW,
);

registerButtonHandler(
  'account-roles',
  (ctx) => {
    const account = pickAccount(ctx);
    if (account) openAccountModal({ kind: 'roles', account });
  },
  NEEDS_ROW,
);

// 도메인 배정(super 전용) — 버튼은 화면 메타에서 auth '@super' 로 걸러 super 에게만 보인다(서버 가시성).
registerButtonHandler(
  'account-domain',
  (ctx) => {
    const account = pickAccount(ctx);
    if (account) openAccountModal({ kind: 'domain', account });
  },
  NEEDS_ROW,
);
