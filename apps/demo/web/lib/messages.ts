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
} as const;
