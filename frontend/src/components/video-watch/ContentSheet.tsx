import { useRef, useState, type PointerEvent, type ReactNode, type Ref } from 'react';

type ContentSheetProps = {
  children: ReactNode;
  className?: string;
  closeButtonRef?: Ref<HTMLButtonElement>;
  id: string;
  labelledBy: string;
  onClose: () => void;
  open: boolean;
  title: ReactNode;
};

export const ContentSheet = ({
  children,
  className = '',
  closeButtonRef,
  id,
  labelledBy,
  onClose,
  open,
  title,
}: ContentSheetProps) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef({ time: 0, y: 0 });
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const startDrag = (event: PointerEvent<HTMLSpanElement>) => {
    dragStartRef.current = { time: performance.now(), y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragOffset(0);
    setIsDragging(true);
  };

  const moveDrag = (event: PointerEvent<HTMLSpanElement>) => {
    if (!isDragging) return;
    setDragOffset(Math.max(0, event.clientY - dragStartRef.current.y));
  };

  const resetDrag = () => {
    setIsDragging(false);
    setDragOffset(0);
  };

  const finishDrag = (event: PointerEvent<HTMLSpanElement>) => {
    if (!isDragging) return;
    const elapsed = Math.max(1, performance.now() - dragStartRef.current.time);
    const velocity = dragOffset / elapsed;
    const threshold = Math.min(140, Math.max(80, (sheetRef.current?.offsetHeight ?? 400) * 0.22));

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (dragOffset >= threshold || (dragOffset > 32 && velocity > 0.65)) onClose();
    resetDrag();
  };

  return (
    <div
      className={`video-content-sheet${className ? ` ${className}` : ''}${open ? ' is-open' : ''}${isDragging ? ' is-dragging' : ''}`}
      id={id}
      ref={sheetRef}
      role={open ? 'dialog' : undefined}
      aria-modal={open || undefined}
      aria-labelledby={labelledBy}
      style={isDragging ? { transform: `translateY(${dragOffset}px)` } : undefined}
    >
      <div className="video-content-sheet__header">
        <span
          className="video-content-sheet__handle"
          role="presentation"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={finishDrag}
          onPointerCancel={resetDrag}
        />
        <h2 id={labelledBy}>{title}</h2>
        <button ref={closeButtonRef} type="button" aria-label="Закрыть панель" onClick={onClose}>
          <img src="/assets/video-player/ui-close.svg" alt="" />
        </button>
      </div>
      <div className="video-content-sheet__body">{children}</div>
    </div>
  );
};
