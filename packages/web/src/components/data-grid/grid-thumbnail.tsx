'use client';

import * as React from 'react';
import { ImageOff } from 'lucide-react';
import { messages } from '@metaframe/web/lib/messages';
import { cn } from '@metaframe/web/lib/utils';

/**
 * 그리드 셀 썸네일(단일 출처) — image 필드타입의 표시, file 필드타입의 표시·편집 미리보기가 공유하는 작은
 * 이미지 한 벌. 표 마크업을 두 번 만들지 않게(§3.5) 한 곳에 둔다.
 *
 * 역할: 주어진 URL 의 이미지를 행에 맞는 작은 크기(40×40·radius·테두리)로 그린다. 이미지 로딩이 실패하면
 *  깨진 이미지 아이콘 대신 폴백 아이콘+안내(title)를 보인다(§7.6 침묵 금지).
 * 운영: onError 상태만 가지는 표현 컴포넌트. 클라이언트에서만 의미 있는 로딩 실패를 추적한다.
 */
export function GridThumbnail({
  src,
  alt = '',
  title,
  className,
}: {
  src: string; // 이미지 URL(file=/api/files/:id·image=원시 URL)
  alt?: string;
  title?: string; // 넘침·식별 툴팁(보통 파일명) — 폴백 시 안내 문구가 대신한다
  className?: string;
}): React.ReactNode {
  const [failed, setFailed] = React.useState(false);
  if (failed) {
    return (
      <span
        className={cn(
          'flex h-10 w-10 items-center justify-center rounded border bg-muted text-muted-foreground',
          className,
        )}
        title={title ? `${title} — ${messages.grid.upload.imageError}` : messages.grid.upload.imageError}
      >
        <ImageOff className="h-5 w-5" aria-hidden />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      title={title}
      onError={() => setFailed(true)}
      className={cn('h-10 w-10 rounded border object-cover', className)}
    />
  );
}
