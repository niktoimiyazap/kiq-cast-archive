import { CircleCheck, Copy, Check } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ToastContext } from './ToastContext';

type Toast = {
  id: number;
  message: string;
  copyText?: string;
};

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toast, setToast] = useState<Toast | null>(null);
  const [closing, setClosing] = useState(false);
  const [copied, setCopied] = useState(false);

  const showToast = useCallback((message: string, options?: { copyText?: string }) => {
    setClosing(false);
    setCopied(false);
    setToast({ id: Date.now(), message, copyText: options?.copyText });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const closeTimer = window.setTimeout(() => setClosing(true), toast.copyText ? 12000 : 2600);
    const removeTimer = window.setTimeout(() => {
      setToast(null);
      setClosing(false);
    }, toast.copyText ? 12300 : 2900);
    return () => {
      window.clearTimeout(closeTimer);
      window.clearTimeout(removeTimer);
    };
  }, [toast]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && createPortal(
        <div className={`app-toast${closing ? ' is-closing' : ''}`} role="status" aria-live="polite" key={toast.id}>
          <CircleCheck aria-hidden="true" />
          <span>{toast.message}</span>
          {toast.copyText && <button type="button" className="app-toast__copy" title="Скопировать код" aria-label={copied ? 'Код скопирован' : 'Скопировать код'} onClick={() => {
            void navigator.clipboard.writeText(toast.copyText!).then(() => setCopied(true)).catch(() => setCopied(false));
          }}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}</button>}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
};
