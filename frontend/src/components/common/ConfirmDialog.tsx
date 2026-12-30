import { useEffect, useState } from 'react';
import { ActionSheet } from './ActionSheet';
import { Modal } from './Modal';

type ConfirmDialogProps = {
  cancelLabel?: string;
  confirmLabel: string;
  description: string;
  open: boolean;
  title: string;
  onCancel: () => void;
  onConfirm: () => void;
};

const mobileQuery = '(max-width: 800px), (hover: none) and (pointer: coarse)';

const useMobileSheet = () => {
  const [mobile, setMobile] = useState(() => window.matchMedia(mobileQuery).matches);

  useEffect(() => {
    const media = window.matchMedia(mobileQuery);
    const update = () => setMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return mobile;
};

export const ConfirmDialog = ({
  cancelLabel = 'Отмена',
  confirmLabel,
  description,
  open,
  title,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) => {
  const mobile = useMobileSheet();
  const content = (
    <div className="confirm-dialog__content">
      <p>{description}</p>
      <div className="confirm-dialog__actions">
        <button className="confirm-dialog__cancel" type="button" onClick={onCancel}>{cancelLabel}</button>
        <button
          className="confirm-dialog__confirm"
          type="button"
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );

  if (mobile) {
    return <ActionSheet className="confirm-dialog" open={open} title={title} onClose={onCancel}>{content}</ActionSheet>;
  }

  return <Modal open={open} title={title} onClose={onCancel}>{content}</Modal>;
};
