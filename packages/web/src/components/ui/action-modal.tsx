'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@metaframe/web/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@metaframe/web/components/ui/dialog';

/**
 * 표준 액션 모달 셸 — 공용 Dialog 위에 "헤더(타이틀·보조문구·우측 슬롯) + 본문(로딩/에러/내용 3상태) + 푸터"
 * 세 섹션 레이아웃을 한 번 정의한 래퍼 컴포넌트. 화면마다 Dialog 조각을 직접 조립하던 중복을 없애고, 모든 액션
 * 모달(생성·편집·배정·권한)이 같은 모양·여백·애니로 뜨게 만드는 단일 출처다.
 *
 * 시각: 본체는 패딩 없는 세로 flex 컨테이너이고, 여백·구분선은 각 섹션이 소유한다 — 헤더(px-5 py-4 + 하단
 *       구분선)·본문(px-5 py-4 + 세로 스크롤)·푸터(px-5 py-3 + 상단 구분선·우측 정렬). 그래서 콘텐츠가
 *       모달 가장자리에 붙지 않고, 헤더/본문/푸터가 좌우 같은 px-5 선에 정렬된다.
 * 역할: 소비 화면이 데이터 페칭·제출 로직만 children/footer 로 넘기면, 모달의 시각 골격(중앙 카드·헤더 타이틀
 *       행·설명·닫기 X·푸터 정렬)은 이 컴포넌트가 통일해 그린다. 본문이 비동기면 status 로 로딩/에러를 셸이
 *       본문 섹션 안에서 대신 그려 3상태(§7.5)를 강제한다 — 빈 본문은 내용 영역(children)이 책임진다.
 * 운영: 열림/닫힘은 부모의 open·onOpenChange 로 제어한다(바깥 클릭·ESC 는 Dialog 가 보장). 폼 모달은 입력
 *       필드만 children 에 두고 제출/닫기 버튼은 footer 로 올린다 — footer 의 submit 버튼은 form 속성으로
 *       children 안 폼에 연결해 폼 밖에서도 제출되게 한다(예: form="account-create-form").
 *
 * 닫힘 가드: 기본은 Radix 가 바깥 클릭·포커스 이탈·ESC 로 닫는다. 모달 안에서 OS 창(파일 선택 등)을 띄우면
 *       포커스가 모달 밖으로 빠져 의도치 않게 닫힐 수 있다 — 소비 화면이 onFocusOutside/onInteractOutside/
 *       onPointerDownOutside 로 그 순간만 preventDefault 해 닫힘을 막을 수 있다(미전달=기본 동작 불변).
 */

/** 모달 너비 — vben dialog(약 520px=lg)를 기본으로, 내용량에 따라 단계 선택. */
const sizeClass = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
  wide: 'max-w-5xl',
} as const;

interface ActionModalProps {
  /** 열림 여부 — 부모가 소유. */
  open: boolean;
  /** 열림 상태 변경(바깥 클릭·ESC·닫기 X 포함) — 부모가 닫기/완료를 분기한다. */
  onOpenChange: (open: boolean) => void;
  /** 헤더 타이틀(행동을 말하는 문구). */
  title: React.ReactNode;
  /** 타이틀 옆 muted 보조문구 — 대상 이름 표기 등(예: "— 관리자"). */
  titleNote?: React.ReactNode;
  /** 타이틀 아래 한 줄 설명. */
  description?: React.ReactNode;
  /** 헤더 우측 슬롯 — 저장 상태 표시 등. */
  headerSlot?: React.ReactNode;
  /** 본문 상태 — ready 가 아니면 셸이 로딩/에러 메시지를 대신 그린다(기본 ready). */
  status?: 'loading' | 'error' | 'ready';
  /** 로딩/에러일 때 보일 문구(§7.6 단일 출처에서 주입). */
  statusText?: { loading: React.ReactNode; error: React.ReactNode };
  /** 푸터(우측 정렬) — 닫기·확인 버튼 등. 폼 모달은 비운다. */
  footer?: React.ReactNode;
  /** 너비 단계 — 기본 lg. */
  size?: keyof typeof sizeClass;
  /**
   * 닫힘 가드 패스스루 — Radix Dialog.Content 의 dismiss 이벤트를 그대로 소비 화면에 넘긴다.
   * 모달 안에서 OS 창(파일 선택 등)을 띄울 때 그 순간 preventDefault 해 의도치 않은 닫힘을 막는 용도.
   * 미전달이면 Radix 기본 동작(바깥 클릭·포커스 이탈로 닫힘)이 그대로다.
   */
  onFocusOutside?: React.ComponentProps<typeof DialogContent>['onFocusOutside'];
  onInteractOutside?: React.ComponentProps<typeof DialogContent>['onInteractOutside'];
  onPointerDownOutside?: React.ComponentProps<typeof DialogContent>['onPointerDownOutside'];
  /** 본문 내용. */
  children: React.ReactNode;
}

export function ActionModal({
  open,
  onOpenChange,
  title,
  titleNote,
  description,
  headerSlot,
  status = 'ready',
  statusText,
  footer,
  size = 'lg',
  onFocusOutside,
  onInteractOutside,
  onPointerDownOutside,
  children,
}: ActionModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn('flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0', sizeClass[size])}
        onFocusOutside={onFocusOutside}
        onInteractOutside={onInteractOutside}
        onPointerDownOutside={onPointerDownOutside}
      >
        {/* 헤더 섹션: 타이틀 행 + 설명. 하단 구분선으로 본문과 가른다. pr-8 로 우상단 닫기 X 자리를 비운다. */}
        <div className="flex flex-col gap-1.5 border-b border-border px-5 py-4">
          <div className="flex items-center justify-between gap-3 pr-8">
            <DialogTitle className="text-lg font-semibold">
              {title}
              {titleNote && <span className="ml-1 font-normal text-muted-foreground">{titleNote}</span>}
            </DialogTitle>
            {headerSlot}
          </div>
          {description && (
            <DialogDescription className="text-sm text-muted-foreground">{description}</DialogDescription>
          )}
        </div>

        {/* 본문 섹션: 넉넉한 패딩 + 세로 스크롤. 셸 max-h 안에서 헤더/푸터를 뺀 나머지를 차지하며 넘치면 스크롤. */}
        <div className="min-h-0 overflow-y-auto px-5 py-4">
          {status === 'loading' ? (
            <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              {statusText?.loading}
            </p>
          ) : status === 'error' ? (
            <p className="py-6 text-sm text-destructive">{statusText?.error}</p>
          ) : (
            children
          )}
        </div>

        {/* 푸터 섹션: footer 가 있을 때만. 상단 구분선 + 우측 정렬 버튼 행. */}
        {footer && (
          <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
