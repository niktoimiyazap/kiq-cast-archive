import { Pause } from 'lucide-react';
import { Tooltip } from '../common/Tooltip';

type VideoPlayerTransportProps = {
  canPlay: boolean;
  currentTime: number;
  duration: number;
  playing: boolean;
  onPlay: () => void;
  onSeek: (time: number) => void;
};

const formatTime = (value: number) => {
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

export const VideoPlayerTransport = ({ canPlay, currentTime, duration, playing, onPlay, onSeek }: VideoPlayerTransportProps) => (
  <div className="video-player__transport">
    <div className="video-player__transport-buttons">
      <Tooltip label="Назад на 10 секунд" placement="top-start">
        <button type="button" aria-label="Назад на 10 секунд" disabled={!canPlay} onClick={() => onSeek(currentTime - 10)}>
          <img src="/assets/video-player/previous.svg" alt="" />
        </button>
      </Tooltip>
      <Tooltip label={playing ? 'Пауза' : 'Воспроизвести'}>
        <button type="button" aria-label={playing ? 'Пауза' : 'Воспроизвести'} disabled={!canPlay} onClick={onPlay}>
          {playing ? <Pause aria-hidden="true" fill="currentColor" /> : <img src="/assets/video-player/play.svg" alt="" />}
        </button>
      </Tooltip>
      <Tooltip label="Вперёд на 10 секунд">
        <button type="button" aria-label="Вперёд на 10 секунд" disabled={!canPlay} onClick={() => onSeek(currentTime + 10)}>
          <img src="/assets/video-player/next.svg" alt="" />
        </button>
      </Tooltip>
    </div>
    <time>{formatTime(currentTime)} / {formatTime(duration)}</time>
  </div>
);
