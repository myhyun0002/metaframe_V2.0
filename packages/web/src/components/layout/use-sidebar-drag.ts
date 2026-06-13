'use client';

import * as React from 'react';

/**
 * 사이드바 드래그 리사이즈 훅 — 우측 드래그 바를 잡고 끌어 사이드바 폭을 바꾸는 마우스 제스처.
 *
 * 역할: 셸 사이드바의 폭 조절을 담당한다. 드래그 시작 시 화면 전체에 투명 오버레이(z-9999)를 깔아
 * 본문 위 마우스 이벤트(텍스트 선택·iframe 가로채기)를 막고, 드래그 중에는 사이드바·드래그 바의 트랜지션을
 * 제거해 폭이 마우스를 곧장 따라오게 한다(잔상 없음). [min,max] 를 벗어나면 한계에서 멈추고 커서를
 * not-allowed 로 바꾼다. 마우스를 떼면 최종 폭(반올림)을 onDrag 로 넘겨 프리퍼런스에 반영한다.
 * 운영: 사이드바 컴포넌트가 드래그 바의 mousedown 에서 startDrag 를 호출한다. 언마운트 시 endDrag 로 정리.
 */

interface DragLimits {
  min: number;
  max: number;
}

interface DragElements {
  target: HTMLElement | null;
  dragBar: HTMLElement | null;
}

export function useSidebarDrag() {
  const draggingRef = React.useRef(false);
  const cleanupRef = React.useRef<(() => void) | null>(null);

  const endDrag = React.useCallback(() => {
    cleanupRef.current?.();
  }, []);

  const startDrag = React.useCallback(
    (
      e: React.MouseEvent | MouseEvent,
      limits: DragLimits,
      elements: DragElements,
      onDrag: (newWidth: number) => void,
    ) => {
      const { min, max } = limits;
      const { target, dragBar } = elements;
      if (draggingRef.current || !dragBar || !target) return;

      e.preventDefault();
      e.stopPropagation();
      draggingRef.current = true;

      const startX = e.clientX;
      const startWidth = target.getBoundingClientRect().width;
      const startLeft = dragBar.offsetLeft;

      dragBar.classList.add('bg-primary');
      dragBar.classList.remove('bg-primary/30');

      // 드래그 중에는 트랜지션을 끈다 — 폭이 마우스를 곧장 따라오게(끝나면 원복).
      const dragBarTransition = dragBar.style.transition;
      const targetTransition = target.style.transition;
      dragBar.style.transition = 'none';
      target.style.transition = 'none';

      // 본문 위 마우스 이벤트를 가로채는 투명 오버레이(드래그 동안만).
      const overlay = document.createElement('div');
      Object.assign(overlay.style, {
        position: 'fixed',
        inset: '0',
        zIndex: '9999',
        cursor: 'col-resize',
        userSelect: 'none',
        background: 'rgba(0,0,0,0)',
      });
      document.body.append(overlay);

      const onMouseMove = (moveEvent: MouseEvent) => {
        if (!draggingRef.current) return endDrag();
        const deltaX = moveEvent.clientX - startX;
        let width = startWidth + deltaX;
        const outOfBounds = width < min || width > max;
        if (width < min) width = min;
        if (width > max) width = max;
        // 드래그 바를 폭 변화만큼 이동시켜 마우스에 붙어 보이게.
        dragBar.style.left = `${startLeft + (width - startWidth)}px`;
        overlay.style.cursor = outOfBounds ? 'not-allowed' : 'col-resize';
        dragBar.classList.toggle('bg-primary/30', outOfBounds);
        dragBar.classList.toggle('bg-primary', !outOfBounds);
      };

      const onMouseUp = (upEvent: MouseEvent) => {
        if (!draggingRef.current) return endDrag();
        const deltaX = upEvent.clientX - startX;
        const newWidth = Math.min(max, Math.max(min, startWidth + deltaX));
        dragBar.classList.remove('bg-primary', 'bg-primary/30');
        try {
          onDrag(Math.round(newWidth));
        } finally {
          endDrag();
        }
      };

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);

      cleanupRef.current = () => {
        if (!cleanupRef.current) return;
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        dragBar.style.transition = dragBarTransition;
        dragBar.style.left = '';
        dragBar.classList.remove('bg-primary', 'bg-primary/30');
        target.style.transition = targetTransition;
        overlay.remove();
        draggingRef.current = false;
        cleanupRef.current = null;
      };
    },
    [endDrag],
  );

  // 언마운트 시 드래그가 진행 중이면 리스너·오버레이를 정리한다.
  React.useEffect(() => endDrag, [endDrag]);

  return { startDrag, endDrag };
}
