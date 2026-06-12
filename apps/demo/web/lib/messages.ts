import { messages as framework } from '@metaframe/web/lib/messages';

/**
 * 데모 앱의 사용자 문구 단일 출처 — 프레임워크 공통 문구(@metaframe/web)에
 * 데모 고유 문구(사이트 정체성·홈 안내)를 얹는다. 앱 코드는 항상 여기서 import 한다.
 */
export const messages = {
  ...framework,
  // 사이트 정체성 — 셸 헤더·메타에 공통으로 쓰는 이름(L1 셸엔 props 로 주입한다)
  app: {
    name: 'metaframe demo',
    tagline: '화면 검증 하니스',
  },
  // 데모 홈(커스텀 화면 screens/home.tsx) 문구 — 메뉴 라벨이 아니라 화면 본문 출처다.
  home: {
    title: 'metaframe 데모',
    subtitle: '메뉴·화면·그리드·엔티티를 전부 DB 메타로 구동하는 프레임워크의 검증 하니스예요.',
    guide:
      '엔티티 관리에서 엔티티를 정의하고 [엔티티 생성/적용]·[화면 동기화]를 누르면 테이블·API·화면이 자동으로 생겨요.',
    links: {
      menus: { label: '메뉴 관리', desc: '사이드바 메뉴와 화면 메타를 편집하는 빌더' },
      codes: { label: '공통코드 관리', desc: '코드그룹·코드값 편집 — 빌더 드롭다운의 데이터 출처' },
      entities: { label: '엔티티 관리', desc: '엔티티 정의→테이블·API·화면 자동 생성(self-hosting)' },
      terms: { label: '용어 관리', desc: '화면 라벨(용어) 레지스트리 편집' },
    },
  },
  // B2B 멀티테넌트 운영 화면(super 콘솔·admin 관리) 문구 — 데모 검증 화면 본문 출처.
  b2b: {
    loading: '불러오는 중…',
    error: '불러오지 못했어요. 다시 시도해 주세요.',
    retry: '다시 시도',
    super: {
      title: 'super 콘솔',
      subtitle: '플랫폼 운영자 전용 — 도메인(테넌트)을 만들고 운영자를 지정해요.',
      forbidden: '플랫폼 운영자(super)만 쓸 수 있는 화면이에요.',
      active: (name: string) => `현재 활성 도메인: ${name}`,
      domainsTitle: '도메인',
      empty: '아직 도메인이 없어요. 아래에서 새 도메인을 만들어 보세요.',
      newDomain: '새 도메인',
      namePlaceholder: '도메인 이름(영문/숫자)',
      descPlaceholder: '설명(선택)',
      create: '도메인 만들기',
      created: (name: string) => `'${name}' 도메인을 만들었어요.`,
      designateTitle: '운영자 지정(현재 활성 도메인)',
      designateHint: '상단 도메인 선택기로 대상 도메인을 먼저 고른 뒤, 그 도메인의 운영자를 만드세요.',
      adminLoginIdPlaceholder: '운영자 아이디',
      adminNamePlaceholder: '운영자 이름',
      passwordPlaceholder: '초기 비밀번호',
      designate: '운영자 지정',
      designated: (loginId: string) => `운영자 '${loginId}' 을 지정했어요.`,
    },
    admin: {
      title: '도메인 관리',
      subtitle: '도메인 운영자 전용 — 자기 도메인의 계정·역할·권한을 관리해요.',
      forbidden: '도메인 운영자(admin)만 쓸 수 있는 화면이에요.',
      accountsTitle: '계정',
      rolesTitle: '역할',
      permissionsTitle: '권한',
      newAccount: '새 계정',
      loginIdPlaceholder: '아이디',
      namePlaceholder: '이름',
      passwordPlaceholder: '초기 비밀번호',
      createAccount: '계정 만들기',
      newRole: '새 역할',
      roleNamePlaceholder: '역할 이름',
      createRole: '역할 만들기',
      assignRole: '역할 부여',
      grantPermission: '권한 부여',
      revoke: '회수',
      done: '처리했어요.',
      pickRole: '역할 선택',
      pickPermission: '권한 선택',
      empty: '아직 없어요.',
      matrix: {
        title: '권한 매트릭스',
        subtitle: '역할을 고르고 화면(CRUD)·버튼 권한을 켜고 끄세요. 못 줄 권한은 비활성이에요(서버가 최종 강제).',
        pickRoleHint: '왼쪽에서 역할을 선택하면 그 역할의 권한 격자가 보여요.',
        rolesTitle: '역할',
        screensTitle: '화면 (CRUD)',
        buttonsTitle: '버튼·기타 권한',
        screenCol: '화면',
        noScreens: '아직 CRUD 권한이 정의된 화면이 없어요. 빌더에서 엔티티를 만들면 자동으로 생겨요.',
        noButtons: '버튼·기타 권한이 아직 없어요.',
        cols: { create: 'C', read: 'R', update: 'U', delete: 'D' },
      },
    },
  },
} as const;
