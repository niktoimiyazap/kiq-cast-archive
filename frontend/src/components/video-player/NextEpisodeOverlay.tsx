import { useEffect, useState } from 'react';

type NextEpisodeOverlayProps = {
  onCancel: () => void;
  onWatch?: () => void;
  poster?: string;
  title: string;
};

const COUNTDOWN_SECONDS = 5;

export const NextEpisodeOverlay = ({ onCancel, onWatch, poster, title }: NextEpisodeOverlayProps) => {
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);

  useEffect(() => {
    if (!onWatch) return;

    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      const elapsedSeconds = Math.floor((Date.now() - startedAt) / 1000);
      setSecondsLeft(Math.max(0, COUNTDOWN_SECONDS - elapsedSeconds));
    }, 250);
    const timeout = window.setTimeout(onWatch, COUNTDOWN_SECONDS * 1000);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [onWatch]);

  return (
    <div className="video-player__next-overlay" role="dialog" aria-label="Следующее видео">
      <div className="video-player__next-card">
        <div className="video-player__next-preview">
          {poster && <img src={poster} alt="" />}
        </div>
        <div className="video-player__next-content">
          <span aria-live="polite">Следующее видео через {secondsLeft} сек.</span>
          <strong>{title}</strong>
          <div className="video-player__next-actions">
            <button type="button" onClick={onCancel}>Отмена</button>
            <button className="is-primary" type="button" disabled={!onWatch} onClick={onWatch}>Смотреть</button>
          </div>
        </div>
      </div>
    </div>
  );
};
