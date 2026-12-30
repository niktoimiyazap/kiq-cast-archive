import { useEffect, useState, type FormEvent } from 'react';
import { ActionSheet } from './ActionSheet';
import { Modal } from './Modal';
import { useToast } from './ToastContext';

const reportReasons = [
  'Спам или реклама',
  'Оскорбления или травля',
  'Опасный или запрещённый контент',
  'Другое',
];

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

type ReportDialogProps = {
  open: boolean;
  onClose: () => void;
};

export const ReportDialog = ({ open, onClose }: ReportDialogProps) => {
  const mobile = useMobileSheet();
  const [reason, setReason] = useState('');
  const { showToast } = useToast();

  const close = () => {
    setReason('');
    onClose();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reason) return;
    showToast('Жалоба отправлена');
    close();
  };

  const content = (
    <form className="report-dialog__content" onSubmit={submit}>
      <fieldset>
        <legend>Выберите причину жалобы</legend>
        <div className="report-dialog__reasons">
          {reportReasons.map((item) => (
            <label className={reason === item ? 'is-selected' : undefined} key={item}>
              <input
                type="radio"
                name="report-reason"
                value={item}
                checked={reason === item}
                onChange={() => setReason(item)}
              />
              <span className="report-dialog__radio" aria-hidden="true" />
              <span>{item}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button className="report-dialog__submit" type="submit" disabled={!reason}>Отправить</button>
    </form>
  );

  if (mobile) {
    return <ActionSheet className="report-dialog" open={open} title="Пожаловаться" onClose={close}>{content}</ActionSheet>;
  }

  return <Modal open={open} title="Пожаловаться" onClose={close}>{content}</Modal>;
};
