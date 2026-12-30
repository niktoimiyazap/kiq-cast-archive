import { useCallback, useEffect, useState } from 'react';
import { Link2 } from 'lucide-react';
import { ActionSheet } from '../common/ActionSheet';
import { useToast } from '../common/ToastContext';
import { SHARE_FALLBACK_EVENT, type ShareContentOptions } from './shareContent';

type ResolvedShareContent = Required<Pick<ShareContentOptions, 'title' | 'url'>> & Pick<ShareContentOptions, 'text'>;

const copyText = async (value: string) => {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // The legacy fallback also works on local HTTP addresses.
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  textarea.remove();
};

export const ShareSheet = () => {
  const [content, setContent] = useState<ResolvedShareContent | null>(null);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { showToast } = useToast();

  useEffect(() => {
    const show = (event: Event) => {
      const detail = (event as CustomEvent<ShareContentOptions>).detail;
      setCopied(false);
      setContent({
        text: detail.text,
        title: detail.title ?? document.title,
        url: detail.url ?? window.location.href,
      });
      setOpen(true);
    };
    window.addEventListener(SHARE_FALLBACK_EVENT, show);
    return () => window.removeEventListener(SHARE_FALLBACK_EVENT, show);
  }, []);

  if (!content) return null;

  const encodedUrl = encodeURIComponent(content.url);
  const encodedText = encodeURIComponent(content.text ? `${content.text}\n${content.url}` : content.url);

  return (
    <ActionSheet className="share-sheet" open={open} title="Поделиться" onClose={close} onClosed={() => setContent(null)}>
      <div className="share-sheet__options">
        <a href={`https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(content.text ?? content.title)}`} target="_blank" rel="noreferrer" onClick={close}>
          <span className="share-sheet__service is-brand"><img src="/assets/video-watch/telegram-color.svg" alt="" /></span>
          Telegram
        </a>
        <a href={`https://wa.me/?text=${encodedText}`} target="_blank" rel="noreferrer" onClick={close}>
          <span className="share-sheet__service is-brand"><img src="/assets/video-watch/whatsapp-color.svg" alt="" /></span>
          WhatsApp
        </a>
        <a href={`https://vk.com/share.php?url=${encodedUrl}&title=${encodeURIComponent(content.title)}`} target="_blank" rel="noreferrer" onClick={close}>
          <span className="share-sheet__service is-brand"><img src="/assets/video-watch/vk-color.svg" alt="" /></span>
          ВКонтакте
        </a>
        <button type="button" onClick={() => void copyText(content.url).then(() => {
          setCopied(true);
          close();
          showToast('Ссылка скопирована');
        })}>
          <span className="share-sheet__service"><Link2 aria-hidden="true" /></span>
          {copied ? 'Скопировано' : 'Копировать'}
        </button>
      </div>
    </ActionSheet>
  );
};
