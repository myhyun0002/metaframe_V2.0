import type { Metadata } from 'next';
import { MenuBuilder } from '@metaframe/web/components/settings/menu-builder';
import { BUILDER_CODE_GROUPS } from '@metaframe/web/components/settings/builder-codes';
import { getCodeGroups, getCodeMap, getScreenMeta, type MenuButton } from '@metaframe/web/lib/api';
import { messages } from '@/lib/messages';

/**
 * 메뉴 관리 빌더 페이지 — /settings/menus 의 손수 코딩 라우트.
 *
 * 역할: 메타(메뉴/화면)를 브라우저에서 편집하는 관리 화면. 메타를 편집하는 화면은 메타에 의존할 수 없으므로
 *  catch-all 엔진([[...slug]])이 아니라 이 명시 라우트로 둔다(Next 가 명시 경로를 catch-all 보다 우선한다).
 *  실제 트리 로딩·CRUD·폼은 클라이언트 컴포넌트 MenuBuilder 가 맡는다(저장 후 즉시 반영을 위해 클라에서 처리).
 *  셋업 그리드 드롭다운 선택지(공통코드 그룹)와 이 화면의 버튼 메타(menu_buttons — 캐시 초기화 등)는
 *  여기(RSC)서 1회 로드해 내려준다 — 클라 워터폴 없음.
 */

// 라우트 <title> 을 화면명으로 채운다(루트 레이아웃 template 가 "· 앱이름" 을 붙인다).
export const metadata: Metadata = { title: messages.builder.title };

// 화면 버튼 메타 — 백엔드가 꺼져 있어도 빌더 자체는 떠야 하므로 실패는 버튼 0개로 떨어뜨린다
// (트리 로딩이 연결 실패를 따로 안내한다).
async function fetchOwnButtons(): Promise<MenuButton[]> {
  try {
    return (await getScreenMeta('/settings/menus'))?.buttons ?? [];
  } catch {
    return [];
  }
}

export default async function MenusBuilderPage() {
  const [codes, codeGroups, buttons] = await Promise.all([
    getCodeMap(BUILDER_CODE_GROUPS),
    getCodeGroups(),
    fetchOwnButtons(),
  ]);
  return <MenuBuilder codes={codes} codeGroups={codeGroups} buttons={buttons} />;
}
