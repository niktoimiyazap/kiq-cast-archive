import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type ModalProps = {
  children: ReactNode;
  className?: string;
  closeDisabled?: boolean;
  description?: ReactNode;
  open: boolean;
  title: string;
  onClose: () => void;
};

export const Modal = ({ children, className, closeDisabled = false, description, open, title, onClose }: ModalProps) => {
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !closeDisabled) onCloseRef.current();
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);

    const preferredFocus = panelRef.current?.querySelector<HTMLElement>('[data-modal-autofocus]');
    (preferredFocus ?? closeButtonRef.current)?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
      previousFocus?.focus();
    };
  }, [closeDisabled, open]);

  if (!open) return null;

  return createPortal(
    <div
      className={`modal${className ? ` ${className}` : ''}`}
      role="presentation"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !closeDisabled) onClose();
      }}
    >
      <section ref={panelRef} className="modal__panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="modal__header">
          <div className="modal__heading">
            <h2 id={titleId}>{title}</h2>
            {description && <div className="modal__description">{description}</div>}
          </div>
          <button ref={closeButtonRef} type="button" aria-label={`Закрыть: ${title}`} onClick={onClose} disabled={closeDisabled}>
            <img src="/assets/video-player/ui-close.svg" alt="" />
          </button>
        </header>
        {children}
      </section>
    </div>,
    document.body,
  );
};
