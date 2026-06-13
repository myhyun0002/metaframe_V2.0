'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@metaframe/web/components/ui/dialog';

/**
 * 표준 액션 모달 셸 — 공용 Dialog 위에 "헤더(타이틀·보조문구·우측 슬롯) + 본문(로딩/에러/내용 3상태) + 푸터"
 * 레이아웃을 한 번 정의한 래퍼 컴포넌트. 화면마다 Dialog 조각을 직접 조립하던 중복을 없애고, 모든 액션
 * 모달(생성·편집·배정·권한)이 같은 모양·여백·애니로 뜨게 만드는 단일 출처다.
 *
 * 역할: 소비 화면이 데이터 페칭·제출 로직만 children/footer 로 넘기면, 모달의 시각 골격(중앙 카드·헤더 타이틀
 *       행·설명·닫기 X·푸터 정렬)은 이 컴포넌트가 통일해 그린다. 본문이 비동기면 status 로 로딩/에러를 셸이
 *       대신 그려 3상태(§7.5)를 강제한다 — 빈 본문은 내용 영역(children)이 책임진다.
 * 운영: 열림/닫힘은 부모의 open·onOpenChange 로 제어한다(바깥 클릭·ESC 는 Dialog 가 보장). 폼 모달은 submit
 *       버튼을 form 안에 둬야 하므로 footer 를 비우고 children 에 폼 전체(필드+버튼)를 담는다. 닫기만 있는
 *       배정·권한 모달은 footer 에 버튼을 넘긴다.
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
  children,
}: ActionModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={sizeClass[size]}>
        {/* 헤더: 타이틀 행(좌) + 우측 슬롯. pr-6 으로 닫기 X 자리를 비운다. */}
        <div className="flex items-center justify-between gap-3 pr-6">
          <DialogTitle>
            {title}
            {titleNote && <span className="ml-1 text-muted-foreground">{titleNote}</span>}
          </DialogTitle>
          {headerSlot}
        </div>
        {description && <DialogDescription>{description}</DialogDescription>}

        {/* 비동기 본문은 셸이 로딩/에러를 대신 그린다 — ready 면 화면이 넘긴 내용을 그대로 보인다. */}
        {status === 'loading' ? (
          <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {statusText?.loading}
          </p>
        ) : status === 'error' ? (
          <p className="py-6 text-sm text-destructive">{statusText?.error}</p>
        ) : (
          children
        )}

        {footer && <div className="flex justify-end gap-2 pt-2">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}
