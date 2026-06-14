import { buildServerGridProps, type TemplateProps } from '@metaframe/web/components/grid/grid-screen';
import { AccountAdminScreen } from '@/components/account-admin-screen';
import { messages } from '@/lib/messages';

/**
 * 계정 관리 커스텀 화면(서버 컴포넌트) — 좌측 계정 그리드 + 우측 편집 패널의 진입점.
 *
 * 역할: 화면 메타(resourceUrl=/admin/accounts/grid)로 좌측 서버 그리드 한 페이지를 fetch 해 props 한 벌을
 *       만들고(grid 템플릿과 같은 buildServerGridProps 공유), 그 props 와 함께 클라이언트 합성
 *       AccountAdminScreen 을 렌더한다. 좌측 '관리자' 체크박스 컬럼은 백엔드가 보내는 level 에서 파생한 행 값
 *       (isAdmin)을 쓰고, 우측 도메인 배정 그리드는 고른 행의 소속을 바꾼다(둘 다 super 독점·서버 최종 강제).
 * 운영: 메타에 resourceUrl 이 없으면(오설정) 친절 실패를 보인다. 그리드 fetch 실패는 throw 되어 상위 error
 *       경계가 연결 실패를 안내한다(grid 템플릿과 동일).
 */
export default async function AccountAdmin({ meta, searchParams }: TemplateProps) {
  const master = await buildServerGridProps(meta, searchParams);

  if (!master) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <p className="text-lg font-semibold text-destructive">{messages.screen.noResource.title}</p>
        <p className="mt-2 text-sm text-muted-foreground">{messages.screen.noResource.body}</p>
      </div>
    );
  }

  // '관리자'(is_admin) 체크 표시값을 행에 주입한다 — 백엔드 그리드 행은 level('normal'|'admin'|'super')만
  // 보내므로 level≠normal 로 파생한다(super 도 관리자 포함 = 체크). 백엔드 변경 0.
  const rows = master.rows.map((r) => ({ ...r, isAdmin: r.level === 'admin' || r.level === 'super' }));

  return <AccountAdminScreen master={{ ...master, rows }} />;
}
