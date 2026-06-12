'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@metaframe/web/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@metaframe/web/components/ui/dialog';
import type { MenuNode } from '@metaframe/web/lib/api';
import {
  PermissionView,
  RoleView,
  getMenuTreeClient,
  grantPermission,
  revokePermission,
  rolePermissions,
} from '@metaframe/web/lib/tenant-admin-client';
import { collectScreenMenus, menuCrudKey } from '@metaframe/web/lib/menu-entity';
import { CRUD_MATRIX_ACTIONS, nonCrudKeys } from '@metaframe/web/lib/crud-matrix';
import { messages } from '@/lib/messages';

const mx = messages.b2b.admin.matrix;
const a = messages.b2b.account;

interface Props {
  role: RoleView;
  permissions: PermissionView[];
  canGrant: (key: string) => boolean;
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

/**
 * 역할 권한 모달 — 메뉴 트리를 권위로 역할의 화면(CRUD)·버튼 권한을 켜고 끈다.
 *
 * 역할: 좌측 메뉴 트리에서 메뉴를 고르면, 우측에 그 서브트리의 화면(`resourceUrl=/data/{entity}`)마다
 *       읽기/생성/수정/삭제 체크 격자가 뜬다. 체크 = `{entity}:{action}` 권한을 역할에 부여/회수(위임 경계
 *       0060 — 못 줄 권한은 비활성·서버 최종 강제). 하단에 버튼/기타 권한 격자를 둔다.
 * 운영: 열릴 때 메뉴 트리와 역할의 보유 권한을 받아 3상태로 그린다. 토글은 낙관적이고 실패 시 롤백+토스트.
 */
export function RolePermissionModal({ role, permissions, canGrant, onClose }: Props) {
  const [tree, setTree] = useState<MenuNode[] | null>(null);
  const [rolePerms, setRolePerms] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(false);
      try {
        const [menus, keys] = await Promise.all([getMenuTreeClient(), rolePermissions(role.id)]);
        if (!alive) return;
        setTree(menus);
        setRolePerms(new Set(keys));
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
  }, [role.id]);

  /** 권한 키 토글 — 낙관적 변경 후 grant/revoke, 실패면 롤백+토스트(서버가 최종 강제). */
  async function toggle(key: string, currentlyHas: boolean) {
    if (busy) return;
    const prev = rolePerms;
    const next = new Set(prev);
    if (currentlyHas) next.delete(key);
    else next.add(key);
    setRolePerms(next);
    setBusy(true);
    try {
      if (currentlyHas) await revokePermission(role.id, key);
      else await grantPermission(role.id, key);
    } catch (err) {
      setRolePerms(prev);
      toast(err instanceof Error ? err.message : messages.b2b.error);
    } finally {
      setBusy(false);
    }
  }

  // 선택 노드 서브트리의 화면 메뉴(자신+하위) — resourceUrl 있는 것만.
  const selectedNode = tree && selectedId ? findNode(tree, selectedId) : null;
  const screenMenus = selectedNode ? collectScreenMenus([selectedNode]) : [];
  const buttonKeys = nonCrudKeys(permissions.map((p) => p.key));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogTitle>
          {mx.title} — {role.name}
        </DialogTitle>
        <DialogDescription>{mx.subtitle}</DialogDescription>

        {loading ? (
          <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {messages.b2b.loading}
          </p>
        ) : error ? (
          <p className="py-6 text-sm text-destructive">{messages.b2b.error}</p>
        ) : (
          <div className="flex max-h-[70vh] gap-4 overflow-auto">
            {/* 좌: 메뉴 트리 */}
            <div className="w-52 shrink-0 self-start rounded-md border border-border bg-muted/30 p-2">
              <h3 className="mb-1 px-2 text-xs font-medium text-muted-foreground">{mx.screensTitle}</h3>
              {tree && tree.length > 0 ? (
                <MenuTree nodes={tree} selectedId={selectedId} onSelect={setSelectedId} />
              ) : (
                <p className="px-2 text-xs text-muted-foreground">{messages.b2b.admin.empty}</p>
              )}
            </div>

            {/* 우: 선택 메뉴 서브트리의 화면 × CRUD + 버튼 */}
            <div className="min-w-0 flex-1 space-y-5">
              <div className="space-y-2">
                <h3 className="text-xs font-medium text-muted-foreground">{mx.screenCol} (CRUD)</h3>
                {screenMenus.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{mx.noScreens}</p>
                ) : (
                  <table className="w-full border-collapse text-sm">
                    <thead className="sticky top-0 z-10 bg-background">
                      <tr className="border-b text-muted-foreground">
                        <th className="py-1.5 pr-4 text-left font-medium">{mx.screenCol}</th>
                        {CRUD_MATRIX_ACTIONS.map((ac) => (
                          <th key={ac} className="w-12 py-1.5 text-center font-medium">
                            {mx.cols[ac]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {screenMenus.map((screen) => (
                        <tr key={screen.id} className="border-b last:border-0">
                          <td className="py-1 pr-4" style={{ paddingLeft: screen.depth * 10 }}>
                            <span className="text-sm">{screen.label}</span>
                            <span className="ml-1 font-mono text-[10px] text-muted-foreground">
                              {screen.entity}
                            </span>
                          </td>
                          {CRUD_MATRIX_ACTIONS.map((ac) => {
                            const key = menuCrudKey(screen.entity, ac);
                            return (
                              <td key={ac} className="py-1 text-center">
                                <input
                                  type="checkbox"
                                  checked={rolePerms.has(key)}
                                  disabled={busy || !canGrant(key)}
                                  onChange={() => void toggle(key, rolePerms.has(key))}
                                  aria-label={key}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-medium text-muted-foreground">{mx.buttonsTitle}</h3>
                {buttonKeys.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{mx.noButtons}</p>
                ) : (
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {buttonKeys.map((key) => (
                      <label key={key} className="inline-flex items-center gap-1.5 text-sm">
                        <input
                          type="checkbox"
                          checked={rolePerms.has(key)}
                          disabled={busy || !canGrant(key)}
                          onChange={() => void toggle(key, rolePerms.has(key))}
                        />
                        <span className="font-mono text-xs">{key}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            {a.close}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
