import { useRef, useState, type PointerEvent, type ReactNode } from 'react';

type FullscreenInfoPanelProps = {
  children: ReactNode;
  id?: string;
  onClose: () => void;
  open: boolean;
  title: ReactNode;
};

export const FullscreenInfoPanel = ({
  children,
  id = 'video-fullscreen-info-panel',
  onClose,
  open,
  title,
}: FullscreenInfoPanelProps) => {
  const dragStartRef = useRef({ x: 0, y: 0 });
  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  const startDrag = (event: PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button, a, input, textarea, select')) return;
    dragStartRef.current = { x: event.clientX, y: event.clientY };
    setDragOffset(0);
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    if (!dragging) return;
    const dx = event.clientX - dragStartRef.current.x;
    const dy = event.clientY - dragStartRef.current.y;
    if (Math.abs(dy) > Math.abs(dx) && dragOffset === 0) return;
    setDragOffset(Math.max(0, dx));
  };

  const finishDrag = (event: PointerEvent<HTMLElement>) => {
    if (!dragging) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const shouldClose = dragOffset >= Math.min(120, event.currentTarget.clientWidth * 0.28);
    setDragging(false);
    setDragOffset(0);
    if (shouldClose) onClose();
  };

  return (
    <aside
      className={`video-fullscreen-info-panel${open ? ' is-open' : ''}${dragging ? ' is-dragging' : ''}`}
      id={id}
      aria-hidden={!open}
      aria-label="Информация о видео"
      style={dragOffset > 0 ? { transform: `translateX(${dragOffset}px)` } : undefined}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={finishDrag}
      onPointerCancel={() => {
        setDragging(false);
        setDragOffset(0);
      }}
    >
      <div className="video-content-sheet__header video-fullscreen-info-panel__header">
        <h2>{title}</h2>
        <button type="button" aria-label="Закрыть панель" onClick={onClose}>
          <img src="/assets/video-player/ui-close.svg" alt="" />
        </button>
      </div>
      <div className="video-content-sheet__body video-fullscreen-info-panel__body">{children}</div>
    </aside>
  );
};
