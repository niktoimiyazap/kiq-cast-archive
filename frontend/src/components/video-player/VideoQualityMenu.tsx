import { useEffect, useState } from 'react';
import { ActionSheet } from '../common/ActionSheet';
import type { VideoQuality } from './types';

type VideoQualityMenuProps = {
  open: boolean;
  playbackRate: number;
  qualities: VideoQuality[];
  selectedQuality: number | 'auto';
  onClose: () => void;
  onCopyEmbed?: () => void;
  onPlaybackRate: (rate: number) => void;
  onSelect: (quality: number | 'auto') => void;
};

type SettingsView = 'main' | 'speed' | 'quality';

const mobileQuery = '(max-width: 800px), (hover: none) and (pointer: coarse)';
const playbackRates = [0.5, 0.75, 1, 1.25, 1.5, 2];
const formatRate = (rate: number) => rate === 1 ? 'Обычная' : `${String(rate).replace('.', ',')}×`;

export const VideoQualityMenu = ({
  open,
  playbackRate,
  qualities,
  selectedQuality,
  onClose,
  onCopyEmbed,
  onPlaybackRate,
  onSelect,
}: VideoQualityMenuProps) => {
  const [mobile, setMobile] = useState(() => window.matchMedia(mobileQuery).matches);
  const [view, setView] = useState<SettingsView>('main');
  const [previousView, setPreviousView] = useState<SettingsView | null>(null);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');

  useEffect(() => {
    const media = window.matchMedia(mobileQuery);
    const update = () => setMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const [previousOpen, setPreviousOpen] = useState(open);
  if (previousOpen !== open) {
    setPreviousOpen(open);
    setView('main');
    setPreviousView(null);
  }

  useEffect(() => {
    if (!previousView) return;
    const timer = window.setTimeout(() => setPreviousView(null), 220);
    return () => window.clearTimeout(timer);
  }, [previousView, view]);

  // The adaptive master playlist is already selected by the 'auto' mode.
  // Keep the original file as an internal playback fallback, not as a
  // confusing extra quality option next to 360p/720p/1080p.
  const adaptive = qualities.some((quality) => quality.src.endsWith('.m3u8'));
  const qualityOptions = adaptive
    ? [
        { id: 'auto' as const, label: 'Авто' },
        ...qualities.filter((quality) => quality.label !== 'Авто' && quality.label !== 'Оригинал').map((quality) => ({ id: quality.trackId, label: quality.label })),
      ]
    : qualities.map((quality) => ({ id: quality.trackId, label: quality.label === 'Оригинал' ? 'Исходное качество' : quality.label }));
  const selectedQualityLabel = qualityOptions.find((quality) => quality.id === selectedQuality)?.label ?? (adaptive ? 'Авто' : 'Исходное качество');
  const title = view === 'main' ? 'Настройки' : view === 'speed' ? 'Скорость' : 'Качество';

  const navigate = (nextView: SettingsView, nextDirection: 'forward' | 'back') => {
    if (nextView === view) return;
    setPreviousView(view);
    setDirection(nextDirection);
    setView(nextView);
  };

  const renderView = (targetView: SettingsView) => {
    if (targetView === 'main') {
      return (
        <div className="video-player__settings-main">
          <button type="button" onClick={() => navigate('speed', 'forward')}>
            <span>Скорость</span>
            <span className="video-player__settings-value">{formatRate(playbackRate)} <img src="/assets/video-player/ui-chevron-right.svg" alt="" /></span>
          </button>
          <button type="button" onClick={() => navigate('quality', 'forward')}>
            <span>Качество</span>
            <span className="video-player__settings-value">{selectedQualityLabel} <img src="/assets/video-player/ui-chevron-right.svg" alt="" /></span>
          </button>
          {onCopyEmbed && <button type="button" onClick={() => { onCopyEmbed(); onClose(); }}><span>Копировать код плеера</span></button>}
        </div>
      );
    }

    return (
      <div className="video-player__settings-options">
        {targetView === 'speed' ? playbackRates.map((rate) => (
          <button
            className={playbackRate === rate ? 'is-active' : undefined}
            key={rate}
            type="button"
            aria-pressed={playbackRate === rate}
            onClick={() => {
              onPlaybackRate(rate);
              navigate('main', 'back');
            }}
          >
            <span>{formatRate(rate)}</span>
            {playbackRate === rate && <img src="/assets/video-player/ui-check.svg" alt="" />}
          </button>
        )) : qualityOptions.map((quality) => (
          <button
            className={selectedQuality === quality.id ? 'is-active' : undefined}
            key={quality.id}
            type="button"
            aria-pressed={selectedQuality === quality.id}
            onClick={() => {
              onSelect(quality.id);
              navigate('main', 'back');
            }}
          >
            <span>{quality.label}</span>
            {selectedQuality === quality.id && <img src="/assets/video-player/ui-check.svg" alt="" />}
          </button>
        ))}
      </div>
    );
  };

  const content = (
    <div className="video-player__settings-view-stack">
      {previousView && (
        <div className={`video-player__settings-view is-exiting is-${direction}`}>
          {renderView(previousView)}
        </div>
      )}
      <div className={`video-player__settings-view${previousView ? ` is-entering is-${direction}` : ''}`} key={view}>
        {renderView(view)}
      </div>
    </div>
  );

  if (mobile) {
    return (
      <ActionSheet
        className="video-settings-sheet"
        open={open}
        title={title}
        onBack={view === 'main' ? undefined : () => navigate('main', 'back')}
        onClose={onClose}
      >
        {content}
      </ActionSheet>
    );
  }

  if (!open) return null;

  return (
    <div className="video-player__settings-layer">
      <section className="video-player__settings-panel" role="dialog" aria-label="Настройки воспроизведения">
        <header className="video-player__settings-header">
          <div className="video-player__settings-title">
            {view !== 'main' && (
              <button type="button" aria-label="Назад" onClick={() => navigate('main', 'back')}>
                <img className="video-player__settings-back-icon" src="/assets/common/back.svg" alt="" />
              </button>
            )}
            <strong>{title}</strong>
          </div>
          <button type="button" aria-label="Закрыть настройки" onClick={onClose}>
            <img className="video-player__settings-close-icon" src="/assets/video-player/ui-close.svg" alt="" />
          </button>
        </header>
        {content}
      </section>
    </div>
  );
};
