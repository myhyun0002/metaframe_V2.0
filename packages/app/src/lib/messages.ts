/**
 * 앱 셸 사용자 문구 단일 출처 — 컴포넌트에 문자열을 하드코딩하지 않고 여기서만 정의한다(§7.1).
 * 실패 안내는 "무슨 일·왜·이제 뭘"의 3요소를 담는다(§7.6). 같은 상황엔 늘 같은 문구가 나간다.
 */
export const appMessages = {
  shell: {
    menu: '메뉴',
    home: '홈',
    more: '더보기',
  },
  more: {
    // 표면 분리 계약의 시각 확인 — 표면 필터가 실제로 웹 어드민 메뉴를 걸렀을 때만 뜬다.
    surfaceBadge: '모바일 전용 메뉴만 표시 · 웹 어드민은 숨김',
    surfaceTool: '표면 전환',
    shortcuts: '바로가기',
  },
  states: {
    loading: '불러오는 중…',
    // 빈 결과 — 무엇이 비었고 어떻게 채우는지(에러 아님).
    emptyTitle: '아직 화면이 없어요',
    emptyBody: '메뉴 메타가 비어 있어요. 백엔드에 메뉴를 시드하면 여기 나타나요.',
    // 화면 못 찾음(template 미매칭) — 무슨 일·왜·이제 뭘.
    notFoundTitle: '화면을 찾을 수 없어요',
    notFoundBody: (template: string | null) =>
      template
        ? `'${template}' 화면 파일이 등록돼 있지 않아요. 같은 키의 화면을 추가하면 떠요.`
        : '이 메뉴에 연결된 화면이 없어요.',
    // 연결 실패 — 서버 확인 후 다시.
    errorTitle: '불러오지 못했어요',
    errorBody: '서버에 연결하지 못했어요. 백엔드 실행을 확인한 뒤 다시 시도해 주세요.',
    retry: '다시 시도',
  },
  login: {
    title: '로그인',
    // 시안 §4-01 브랜드 진입 카피 — 그라데이션 위 헤드라인.
    greeting: '반가워요',
    headline: '하나의 화면에서\n모든 흐름을\n정돈하세요',
    terms: '계속하면 이용약관 및 개인정보처리방침에 동의합니다',
    loginIdLabel: '아이디',
    passwordLabel: '비밀번호',
    // 시안 §4-01 진입 CTA 2개 — 폼을 즉시 노출하지 않고 탭하면 자격 입력으로 전환한다.
    start: '시작하기',
    haveAccount: '기존 계정으로 로그인',
    back: '뒤로',
    submit: '로그인',
    submitting: '로그인 중…',
    // 사유별 안내(§7.6) — 무엇이 왜 틀렸고 어떻게.
    invalid: '아이디 또는 비밀번호가 맞지 않아요. 다시 확인해 주세요.',
    locked: '로그인 시도가 많아 잠겼어요. 잠시 후 다시 시도해 주세요.',
    failed: '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.',
  },
  account: {
    logout: '로그아웃',
    guest: '게스트',
  },
} as const;
