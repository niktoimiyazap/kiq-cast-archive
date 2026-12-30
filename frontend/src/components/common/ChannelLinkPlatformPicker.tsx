import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { ChannelLink } from '../../api/kiqApi';
import { ActionSheet } from './ActionSheet';
import { ChannelLinkIcon } from './ChannelLinkIcon';

export const channelPlatforms: Array<{ kind: ChannelLink['kind']; label: string }> = [
  { kind: 'youtube', label: 'YouTube' },
  { kind: 'telegram', label: 'Telegram' },
  { kind: 'vk', label: 'ВКонтакте' },
  { kind: 'tiktok', label: 'TikTok' },
  { kind: 'twitch', label: 'Twitch' },
  { kind: 'rutube', label: 'RuTube' },
  { kind: 'boosty', label: 'Boosty' },
  { kind: 'discord', label: 'Discord' },
  { kind: 'website', label: 'Веб-сайт' },
  { kind: 'other', label: 'Другое' },
];

type Props = {
  kind: ChannelLink['kind'];
  url: string;
  disabled?: boolean;
  onChange: (kind: ChannelLink['kind']) => void;
};

export const ChannelLinkPlatformPicker = ({ kind, url, disabled, onChange }: Props) => {
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 800px)').matches);
  const rootRef = useRef<HTMLDivElement>(null);
  const label = channelPlatforms.find((item) => item.kind === kind)?.label ?? 'Площадка';

  useEffect(() => {
    const media = window.matchMedia('(max-width: 800px)');
    const sync = () => { setMobile(media.matches); setOpen(false); };
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!open || mobile) return;
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
    };
  }, [open, mobile]);

  const select = (next: ChannelLink['kind']) => {
    onChange(next);
    setOpen(false);
  };

  const options = (inSheet: boolean) => (
    <div className={inSheet ? 'channel-platform-options channel-platform-options--sheet' : 'channel-platform-options'} role={inSheet ? 'group' : 'menu'} aria-label="Выберите площадку">
      {channelPlatforms.map((platform) => (
        <button
          key={platform.kind}
          type="button"
          role={inSheet ? undefined : 'menuitemradio'}
          aria-checked={inSheet ? undefined : kind === platform.kind}
          className={kind === platform.kind ? 'is-selected' : undefined}
          onClick={() => select(platform.kind)}
        >
          <span className="channel-platform-options__icon"><ChannelLinkIcon kind={platform.kind} size={20} /></span>
          <span>{platform.label}</span>
          {kind === platform.kind && <Check size={17} aria-hidden="true" />}
        </button>
      ))}
    </div>
  );

  return (
    <div className="channel-platform-picker" ref={rootRef}>
      <button
        type="button"
        className="channel-platform-picker__trigger"
        disabled={disabled}
        aria-label={`Площадка: ${label}`}
        aria-haspopup={mobile ? 'dialog' : 'menu'}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="channel-platform-options__icon"><ChannelLinkIcon kind={kind} url={url} size={20} /></span>
        <span>{label}</span>
        <ChevronDown size={17} className={open ? 'is-open' : undefined} aria-hidden="true" />
      </button>
      {!mobile && open && <div className="channel-platform-picker__menu">{options(false)}</div>}
      {mobile && (
        <ActionSheet className="channel-platform-sheet" open={open} title="Выберите площадку" onClose={() => setOpen(false)}>
          {options(true)}
        </ActionSheet>
      )}
    </div>
  );
};
