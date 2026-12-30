import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type ActionSheetProps = {
  children: ReactNode;
  className?: string;
  open: boolean;
  title: string;
  onBack?: () => void;
  onClose: () => void;
  onClosed?: () => void;
};

export const ActionSheet = ({ children, className, open, title, onBack, onClose, onClosed }: ActionSheetProps) => {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const dragOffsetRef = useRef(0);
  const dragStartRef = useRef({ time: 0, y: 0 });
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [panelHeight, setPanelHeight] = useState<number | null>(null);
  const [previousOpen, setPreviousOpen] = useState(open);
  if (previousOpen !== open) {
    setPreviousOpen(open);
    if (open) { setMounted(true); setClosing(false); }
    else { setClosing(true); setDragging(false); setDragOffset(0); }
  }

  const resetDrag = () => {
    dragOffsetRef.current = 0;
    setDragging(false);
    setDragOffset(0);
  };

  useEffect(() => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);

    if (open) {
      return;
    }

    if (!mounted) return;
    closeTimerRef.current = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
      setPanelHeight(null);
      onClosed?.();
    }, 220);

    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, [mounted, onClosed, open]);

  useEffect(() => {
    if (!mounted) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && open) onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [mounted, onClose, open]);

  useEffect(() => {
    if (!mounted) return;
    const panel = panelRef.current;
    const header = headerRef.current;
    const content = contentRef.current;
    if (!panel || !header || !content) return;

    let frame = 0;
    const measure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const styles = window.getComputedStyle(panel);
        const verticalPadding = Number.parseFloat(styles.paddingTop) + Number.parseFloat(styles.paddingBottom);
        const nextHeight = Math.ceil(verticalPadding + header.offsetHeight + content.scrollHeight);
        setPanelHeight((current) => current === nextHeight ? current : nextHeight);
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    observer.observe(content);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [children, mounted, onBack, title]);

  const startDrag = (event: PointerEvent<HTMLSpanElement>) => {
    dragStartRef.current = { time: performance.now(), y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const moveDrag = (event: PointerEvent<HTMLSpanElement>) => {
    if (!dragging) return;
    const offset = Math.max(0, event.clientY - dragStartRef.current.y);
    dragOffsetRef.current = offset;
    setDragOffset(offset);
  };

  const finishDrag = (event: PointerEvent<HTMLSpanElement>) => {
    if (!dragging) return;
    const offset = dragOffsetRef.current;
    const elapsed = Math.max(1, performance.now() - dragStartRef.current.time);
    const threshold = Math.min(140, Math.max(90, (panelRef.current?.offsetHeight ?? 320) * 0.28));
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (offset >= threshold || (offset > 34 && offset / elapsed > 0.65)) onClose();
    else resetDrag();
  };

  if (!mounted) return null;

  const portalTarget = document.fullscreenElement ?? document.body;
  const backdropOpacity = Math.max(0, 1 - dragOffset / Math.max(240, panelHeight ?? 320));

  return createPortal(
    <div
      className={`action-sheet${className ? ` ${className}` : ''}${portalTarget !== document.body ? ' is-fullscreen' : ''}${closing ? ' is-closing' : ''}${dragging ? ' is-dragging' : ''}`}
      role="presentation"
      style={dragging ? { backgroundColor: `rgb(0 0 0 / ${0.58 * backdropOpacity})` } : undefined}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="action-sheet__panel"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{
          ...(panelHeight !== null ? { height: `${panelHeight}px` } : {}),
          ...(dragging || dragOffset > 0 ? { transform: `translateY(${dragOffset}px)` } : {}),
        }}
      >
        <span
          className="action-sheet__handle"
          role="presentation"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={finishDrag}
          onPointerCancel={resetDrag}
        />
        <header className="action-sheet__header" ref={headerRef}>
          <div className="action-sheet__title">
            {onBack && (
              <button type="button" aria-label="Назад" onClick={onBack}>
                <img className="action-sheet__back-icon" src="/assets/common/back.svg" alt="" />
              </button>
            )}
            <h2 id={titleId}>{title}</h2>
          </div>
          <button type="button" aria-label={`Закрыть: ${title}`} onClick={onClose}>
            <img className="action-sheet__close-icon" src="/assets/video-player/ui-close.svg" alt="" />
          </button>
        </header>
        <div className="action-sheet__content" ref={contentRef}>{children}</div>
      </section>
    </div>,
    portalTarget,
  );
};
