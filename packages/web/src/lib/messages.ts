/**
 * 사용자 문구·에러 메시지 단일 출처. 컴포넌트에 문자열을 하드코딩하지 않고 여기서만 정의해,
 * 같은 상황엔 늘 같은 문구가 나가게 한다(톤 일관성). 실패 안내는 "무슨 일·왜·이제 뭘"의 3요소를 담는다.
 * 어드민 셸(앱 이름·검색·페이지네이션·404·로그인)의 모든 라벨도 여기서 관리한다(§7.1 메시지 단일 출처).
 */
export const messages = {
  // 여러 화면·컴포넌트가 함께 쓰는 공통 문구(아이콘 버튼 접근명 등)
  common: {
    close: '닫기', // 모달·시트 우상단 닫기 버튼의 접근명(X 아이콘만 보임)
  },
  // 공용 확인 다이얼로그(파괴적 변경·일반 확인) — 구성요소 공통 문구(§7.6 톤 통일)
  confirm: {
    cancel: '취소',
    run: '실행',
    irreversible: '되돌릴 수 없어요', // 파괴적 변경 영향 배지
    affectedRows: (n: number) => `데이터 ${n.toLocaleString('ko-KR')}건에 영향`, // 영향 행 수 배지
    detailShow: '자세히 보기', // 개발자용 원문(SQL) 접기 토글 — 기본 닫힘
    detailHide: '접기',
  },
  // 아이콘 피커(lucide 전체 검색·미리보기 그리드·페이징) — 빌더 폼·그리드 icon-combo 공용
  iconPicker: {
    none: '(없음)', // 값이 빈 트리거 표시
    clear: '아이콘 없음', // 선택 해제 버튼
    searchPlaceholder: '아이콘 검색 (영문 키워드)', // lucide 키가 영문이라 검색어도 영문 안내
    loading: '아이콘 목록을 불러오는 중…',
    empty: (q: string) => `'${q}' 와 맞는 아이콘이 없어요. 다른 영문 키워드로 검색해 보세요.`,
    gridAria: '아이콘 목록',
    count: (n: number) => `${n.toLocaleString('ko-KR')}개`,
    pageInfo: (page: number, totalPages: number) => `${page}/${totalPages}`,
    prev: '이전 페이지',
    next: '다음 페이지',
  },
  // 데이터 그리드 공통 문구(정렬·검색·페이징·액션)
  grid: {
    count: (n: number) => `총 ${n.toLocaleString('ko-KR')}건`,
    loading: '불러오는 중…', // 정렬·페이지·검색 서버 라운드트립 중 그리드 위 오버레이 라벨(스크린리더)
    page: (page: number, totalPages: number) => `${page} / ${totalPages} 페이지`,
    prev: '이전',
    next: '다음',
    gotoPage: (n: number) => `${n}페이지로`,
    pageSizeLabel: '페이지당',
    pageSizeOption: (n: number) => `${n}개`,
    exportDone: (n: number) => `전체 ${n.toLocaleString('ko-KR')}건을 CSV로 내보냈어요.`, // 검색조건 전체 결과 내보내기 성공 토스트
    exportFailed: '내보내기에 실패했어요. 서버 연결을 확인하고 다시 시도해 주세요.', // 전체 결과 재조회 실패(§7.6)

    sortBy: (label: string) => `${label} 정렬`, // 헤더 정렬 버튼 접근명(스크린리더가 어느 열을 정렬하는지)

    // code-combo 셀의 미등록 코드값 안내(title) — 원시값 렌더가 침묵이 되지 않게(§7.6)
    codeUnknown: '등록되지 않은 코드값이에요. 공통코드에 코드를 등록하면 이름으로 보여요.',
    // icon-combo 셀의 미등록 아이콘 키 안내(title) — 폴백 렌더가 침묵이 되지 않게(§7.6)
    iconUnknown: 'lucide 에 없는 아이콘 키예요. 셀을 다시 클릭해 검색으로 골라 주세요.',

    // file 셀 즉시 업로드(편집 진입→중앙 모달→파일 선택/드롭→업로드) 문구 — 상태 3종·실패 3요소(§7.5·§7.6)
    upload: {
      modalTitle: '파일', // 편집 진입 시 자동으로 열리는 중앙 모달의 타이틀(파일명은 titleNote 로 옆에)
      pick: '파일 선택', // 빈 파일 셀의 업로드 트리거(클릭=파일 다이얼로그)
      replace: '교체', // 값이 있는 파일 셀의 교체 트리거 — 미리보기를 먼저 보이고 눌러야만 파일창(실수 덮어쓰기 방지)
      remove: '삭제', // 값이 있는 파일 셀의 비우기 트리거 — 셀 값을 빈 값으로(temp 파일은 서버 GC 가 회수·undo 안전)
      close: '닫기', // 모달을 값 유지한 채 닫고 편집 종료(취소=덮어쓰지 않음)
      dropHint: '여기로 파일을 끌어다 놓거나 아래에서 선택하세요', // 드롭존 안내(드래그앤드롭 + 버튼 선택 둘 다 가능)
      uploading: '업로드 중…', // 업로드 라운드트립 중(스피너+비활성)
      retry: '다시 시도', // 실패 후 재업로드(파일 다이얼로그 재오픈)
      imageError: '미리보기를 불러오지 못했어요.', // 썸네일 이미지 로딩 실패(깨진 이미지 대신 폴백 안내)
      // 깨진 envelope 셀(표시 불가) 안내(title)
      broken: '파일 정보가 손상됐어요. 셀을 다시 클릭해 파일을 올려 주세요.',
      // 형상 검증 실패(붙여넣기 등 비정상 값)
      invalid: '파일 형식이 올바르지 않아요. 셀을 다시 클릭해 파일을 올려 주세요.',
      // 실패 3요소(무슨 일·왜·이제 뭘) — status 별 단일 출처
      failTooLarge: '파일이 너무 커요. 한도보다 작은 파일로 다시 시도해 주세요.',
      failType: '허용되지 않는 파일 형식이에요. 다른 형식의 파일을 골라 다시 시도해 주세요.',
      failGeneric: '파일을 올리지 못했어요. 서버 연결을 확인하고 다시 시도해 주세요.',
    },

    // lookup 팝업(컬럼 참조 메타로 띄우는 공통 선택 그리드 — 행 선택→값 역류) 문구
    lookup: {
      title: '값 선택', // 모달 타이틀(컬럼 라벨은 titleNote 로 옆에)
      open: '찾기', // 검색칸/편집 셀 옆 lookup 팝업 트리거
      pick: '선택', // 푸터 — 활성 행을 골라 값 역류
      close: '닫기', // 모달을 값 변경 없이 닫는다
      placeholder: '검색어로 찾기', // 팝업 그리드 검색칸 안내
      empty: '선택할 값이 없어요. 검색어를 바꾸거나 대상 데이터를 먼저 등록해 주세요.', // 빈 결과(§7.6)
      error: '목록을 불러오지 못했어요. 서버 연결을 확인하고 다시 시도해 주세요.', // 조회 실패(§7.6)
      // 참조 메타(refUrl/refEntity) 미설정 — 무엇을 채워야 하는지 안내(死박스 금지·§7.6)
      notConfigured: '참조 대상이 설정되지 않았어요. 컬럼에 참조 엔티티(또는 URL)를 지정해 주세요.',
    },

    // 캐시 초기화(cache-clear 버튼) — DB 직접 변경을 화면에 반영
    cacheCleared: '캐시를 비웠어요. 최신 데이터로 다시 불러왔어요.',
    cacheClearFailed: '캐시를 비우지 못했어요. 백엔드 연결을 확인하고 다시 시도해 주세요.',

    // 헤더 드래그 컬럼 재정렬(gridRank 영속) 결과
    reorderHint: '드래그해서 열 순서 바꾸기', // 헤더 grip 단서 툴팁(title)
    reorderSaved: '컬럼 순서를 저장했어요.',
    reorderFailed: '컬럼 순서를 저장하지 못해 원래 순서로 되돌렸어요. 백엔드 확인 후 다시 드래그해 주세요.',

    // 셀 범위 선택·클립보드(모든 그리드 공통 — 복사는 전부, 붙여넣기는 편집 그리드만)
    clipboard: {
      copied: (cells: number) => `${cells}개 셀을 복사했어요. 엑셀·시트에 붙여넣을 수 있어요.`,
      cut: (cells: number) => `${cells}개 셀을 잘라냈어요(복사 후 비움).`,
      cutFailed: '클립보드에 복사하지 못해 잘라내지 않았어요. 브라우저 권한을 확인하거나 다시 시도해 주세요.',
      pasted: (rows: number, cols: number, added: number) =>
        added > 0
          ? `${rows}행 × ${cols}열을 붙여넣었어요(행 ${added}개 추가).`
          : `${rows}행 × ${cols}열을 붙여넣었어요.`,
      pasteNoAdd: (skipped: number) =>
        `${skipped}행은 붙여넣지 못했어요. 이 탭은 행을 추가할 수 없어요 — 새 컬럼은 컬럼셋업에서 추가해 주세요.`,
      pasteMaxRows: (max: number, clipped: number) =>
        `한 번에 ${max}행까지 붙여넣어요. ${clipped}행이 잘렸어요.`,
      pasteTypeSkipped: (n: number) => `${n}개 셀은 그 칸 형식에 안 맞는 값(선택지에 없음 등)이라 건너뛰었어요.`,
      pasteLockedSkipped: (n: number) => `${n}개 셀은 잠긴 칸이라 건너뛰었어요.`,
    },

    // 메타 주도 컬럼별 검색 — 각 입력칸 라벨(무엇을 검색하는지 보임) + 폼 영역 액션
    search: {
      gteLabel: (term: string) => `${term} 이상`,
      lteLabel: (term: string) => `${term} 이하`,
      all: '전체', // 열거형(boolean·select) 검색의 "필터 없음" 선택지
      boolTrue: '예',
      boolFalse: '아니오',
      rangeMin: '이상', // range 류 2칸의 하한 placeholder
      rangeMax: '이하', // range 류 2칸의 상한 placeholder
      rangeMinAria: (term: string) => `${term} 최소값`, // range 하한 칸 접근명(단일 라벨이 없는 max 칸 대비)
      rangeMaxAria: (term: string) => `${term} 최대값`, // range 상한 칸 접근명(시각 라벨은 min 칸에만 연결됨)
      // range gte>lte → 무음 빈결과 대신 무엇이 왜·어떻게(§7.6). min/max 칸 아래 인라인.
      rangeOrderInvalid: '최소가 최대보다 커요 — 값을 바꿔 주세요.',
      // range 칸에 숫자가 아닌 값(NaN) → 무엇이 왜·어떻게(§7.6)
      rangeNotNumber: '숫자를 입력해 주세요.',
      datePlaceholder: '날짜 선택', // date 위젯 트리거의 미선택 안내(검색·편집 공통)
      // 동적 옵션 소스(ref_* 등) 미연결 검색칸 — 무엇이 왜 안 되는지(§7.6)
      pendingSource: '준비 중 — 이 칸의 선택지(데이터 소스)가 아직 연결 전이에요.',
      // 원격 옵션 소스 로드 3상태(§7.5) — 로딩·빈·에러(무엇이·왜·이제 뭘, §7.6)
      optionsLoading: '선택지를 불러오는 중…',
      optionsEmpty: '선택지가 아직 없어요 — 이 소스에 데이터(코드값·행)가 채워지면 여기 나와요.',
      optionsError: '선택지를 불러오지 못했어요. 백엔드 연결을 확인하고 다시 시도해 주세요.',
      optionsRetry: '다시 시도',
      apply: '조회', // 현재 검색 입력을 즉시 적용
      reset: '리셋', // 모든 검색 입력·URL 키 비움
      more: (n: number) => `더보기 (+${n})`, // 접힌 검색칸 펼치기
      less: '접기',
      // 듀얼먼스 기간 선택기(DateRangePicker) — 트리거·프리셋·푸터 문구(시안 §4.5)
      dateRange: {
        trigger: '기간 선택', // 미선택 트리거 안내
        from: '이상', // 시작일 미선택 시 트리거 좌측 placeholder
        to: '이하', // 종료일 미선택 시 트리거 우측 placeholder
        cancel: '취소', // 팝오버 푸터 — 선택 버리고 닫기
        confirm: '적용', // 팝오버 푸터 — 선택 범위 확정
        dayCount: (n: number) => `${n}일`, // 푸터 선택 일수 칩
        presets: {
          custom: '사용자 지정', // 직접 달력에서 고르는 기본 상태
          today: '오늘',
          yesterday: '어제',
          last7: '최근 7일',
          last30: '최근 30일',
          thisMonth: '이번 달',
          lastMonth: '지난 달',
          thisYear: '올해',
        },
      },
    },
    // 서버 액션(custom 버튼 — logic 키 디스패치) 결과 안내(§7.6)
    serverAction: {
      needLogic: '이 버튼은 로직 키가 비어 있어요. 메뉴 관리의 버튼셋업에서 로직 키(서버 액션 키)를 설정해 주세요.',
      done: (text: string) => `‘${text}’ 동작을 실행했어요.`,
      failed: '동작을 실행하지 못했어요. 서버 연결과 액션 핸들러 등록을 확인하고 다시 시도해 주세요.',
    },
    // 상태 토글 버튼(toggle-action 필드타입) — 셀 값(boolean)이 곧 상태. false=▶실행 가능·true=■중지 가능.
    toggleAction: {
      start: '실행', // 비활성 행 — 누르면 활성화(스케줄 시작)
      stop: '중지', // 활성 행 — 누르면 비활성화(스케줄 정지)
      notRegistered: '동작이 등록되지 않았어요',
    },
    // 검색 조건과 일치하는 행이 없을 때(데이터 자체가 없는 빈 결과와 구분)
    noMatch: {
      title: '검색 결과가 없어요',
      body: '다른 조건으로 다시 검색해 보세요.',
    },
  },
  // 엔티티 self-hosting — [엔티티 생성/적용]·[화면 동기화] 버튼(/settings/entities)
  entity: {
    pickRow: '먼저 대상 엔티티 행을 클릭해 선택해 주세요.',
    needSavedRow: '저장되지 않은 새 행이에요. [저장]으로 엔티티를 먼저 저장해 주세요.',
    applied: (n: number) => `스키마를 적용했어요 (SQL ${n}문).`,
    applyFailed: '스키마 적용에 실패했어요. 백엔드 연결을 확인하고 다시 시도해 주세요.',
    // 파괴적 변경 확인 다이얼로그 — 본문(원인)은 서버 guidance 단일 출처, 요약·SQL 은 summary/plan
    confirmTitle: '스키마 변경 확인',
    confirmBody: '이 변경을 적용할까요?', // 서버 guidance 가 없을 때의 폴백 한 줄
    confirmRun: '실행',
    synced: (path: string, columns: number) =>
      columns > 0 ? `화면을 동기화했어요 — ${path} (컬럼 ${columns}개 반영)` : `이미 최신이에요 — ${path}`,
    syncFailed: '화면 동기화에 실패했어요. 백엔드 연결을 확인하고 다시 시도해 주세요.',
  },
  // 셸 내비게이션(브레드크럼·사이드바 토글)
  nav: {
    home: '홈',
    collapse: '사이드바 접기',
    expand: '사이드바 펼치기',
    toggle: '사이드바 토글', // 헤더 햄버거 버튼 접근명(접기/펼치기·모바일 드로어)
    pin: '사이드바 고정', // hover 펼침을 끄고 항상 펼침 고정으로
    unpin: '사이드바 고정 해제', // hover 시에만 펼치고 평소엔 접힘
    breadcrumb: '브레드크럼', // 현재 위치 경로 nav 의 접근명(스크린리더가 영역 성격을 알게)
    openMenu: '메뉴 열기', // 모바일 햄버거 버튼 접근명(아이콘만 보임)
    // 메뉴를 못 받았을 때(백엔드 미실행 등) — 침묵하지 않고 원인을 짚는다
    empty: '메뉴를 불러오지 못했어요',
  },
  // 화면 엔진 실패 안내(§7.6 — 무슨 일·왜·이제 뭘)
  screen: {
    // 메타에 데이터 출처(resource_url)가 없음
    noResource: {
      title: '이 화면을 그릴 수 없어요',
      body: '화면 메타에 데이터 출처(resource_url)가 없어요. 메뉴 설정을 확인해 주세요.',
    },
    // template 이 비어 있음(SCREEN 인데 화면 형식 미지정 = 메타 오설정)
    unknownTemplate: {
      title: '화면 형식이 지정되지 않았어요',
      body: (template: string | null) =>
        `화면 형식(template)이 '${template ?? '없음'}' 이에요. 메뉴 설정에서 grid 또는 화면 파일 경로를 지정해 주세요.`,
    },
    // template 이 web/screens/ 상대경로인데 그 파일이 없거나(맵 미수록)·경로가 잘못됨
    screenFileNotFound: {
      title: '화면 파일을 찾을 수 없어요',
      body: (template: string) =>
        `'${template}' 화면 파일이 없어요. web/screens/${template}.tsx 를 추가하거나, 메뉴 설정에서 경로를 고쳐 주세요.`,
    },
  },
  // 메뉴 관리 빌더(/settings/menus) — 메타를 브라우저에서 편집하는 손수 코딩 화면(§7.1 라벨 단일 출처)
  builder: {
    title: '메뉴 관리',
    // 목록(트리 grid) 뷰 — 컬럼 헤더·검색폼·작업 버튼·빈 상태(§7.6)
    list: {
      addMenu: '메뉴 추가',
      newTitle: '새 메뉴',
      loading: '메뉴를 불러오는 중…', // 트리 grid 초기 로딩(시드/조회 대기)
      close: '닫기', // 상세 전체화면 좌상단 X 라벨·툴팁(Escape 와 동일)
      // 트리 grid 컬럼 헤더(ANYWARE 매핑)
      columns: {
        menu: '메뉴',
        name: '메뉴명칭',
        icon: '아이콘',
        path: 'Routing',
        template: '컴포넌트',
        rank: '정렬순서',
        visible: '상태',
        actions: '작업',
      },
      // 작업 cell-action 버튼 문구(셀 값=메뉴 id)
      actionEdit: '컬럼 셋업',
      actionDelete: '삭제',
      // 상태 배지 값(visible → 사용/숨김)
      visibleYes: '사용',
      visibleNo: '숨김',
      // 검색폼 위젯 라벨·상태 선택지(표준 GridChrome SearchFilters 로 렌더 — 조회·리셋·전체 문구는 grid.search 공용)
      search: {
        name: '메뉴 이름',
        status: '상태',
        statusVisible: '사용',
        statusHidden: '숨김',
      },
      // 비어있음 — 시드 전 / 검색 결과 0 을 구분(빈 결과 ≠ 에러)
      empty: { title: '아직 메뉴가 없어요', body: '‘메뉴 추가’로 첫 메뉴를 만들어 보세요.' },
      searchEmpty: { title: '검색 결과가 없어요', body: '다른 이름·상태로 다시 검색해 주세요.' },
      // 행 [삭제] cell-action 확인 다이얼로그(§7.6)
      confirmDelete: {
        title: '이 메뉴를 삭제할까요?',
        body: (label: string) => `‘${label}’ 메뉴를 삭제하면 사이드바와 화면에서 바로 사라져요. 되돌릴 수 없어요.`,
      },
    },
    // 트리 목록을 불러오지 못했을 때(§7.6) — 무엇이 왜·재시도
    treeError: '메뉴를 불러오지 못했어요. 백엔드가 켜져 있는지 확인하고 다시 시도해 주세요.',
    // 편집 탭 — 메뉴 자체 / 컬럼셋업(마스터) / 조회셋업·그리드셋업(파생) / 버튼셋업
    tabs: {
      menu: '메뉴',
      columns: '컬럼셋업',
      search: '조회셋업',
      grid: '그리드셋업',
      buttons: '버튼셋업',
      details: '상세',
    },
    // 인라인 편집 그리드 공통 문구(컬럼·버튼 셋업 그리드가 함께 쓴다)
    grid: {
      add: '행 추가',
      duplicate: '복제',
      delete: '삭제',
      save: '저장',
      selectAll: '전체 선택',
      selectRow: '행 선택',
      dragRow: '드래그해서 순서 바꾸기', // 행 드래그 핸들(⠿) 라벨·툴팁
      expandRow: '하위 펼치기', // 트리 그리드 expand 토글(▶) 라벨
      collapseRow: '하위 접기', // 트리 그리드 collapse 토글(▼) 라벨
      colHeader: '컬럼', // 파생 탭에서 어떤 컬럼인지 보이는(잠금) 셀 헤더
      lockedCell: '저장된 행의 키는 바꿀 수 없어요.', // 잠금 셀 툴팁(편집 진입 안 되는 이유)
      changes: (n: number) => `변경 ${n}건`, // 툴바 저장 옆 미저장 변경 행 수
      unsavedLeave: '저장 안 한 변경이 사라져요. 계속할까요?', // dirty 드래프트 상태에서 탭·메뉴 이탈 confirm
      // dirty 드래프트 상태에서 탭·메뉴 이동 시 뜨는 커스텀 이탈 확인 다이얼로그(네이티브 confirm 대체)
      unsavedDialog: {
        title: '저장하지 않은 변경이 있어요',
        body: '지금 이동하면 편집한 내용이 사라져요. 저장하려면 머무른 뒤 저장 버튼을 눌러 주세요.',
        leave: '저장 안 하고 이동',
        stay: '머무르기',
      },
      toast: {
        invalid: '입력을 확인해 주세요. 빨간 칸을 고치면 저장할 수 있어요.',
        saved: '저장했어요. 화면에 바로 반영돼요.',
        savedPartial: (ok: number, fail: number) =>
          `${ok}건 저장 · ${fail}건 실패. 실패한 항목을 다시 시도해 주세요.`,
        failed: '저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
      },
    },
    // 컬럼·버튼 탭이 의미 없는 상태 안내(깡통 대신 무엇이 왜 비었는지·다음 행동, §7.6)
    needScreen: {
      title: '화면(SCREEN)에서만 설정해요',
      body: '그룹(MENU)은 컬럼·버튼이 없어요. 표를 그리는 화면(SCREEN) 메뉴를 골라 주세요.',
    },
    needSaved: {
      title: '먼저 메뉴를 저장해 주세요',
      body: '메뉴를 만든 뒤에 컬럼·버튼을 추가할 수 있어요. ‘메뉴’ 탭에서 저장해 주세요.',
    },
    // 폼 필드 라벨
    fields: {
      name: '이름(영문 키)',
      nameHint: '용어·식별 키로 쓰는 안정적 이름. 만든 뒤에는 바꾸지 않아요.',
      label: '표시 라벨(한국어)',
      labelHint: '사이드바·헤더에 보이는 이름.',
      labelPlaceholder: '브랜드 랭킹', // 표시 라벨 입력칸 예시값(placeholder)
      path: '경로(URL)',
      pathHint: '/ 로 시작하는 주소. 사이드바 링크이자 화면 조회 키예요.',
      menuType: '종류',
      menuTypeMenu: '그룹(MENU)',
      menuTypeScreen: '화면(SCREEN)',
      parent: '상위 메뉴',
      parentNone: '(없음 · 최상위)',
      rank: '정렬 순서',
      icon: '아이콘',
      visible: '사이드바에 보이기',
      screenKind: '화면 종류',
      screenBuiltin: '내장 템플릿',
      screenCustom: '커스텀 화면 파일',
      builtinTemplate: '템플릿',
      customTemplate: 'web/screens 상대경로',
      customTemplateHint: '예: dashboard/overview (web/screens/dashboard/overview.tsx)',
      resourceUrl: '데이터 출처(resource_url)',
      resourceUrlHint: '리스트 계약 API 경로. 비우면 데이터 없는 화면이에요.',
      gridSaveUrl: '저장 API(grid_save_url)',
      gridSaveUrlHint: 'bulk 저장 계약 API 경로. 비우면 편집이 저장 안 되는(휘발) 화면이에요.',
      idField: '행 식별 필드',
      pageSize: '페이지 크기',
      fixedColumns: '고정 컬럼 수(fixed_columns)',
      fixedColumnsHint: '그리드 좌측에서 이 수만큼 컬럼을 틀고정해요(엑셀 틀고정). 0=고정 없음.',
    },
    // 액션 버튼
    actions: {
      create: '만들기',
      save: '저장',
      edit: '편집',
      delete: '삭제',
      confirmDelete: '정말 삭제할까요?',
      confirmYes: '삭제',
      confirmNo: '취소',
    },
    // 검증 메시지(§7.6 — 무엇이 왜 틀렸나, 칸 옆)
    errors: {
      nameRequired: '이름을 입력해 주세요.',
      namePattern: '영문으로 시작하고 영문·숫자·_ 만 쓸 수 있어요.',
      labelRequired: '표시 라벨을 입력해 주세요.',
      pathRequired: '경로를 입력해 주세요.',
      pathPattern: '/ 로 시작하는 경로를 입력해 주세요(예: /brands).',
      pathDuplicate: '이미 쓰는 경로예요. 다른 경로를 입력해 주세요.',
      templateRequired: '화면(SCREEN)은 화면 종류를 지정해야 해요(내장 템플릿 또는 커스텀 경로).',
      customTemplatePattern: '영숫자·/·_·- 만 쓸 수 있어요(.. 금지). 예: dashboard/overview',
    },
    // 저장 결과 토스트
    toast: {
      created: (label: string) => `‘${label}’ 메뉴를 만들었어요.`,
      updated: (label: string) => `‘${label}’ 메뉴를 저장했어요.`,
      deleted: '메뉴를 삭제했어요.',
      failed: '저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
    },
    // 컬럼셋업 탭(menu_columns CRUD) — 저장하면 그 화면 그리드에 즉시 반영
    columns: {
      add: '컬럼 추가',
      listTitle: '컬럼',
      loading: '컬럼을 불러오는 중…',
      error: '컬럼을 불러오지 못했어요. 백엔드가 켜져 있는지 확인하고 다시 시도해 주세요.',
      empty: '아직 컬럼이 없어요. ‘컬럼 추가’로 첫 컬럼을 만들어 보세요.',
      // 편집 그리드의 in-grid 빈 상태(§7.6 — 무엇이 왜·다음 행동)
      masterEmpty: { title: '아직 컬럼이 없어요', body: '‘행 추가’로 첫 컬럼을 만들어 보세요.' },
      searchEmpty: {
        title: '검색에 쓸 컬럼이 없어요',
        body: '컬럼셋업에서 컬럼의 ‘검색 순위’를 1 이상으로 정하면 여기 나와요.',
      },
      gridEmpty: {
        title: '그리드에 보일 컬럼이 없어요',
        body: '컬럼셋업에서 컬럼의 ‘그리드 순위’를 1 이상으로 정하면 여기 나와요.',
      },
      moveUp: '위로',
      moveDown: '아래로',
      hidden: '숨김', // gridRank 가 없어 그리드에 안 보이는 컬럼 배지
      // 폼 섹션 제목(검색·그리드 설정을 별도 탭 대신 여기 접어 넣음)
      sections: { basic: '기본', grid: '그리드', search: '검색' },
      // 검색 위젯·연산자는 선언일 뿐 실제 허용은 백엔드가 권위라는 안내
      searchNote: '실제 허용 연산자·검색 가능 필드는 백엔드가 결정해요. 여기선 검색 위젯과 URL 키만 선언해요.',
      fields: {
        name: '이름(영문 키)',
        nameHint: '데이터 필드명. 만든 뒤에는 바꾸지 않아요.',
        term: '용어 키',
        termHint: '라벨을 찾을 용어 키(예: label.price). 비우면 label.{이름} — 문구는 용어 관리에서 고쳐요.',
        description: '설명',
        descriptionHint: '이 컬럼/조회가 무엇인지 한 줄로. 화면에서 헤더 도움말 툴팁·검색 라벨 힌트로 보여요.',
        colType: '값 종류',
        rank: '순위',
        rankHint: '컬럼 정의 자체 순서(컬럼셋업 행 순서). 검색·그리드 순서와 독립이에요.',
        gridRank: '그리드 순서',
        gridRankHint: '0이면 그리드에서 빼요.',
        gridAlign: '정렬',
        alignNone: '(기본)',
        gridWidth: '너비(px)',
        gridWidthHint: '비우면 자동.',
        gridFormat: '표시 형식',
        gridFormatHint: '예: number(천단위 구분).',
        gridEditor: '편집 위젯',
        gridEditorHint: 'text·number·date·datetime·textarea·select·key=편집, readonly·badge/link/image/tag=표시 전용.',
        gridEditorNone: '(기본=텍스트)',
        refName: '선택지 세트',
        refNameHint: '선택지 출처 — 바인딩 종류에 따라 정적 세트/공통코드 그룹. 어떤 위젯이든 바인딩할 수 있어요.',
        refNameNone: '(없음)',
        refEntity: '참조 엔티티',
        refEntityHint: 'lookup 위젯이 띄울 대상 엔티티명(예: sample_category). 비우면 lookup 비활성. 엔티티 화면이면 엔티티 컬럼에도 같이 반영돼요.',
        refValueField: '참조 값 필드',
        refValueFieldHint: '선택 시 셀에 들어갈 참조측 컬럼. 비우면 대상 엔티티 id.',
        refDisplayField: '참조 표시 필드',
        refDisplayFieldHint: '셀·팝업에 보일 사람이 읽는 참조측 컬럼. 비우면 값 필드와 같아요.',
        refFieldMap: '채움 매핑',
        refFieldMapHint: 'lookup 선택 시 다중 채움 명시 매핑. JSON `{"현재컬럼":"팝업필드"}`. 비우면 동명 컬럼만 자동으로 채워져요.',
        sortRank: '정렬 순위',
        sortRankHint: '가장 작은 순위 1개가 화면 기본 정렬이 돼요(숨김 컬럼도 가능). 비우면 기본 정렬 없음.',
        reverseSort: '기본 내림차순',
        searchRank: '검색 순서',
        searchRankHint: '0이면 검색에서 빼요.',
        searchEditor: '검색 위젯',
        searchEditorNone: '(검색 안 함)',
        // searchRank>0 인데 위젯이 없거나 미등록이라 검색폼에 실제로 안 나오는 행의 인라인 경고(§7.6)
        searchEditorHidden: '이 컬럼은 검색폼에 안 나와요 — 검색 위젯을 목록에서 골라 주세요.',
        // 위젯은 있으나 바인딩(선택지 세트)이 없거나 미등록이라 검색폼에서 "준비 중"으로 뜨는 행의 인라인 경고(§7.6)
        searchEditorOptionSetMissing: '이 위젯의 선택지 세트가 없어요 — ‘선택지 세트’ 칸에서 골라 주세요.',
        searchOper: '검색 연산자',
        searchOperHint: '예: like · gte · eq.',
      },
      errors: {
        nameRequired: '이름을 입력해 주세요.',
        namePattern: '영문으로 시작하고 영문·숫자·_ 만 쓸 수 있어요.',
        nameDuplicate: '이 화면에 이미 같은 이름의 컬럼이 있어요.',
        termKeyPattern: 'menu./label./button. 으로 시작하는 키 형식이어야 해요(예: label.price). 비우면 자동 파생돼요.',
        intInvalid: '숫자만 입력해 주세요.',
        rankNegative: '순서는 0 이상이어야 해요. 0=숨김, 1부터 표시 순서예요.',
        rankDuplicate: (rank: number) => `순서 ${rank} 이 중복됐어요. 컬럼마다 다른 순서를 주세요(0/빈칸=숨김은 여러 개 가능).`,
        refFieldMapInvalid: '`{"현재컬럼":"팝업필드"}` 형식의 JSON 이어야 해요(값은 문자열). 비우면 동명 자동만.',
      },
      confirmDelete: '이 컬럼을 삭제할까요?',
      toast: {
        created: (term: string) => `‘${term}’ 컬럼을 추가했어요.`,
        updated: (term: string) => `‘${term}’ 컬럼을 저장했어요.`,
        deleted: '컬럼을 삭제했어요.',
        moved: '컬럼 순서를 바꿨어요.',
        failed: '저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
      },
    },
    // 버튼설정 탭(menu_buttons CRUD) — 저장하면 그 화면 액션바에 즉시 반영
    buttons: {
      add: '버튼 추가',
      listTitle: '버튼',
      loading: '버튼을 불러오는 중…',
      error: '버튼을 불러오지 못했어요. 백엔드가 켜져 있는지 확인하고 다시 시도해 주세요.',
      empty: '아직 버튼이 없어요. ‘버튼 추가’로 첫 버튼을 만들어 보세요.',
      // 편집 그리드 in-grid 빈 상태
      emptyState: { title: '아직 버튼이 없어요', body: '‘행 추가’로 첫 버튼을 만들어 보세요.' },
      fields: {
        name: '이름(영문 키)',
        nameHint: '화면 내 식별 키. 만든 뒤에는 바꾸지 않아요.',
        term: '용어 키',
        termHint: '문구를 찾을 용어 키(예: button.save). 비우면 button.{이름} — 문구는 용어 관리에서 고쳐요.',
        action: '동작',
        actionHint: '동작이 연결된 종류만 보여요(눌러도 안 되는 버튼 방지).',
        position: '위치(4분면)',
        positionHint: '그리드 묶음 기준 상/하 × 좌/우. 같은 위치는 순서값 순.',
        style: '스타일',
        icon: '아이콘',
        rank: '정렬 순서',
        // 자식(상세) 버튼 전용 — 커스텀 동작 키(소비는 엔진 확장에서)
        logic: '로직 키',
        logicHint: '커스텀 동작 식별 키. 비우면 없음.',
      },
      errors: {
        nameRequired: '이름을 입력해 주세요.',
        namePattern: '영문으로 시작하고 영문·숫자·_ 만 쓸 수 있어요.',
        nameDuplicate: '이 화면에 이미 같은 이름의 버튼이 있어요.',
      },
      confirmDelete: '이 버튼을 삭제할까요?',
      toast: {
        created: (text: string) => `‘${text}’ 버튼을 추가했어요.`,
        updated: (text: string) => `‘${text}’ 버튼을 저장했어요.`,
        deleted: '버튼을 삭제했어요.',
        failed: '저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
      },
    },
    // 상세 탭(menu_details CRUD + 자식 컬럼/버튼 셋업) — master-detail 화면을 메타로 정의
    details: {
      loading: '상세 섹션을 불러오는 중…',
      error: '상세 섹션을 불러오지 못했어요. 백엔드가 켜져 있는지 확인하고 다시 시도해 주세요.',
      emptyState: {
        title: '아직 상세 섹션이 없어요',
        body: '‘행 추가’로 첫 상세 섹션을 만들면 이 화면이 master-detail 로 동작해요.',
      },
      // 배치(detail_layout) 선택 — menus.detail_layout 즉시 저장
      layout: '배치',
      layoutHint: '마스터와 상세 그리드를 어느 방향으로 나눌지 정해요(VIEW_LAYOUT 공통코드).',
      layoutNone: '(상하 기본)',
      layoutSaved: '배치를 저장했어요.',
      layoutFailed: '배치를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
      // 분리 비율(menus.split_ratio) — 마스터 영역 백분율, 즉시 저장
      splitRatio: '분리 비율',
      splitRatioHint: '마스터 영역이 차지할 비율(%)이에요. 1~99·비우면 기본 5:5. 상세는 나머지를 동률로 나눠요.',
      splitRatioSaved: '분리 비율을 저장했어요.',
      splitRatioFailed: '분리 비율을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
      splitRatioInvalid: '1~99 사이 숫자를 입력해 주세요.',
      // 자식 컬럼/버튼 셋업 대상 섹션 선택
      pickSection: '셋업할 상세 섹션',
      pickSectionNone: '(섹션을 선택하세요)',
      pickSectionHint: '저장된 섹션을 고르면 아래에서 자식 컬럼·버튼을 셋업할 수 있어요.',
      // 자식 셋업 서브탭 — 상위 셋업 탭과 4탭 동형(컬럼/조회/그리드/버튼)
      subTabs: { columns: '자식 컬럼셋업', search: '자식 조회셋업', grid: '자식 그리드셋업', buttons: '자식 버튼셋업' },
      fields: {
        name: '이름(영문 키)',
        nameHint: '섹션 식별 키. 만든 뒤에는 바꾸지 않아요.',
        searchUrl: '조회 URL',
        searchUrlHint: '마스터 행 값이 :id 자리에 들어가요. 예: /common-codes/:id',
        masterField: '마스터 키 필드',
        masterFieldHint: '비우면 화면의 행 식별 필드(idField)를 써요.',
        saveUrl: '저장 URL',
        saveUrlHint: '비우면 자식 편집이 저장 없이 휘발돼요.',
        dataProp: '데이터 속성',
        dataPropHint: '응답에서 행 배열이 든 속성명. 비우면 items 를 봐요.',
        refType: '바인딩 종류',
        refTypeNone: '(없음)',
        refTypeOptionSet: '선택지 세트(OptionSet)',
        refTypeCommonCode: '공통코드(CommonCode)',
      },
      errors: {
        nameRequired: '이름을 입력해 주세요.',
        namePattern: '영문으로 시작하고 영문·숫자·_ 만 쓸 수 있어요.',
        nameDuplicate: '이 화면에 이미 같은 이름의 섹션이 있어요.',
      },
    },
  },
  // 빈 결과는 에러가 아니다 — 화면을 가정하지 않는 중립 톤(어떤 그리드든 공용)
  empty: {
    title: '표시할 데이터가 없어요',
    body: '아직 등록된 데이터가 없어요. 데이터가 추가되면 이곳에 표시돼요.',
  },
  // master-detail 자식 그리드(상세 섹션) — 3상태·골격 불변(빈/에러도 그리드 틀은 유지, 본문만 안내)
  detail: {
    // 마스터 행을 아직 안 골랐을 때(자식 조회 전 — 빈 결과·에러와 구분되는 안내 상태)
    pickRow: {
      title: '위 목록에서 행을 선택하세요',
      body: '행을 선택하면 그 행의 상세 데이터가 여기에 표시돼요.',
    },
    // 선택한 마스터 행에 자식 데이터가 0건(정상 빈 결과)
    empty: {
      title: '상세 데이터가 없어요',
      body: '선택한 행에 등록된 상세 데이터가 아직 없어요.',
    },
    // 자식 조회 실패(연결·서버 오류) — 본문 안내 + 재시도(§7.6)
    error: {
      title: '상세 데이터를 불러오지 못했어요',
      body: '서버 연결을 확인하고 다시 시도해 주세요.',
    },
    // 상세 섹션 메타에 조회 주소(search_url)가 없음(메타 오설정)
    noSearchUrl: {
      title: '상세 조회 주소가 없어요',
      body: '메뉴 관리의 상세 탭에서 이 섹션의 조회 URL(search_url)을 지정해 주세요.',
    },
    loading: '상세 데이터를 불러오는 중…',
  },
  // 에러는 의미색(위험) + 복구 행동(백엔드 확인·재시도)
  error: {
    title: '서버에 연결하지 못했어요',
    body: '백엔드(API 서버)가 켜져 있는지 확인하고 다시 시도해 주세요.',
    retry: '다시 시도',
    retrying: '다시 불러오는 중…',
    // 전역 경계용 중립 안내 — 원인을 서버 연결로 단정하지 않는다(fetch 외 예외도 올라옴, §7.6)
    global: {
      title: '문제가 생겼어요',
      body: '예기치 못한 오류로 이 화면을 보여주지 못했어요. 다시 시도하거나, 계속되면 잠시 후 다시 들어와 주세요.',
    },
  },
  // 없는 경로(404)
  notFound: {
    title: '페이지를 찾을 수 없어요',
    body: '주소가 바뀌었거나 삭제된 화면일 수 있어요.',
    home: '홈으로 돌아가기',
  },
  // 로그인 화면(/login 공개 라우트) — 아이디/비밀번호 로컬 로그인(§7.6 실패 3요소)
  login: {
    title: '로그인',
    subtitle: '계정으로 로그인해 주세요.',
    loginId: '아이디',
    loginIdPlaceholder: '아이디',
    password: '비밀번호',
    passwordPlaceholder: '비밀번호',
    submit: '로그인',
    submitting: '로그인 중…', // 제출 라운드트립 중 버튼 라벨(스피너+비활성)
    // 실패 안내(§7.6 — 무슨 일·왜·이제 뭘). locked 는 서버가 남은 시간을 담아 보내면 그 문구를 우선한다.
    errors: {
      required: '아이디와 비밀번호를 모두 입력해 주세요.',
      invalid: '아이디 또는 비밀번호가 올바르지 않아요. 다시 확인해 주세요.',
      locked: '로그인 시도가 많아 계정이 잠겼어요. 잠시 후 다시 시도해 주세요.',
      network: '서버에 연결하지 못했어요. 백엔드가 켜져 있는지 확인하고 다시 시도해 주세요.',
    },
  },
  // 커맨드 팔레트(⌘K)
  command: {
    placeholder: '메뉴 검색…',
    empty: '결과가 없어요.',
    group: '바로가기',
    open: '검색',
    openAria: '메뉴 검색 열기', // 좁은 화면에서 라벨이 숨는 아이콘 버튼의 접근명
  },
  // 상단바 사용자 메뉴(인증 deferred — 데모 계정 표기)
  account: {
    label: '데모 계정',
    email: 'demo@local',
    logout: '로그아웃',
    menu: '사용자 메뉴', // 상단바 계정 드롭다운 트리거(계정 이름·역할 배지)의 접근명
    // 상단바에 상시 노출하는 역할 배지 — 계정 권한을 한눈에 보인다(super/admin/일반).
    role: {
      super: 'super',
      admin: 'admin',
      member: '일반',
    },
  },
  // 테마 설정 드로어(외관) 문구 — 색·모드·둥근 정도·글자 크기. 한 곳에서 일관된 톤.
  theme: {
    open: '테마 설정', // 상단바 진입 버튼의 접근명
    title: '테마 설정',
    description: '색·모드·둥근 정도·글자 크기를 바꿔요. 바뀐 설정은 이 브라우저에 저장돼요.',
    mode: '테마 모드',
    modeLight: '라이트',
    modeDark: '다크',
    modeAuto: '시스템',
    color: '테마 색',
    custom: '커스텀',
    radius: '둥근 정도',
    fontSize: '글자 크기',
    reset: '기본값으로',
  },
  // 셸 헤더 위젯 — 전체화면·테마 빠른 토글·알림 문구. 한 곳에서 일관된 톤.
  widget: {
    fullscreenEnter: '전체화면',
    fullscreenExit: '전체화면 해제',
    themeToggle: '테마 전환',
    notifications: '알림',
    notificationsEmpty: '읽을 알림이 없어요.',
    markAllRead: '모두 읽음',
    clearAll: '모두 지우기',
  },
  // 레이아웃 설정(테마 드로어 레이아웃 구획) — 셸 배치를 바꾸는 컨트롤 문구. 한 곳에서 일관된 톤.
  layout: {
    section: '레이아웃',
    mode: '레이아웃 모드',
    // 7 레이아웃 모드 라벨(LayoutMode 키와 1:1)
    modes: {
      'sidebar-nav': '사이드바',
      'header-nav': '헤더',
      'mixed-nav': '헤더+사이드바',
      'sidebar-mixed-nav': '2단 사이드바',
      'header-mixed-nav': '헤더 혼합',
      'full-content': '전체 화면',
    },
    headerMode: '헤더 동작',
    // 헤더 동작 라벨(HeaderMode 키와 1:1)
    headerModes: {
      fixed: '고정',
      static: '정적',
      auto: '자동 숨김',
      'auto-scroll': '스크롤 숨김',
    },
    contentWidth: '콘텐츠 폭',
    contentWide: '전폭',
    contentCompact: '고정폭',
    sidebar: '사이드바',
    sidebarExpandOnHover: 'hover 펼침 고정', // 켜면 항상 펼침, 끄면 hover 시에만 펼침
  },
  // 탭바(다중 탭) — 탭 컨텍스트 메뉴·툴바·접근명. 한 곳에서 일관된 톤.
  tabbar: {
    close: '닫기',
    pin: '고정',
    unpin: '고정 해제',
    maximize: '최대화',
    restore: '최대화 해제',
    reload: '새로고침',
    closeLeft: '왼쪽 탭 닫기',
    closeRight: '오른쪽 탭 닫기',
    closeOther: '다른 탭 닫기',
    closeAll: '모든 탭 닫기',
    more: '전체 탭',
    scrollLeft: '왼쪽으로 스크롤',
    scrollRight: '오른쪽으로 스크롤',
  },
  // B2B 멀티테넌트 운영 영역(super 콘솔·도메인 선택기·admin 관리) 문구 — 한 곳에서 일관된 톤.
  tenant: {
    switcher: '활성 도메인',
    switcherHint: '데이터를 볼 도메인을 고르세요',
    switching: '전환 중…',
    loading: '도메인 불러오는 중…',
    empty: '전환할 도메인이 없어요.',
    error: '도메인을 불러오지 못했어요. 다시 시도해 주세요.',
    retry: '다시 시도',
    switched: (name: string) => `'${name}' 도메인으로 전환했어요.`,
  },
} as const;
