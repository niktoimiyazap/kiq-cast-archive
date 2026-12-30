import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type TooltipPlacement = 'top' | 'top-start' | 'top-end' | 'right' | 'bottom';

type TooltipProps = {
  children: ReactNode;
  label: string;
  placement?: TooltipPlacement;
  portal?: boolean;
  openOnTouch?: boolean;
  touchPlacement?: TooltipPlacement;
};

const getPortalStyle = (
  rect: DOMRect,
  placement: TooltipPlacement,
): CSSProperties => {
  if (placement === 'right') {
    return {
      position: 'fixed',
      left: rect.right + 8,
      top: rect.top + rect.height / 2,
      transform: 'translateY(-50%)',
    };
  }

  if (placement === 'bottom') {
    return {
      position: 'fixed',
      left: rect.left + rect.width / 2,
      top: rect.bottom + 8,
      transform: 'translateX(-50%)',
    };
  }

  if (placement === 'top-start') {
    return {
      position: 'fixed',
      left: rect.left,
      top: rect.top - 8,
      transform: 'translateY(-100%)',
    };
  }

  if (placement === 'top-end') {
    return {
      position: 'fixed',
      left: rect.right,
      top: rect.top - 8,
      transform: 'translate(-100%, -100%)',
    };
  }

  return {
    position: 'fixed',
    left: rect.left + rect.width / 2,
    top: rect.top - 8,
    transform: 'translate(-50%, -100%)',
  };
};

export const Tooltip = ({
  children,
  label,
  placement = 'top',
  portal = false,
  openOnTouch = false,
  touchPlacement = placement,
}: TooltipProps) => {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [portalStyle, setPortalStyle] = useState<CSSProperties | null>(null);
  const [touchOpen, setTouchOpen] = useState(false);

  const showPortal = (nextPlacement = placement) => {
    if (!portal || !anchorRef.current) return;
    setPortalStyle(getPortalStyle(anchorRef.current.getBoundingClientRect(), nextPlacement));
  };

  const hidePortal = () => {
    if (portal && !touchOpen) setPortalStyle(null);
  };

  useEffect(() => {
    if (!touchOpen) return;

    const close = (event: PointerEvent) => {
      if (anchorRef.current?.contains(event.target as Node)) return;
      setTouchOpen(false);
      setPortalStyle(null);
    };

    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [touchOpen]);

  const portalBubble = portal
    && portalStyle
    && typeof document !== 'undefined'
    ? createPortal(
        <span
          className="tooltip__bubble tooltip__bubble--portal"
          role="tooltip"
          style={portalStyle}
        >
          {label}
        </span>,
        document.body,
      )
    : null;

  return (
    <span
      ref={anchorRef}
      className={`tooltip tooltip--${placement}`}
      onMouseEnter={() => showPortal()}
      onMouseLeave={hidePortal}
      onFocusCapture={() => showPortal()}
      onBlurCapture={hidePortal}
      onPointerUp={(event) => {
        if (!openOnTouch || event.pointerType === 'mouse') return;
        event.preventDefault();
        const nextOpen = !touchOpen;
        setTouchOpen(nextOpen);
        if (nextOpen) showPortal(touchPlacement);
        else setPortalStyle(null);
      }}
    >
      {children}
      {!portal && <span className="tooltip__bubble" role="tooltip">{label}</span>}
      {portalBubble}
    </span>
  );
};
