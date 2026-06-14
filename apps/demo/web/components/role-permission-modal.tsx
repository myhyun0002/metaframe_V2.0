'use client';

import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import { Checkbox } from '@metaframe/web/components/ui/checkbox';
import { ActionModal } from '@metaframe/web/components/ui/action-modal';
import type { MenuNode } from '@metaframe/web/lib/api';
import {
  RoleView,
  addMenuAuthority,
  getMenuTreeClient,
  grantPermission,
  listRoles,
  removeMenuAuthority,
  revokePermission,
  rolePermissions,
} from '@metaframe/web/lib/tenant-admin-client';
import {
  collectPermissionScreens,
  cudCellState,
  menuCrudKey,
  readCellState,
} from '@metaframe/web/lib/menu-entity';
import { grantableActions, grantableScreens } from '@metaframe/web/lib/auth/can';
import { usePermissionPrincipal } from '@metaframe/web/lib/auth/permission-provider';
import { messages } from '@/lib/messages';

const mx = messages.b2b.admin.matrix;
const a = messages.b2b.account;

/** 격자 컬럼 — 조회(가시성)·생성·수정·삭제 순서. 조회=authority, 나머지=role_permission. */
const ACTIONS = ['read', 'create', 'update', 'delete'] as const;
type Action = (typeof ACTIONS)[number];

interface Props {
  roleId: string;
  onClose: () => void;
}

/** 선택 노드를 트리에서 찾는다(재귀) — 우측 격자가 그 서브트리의 화면을 푼다. */
function findNode(nodes: MenuNode[], id: string): MenuNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const hit = findNode(node.children, id);
    if (hit) return hit;
  }
  return null;
}

/** 메뉴 트리 좌측 렌더(재귀·들여쓰기·선택). */
function MenuTree({
  nodes,
  selectedId,
  onSelect,
  depth = 0,
}: {
  nodes: MenuNode[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  depth?: number;
}) {
  return (
    <>
      {nodes.map((node) => (
        <div key={node.id}>
          <button
            type="button"
            onClick={() => onSelect(node.id)}
            style={{ paddingLeft: depth * 14 + 8 }}
            className={`block w-full rounded-md py-1 pr-2 text-left text-sm ${
              selectedId === node.id ? 'bg-primary/10 font-medium text-primary' : 'hover:bg-muted'
            }`}
          >
            {node.label}
          </button>
          {node.children.length > 0 && (
            <MenuTree nodes={node.children} selectedId={selectedId} onSelect={onSelect} depth={depth + 1} />
          )}
        </div>
      ))}
    </>
  );
}

/** 헤더 저장 상태 표시 — 진행 중이면 스피너+"저장 중…", 직전 저장이 끝났으면 체크+"저장됨". */
function SaveStatus({ busy, saved }: { busy: boolean; saved: boolean }) {
  if (busy)
    return (
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {mx.saving}
      </span>
    );
  if (saved)
    return (
      <span className="flex items-center gap-1 text-xs text-primary">
        <Check className="h-3.5 w-3.5" />
        {mx.saved}
      </span>
    );
  return null;
}

/**
 * 역할 권한 모달 — 메뉴 트리를 권위로 역할의 조회(가시성)·생성·수정·삭제 권한을 켜고 끈다.
 *
 * 역할: 좌측 메뉴 트리에서 메뉴를 고르면, 우측에 그 서브트리의 **모든 SCREEN 메뉴**(데이터·시스템·커스텀)
 *       마다 조회/생성/수정/삭제 격자가 뜬다. **조회(read)=메뉴 가시성 단일 출처(menus.authority)** — 켜면
 *       그 역할에 메뉴가 보이고 끄면 사이드바에서 사라진다(데이터 화면은 `{entity}:read` 동반). **생성·수정·
 *       삭제=`{base}:{action}` role_permission** — 켜면 그 동작 버튼이 화면에 보이고 끄면 서버가 메타에서
 *       제거한다(死메타 0·우회 불가). 네 칸은 서로 **독립**이다 — 조회를 꺼둔 채로도 생성/수정/삭제를
 *       설정할 수 있다(서버가 read 선행을 요구하지 않는다). 모달 골격은 공용 ActionModal 로 통일하고,
 *       격자 체크는 공용 Checkbox 로 그린다.
 * 운영: 열릴 때 메뉴 트리와 역할의 보유 권한을 받아 3상태로 그린다. 각 토글은 낙관적으로 즉시 반영한 뒤
 *       서버에 보내고, 성공하면 서버의 실제 상태를 **재조회해 화면과 맞춘다**(설정이 진짜 반영됐는지 확인·
 *       死메타 0). 헤더에 "저장 중…/저장됨"으로 피드백을 보이고, 실패하면 낙관적 변경을 되돌리고 토스트로
 *       사유를 알린다(서버가 @admin·위임 경계·테넌트를 최종 강제).
 */
export function RolePermissionModal({ roleId, onClose }: Props) {
  // 현재 계정의 위임 경계 — super 는 전 화면·전 동작, 비-super 는 보유 `{base}:{action}` 칸만 부여 가능.
  const principal = usePermissionPrincipal();
  // 셀 액션은 역할 id 만 싣고 오므로, 이름·설명은 역할 목록에서 받아 맞춘다(담당 계정 모달과 동형).
  const [role, setRole] = useState<RoleView | null>(null);
  const [tree, setTree] = useState<MenuNode[] | null>(null);
  const [rolePerms, setRolePerms] = useState<Set<string>>(new Set());
  // 이 역할에게 가시(authority 에 역할명 포함)한 메뉴 id 집합 — 조회 컬럼의 체크 상태.
  const [readMenus, setReadMenus] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  // 트리에서 이 역할(이름 기준)에 가시(authority 포함)인 SCREEN 메뉴 id 집합을 푼다 — 조회 칸 초기/재조회 상태.
  function readMenuIdsFrom(menus: MenuNode[], roleName: string): Set<string> {
    const ids = collectPermissionScreens(menus)
      .filter((s) => (s.authority ?? []).includes(roleName))
      .map((s) => s.id);
    return new Set(ids);
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(false);
      try {
        const [menus, keys, roles] = await Promise.all([
          getMenuTreeClient(),
          rolePermissions(roleId),
          listRoles(),
        ]);
        if (!alive) return;
        const found = roles.find((r) => r.id === roleId);
        if (!found) {
          setError(true);
          return;
        }
        setRole(found);
        setTree(menus);
        setRolePerms(new Set(keys));
        setReadMenus(readMenuIdsFrom(menus, found.name));
        setSelectedId(menus[0]?.id ?? null);
      } catch {
        if (alive) setError(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [roleId]);

  /** 서버에서 역할 권한 키를 재조회해 CUD 체크 상태를 서버 실제값과 맞춘다(死메타 0). */
  async function reconcilePerms() {
    setRolePerms(new Set(await rolePermissions(roleId)));
  }

  /** 서버에서 메뉴 트리를 재조회해 조회(가시성) 체크 상태를 서버 실제값과 맞춘다(死메타 0). */
  async function reconcileTree() {
    const menus = await getMenuTreeClient();
    setTree(menus);
    if (role) setReadMenus(readMenuIdsFrom(menus, role.name));
  }

  /** 조회(가시성) 토글 — authority 부여/회수(+데이터 화면은 `{base}:read` 동반). 낙관적·성공 시 재조회·실패 롤백. */
  async function toggleRead(menuId: string, base: string, isData: boolean, currentlyOn: boolean) {
    if (busy || !role) return;
    const prevReads = readMenus;
    const prevPerms = rolePerms;
    const nextReads = new Set(prevReads);
    const nextPerms = new Set(prevPerms);
    const readKey = menuCrudKey(base, 'read');
    if (currentlyOn) {
      nextReads.delete(menuId);
      if (isData) nextPerms.delete(readKey);
    } else {
      nextReads.add(menuId);
      if (isData) nextPerms.add(readKey);
    }
    setReadMenus(nextReads);
    setRolePerms(nextPerms);
    setBusy(true);
    setSaved(false);
    try {
      if (currentlyOn) {
        await removeMenuAuthority(menuId, role.name);
        if (isData) await revokePermission(roleId, readKey);
      } else {
        await addMenuAuthority(menuId, role.name);
        if (isData) await grantPermission(roleId, readKey);
      }
      await Promise.all([reconcileTree(), reconcilePerms()]);
      setSaved(true);
    } catch (err) {
      setReadMenus(prevReads);
      setRolePerms(prevPerms);
      toast(err instanceof Error ? err.message : messages.b2b.error);
    } finally {
      setBusy(false);
    }
  }

  /** 생성·수정·삭제 토글 — `{base}:{action}` 권한 부여/회수. 낙관적·성공 시 재조회·실패 롤백(서버 최종 강제). */
  async function toggleCud(key: string, currentlyHas: boolean) {
    if (busy) return;
    const prev = rolePerms;
    const next = new Set(prev);
    if (currentlyHas) next.delete(key);
    else next.add(key);
    setRolePerms(next);
    setBusy(true);
    setSaved(false);
    try {
      if (currentlyHas) await revokePermission(roleId, key);
      else await grantPermission(roleId, key);
      await reconcilePerms();
      setSaved(true);
    } catch (err) {
      setRolePerms(prev);
      toast(err instanceof Error ? err.message : messages.b2b.error);
    } finally {
      setBusy(false);
    }
  }

  // 선택 노드 서브트리의 모든 SCREEN 메뉴(자신+하위) — 데이터·시스템·커스텀 전부.
  // 비-super 는 부여 가능한 동작이 하나라도 있는 화면만 본다(보유 칸 0 화면은 숨김·super 는 전체).
  const selectedNode = tree && selectedId ? findNode(tree, selectedId) : null;
  const screens = selectedNode
    ? grantableScreens(collectPermissionScreens([selectedNode]), principal)
    : [];

  return (
    <ActionModal
      open
      onOpenChange={(o) => !o && onClose()}
      title={mx.title}
      titleNote={role ? `— ${role.name}` : undefined}
      headerSlot={<SaveStatus busy={busy} saved={saved} />}
      description={mx.subtitle}
      size="wide"
      status={loading ? 'loading' : error ? 'error' : 'ready'}
      statusText={{ loading: messages.b2b.loading, error: messages.b2b.error }}
      footer={
        <Button variant="destructive-outline" size="sm" onClick={onClose}>
          {a.close}
        </Button>
      }
    >
      <div className="flex max-h-[72vh] gap-4 overflow-hidden">
        {/* 좌: 전체 메뉴 트리 */}
        <div className="w-52 shrink-0 self-start overflow-auto rounded-md border border-border bg-muted/30 p-2">
          <h3 className="mb-1 px-2 text-xs font-medium text-muted-foreground">{mx.screensTitle}</h3>
          {tree && tree.length > 0 ? (
            <MenuTree nodes={tree} selectedId={selectedId} onSelect={setSelectedId} />
          ) : (
            <p className="px-2 text-xs text-muted-foreground">{messages.b2b.admin.empty}</p>
          )}
        </div>

        {/* 우: 선택 메뉴 서브트리의 SCREEN × (조회/생성/수정/삭제) */}
        <div className="min-w-0 flex-1 space-y-2 overflow-auto">
          <p className="text-xs text-muted-foreground">{mx.gateHint}</p>
          {screens.length === 0 ? (
            <p className="text-xs text-muted-foreground">{mx.noScreens}</p>
          ) : (
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-background">
                <tr className="border-b text-muted-foreground">
                  <th className="py-1.5 pr-4 text-left font-medium">{mx.screenCol}</th>
                  {ACTIONS.map((ac) => (
                    <th key={ac} className="w-16 py-1.5 text-center font-medium">
                      {mx.cols[ac]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {screens.map((screen) => {
                  const readOn = readMenus.has(screen.id);
                  // 이 화면에서 부여 가능한 동작 — 비-super 는 보유 칸만, 그 외 칸은 비활성(서버 최종 강제).
                  const allowed = new Set(grantableActions(screen.base, principal));
                  return (
                    <tr key={screen.id} className="border-b last:border-0">
                      <td className="py-1 pr-4" style={{ paddingLeft: screen.depth * 10 }}>
                        <span className="text-sm">{screen.label}</span>
                        <span className="ml-1 font-mono text-[10px] text-muted-foreground">{screen.base}</span>
                      </td>
                      {ACTIONS.map((ac) => {
                        const grantable = allowed.has(ac);
                        if (ac === 'read') {
                          const cell = readCellState({ on: readOn, busy });
                          return (
                            <td key={ac} className="py-1 text-center">
                              <Checkbox
                                checked={cell.checked}
                                disabled={cell.disabled || !grantable}
                                onCheckedChange={() => void toggleRead(screen.id, screen.base, screen.isData, readOn)}
                                aria-label={`${screen.base}:read`}
                                className="mx-auto"
                              />
                            </td>
                          );
                        }
                        const key = menuCrudKey(screen.base, ac as Action);
                        const cell = cudCellState({ has: rolePerms.has(key), busy });
                        return (
                          <td key={ac} className="py-1 text-center">
                            <Checkbox
                              checked={cell.checked}
                              disabled={cell.disabled || !grantable}
                              onCheckedChange={() => void toggleCud(key, cell.checked)}
                              aria-label={key}
                              className="mx-auto"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </ActionModal>
  );
}
