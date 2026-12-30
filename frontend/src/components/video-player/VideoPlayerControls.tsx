import { useState } from 'react';
import { TrustedBadge } from '../common/TrustedBadge';
import { VideoReactions } from '../video-watch/VideoReactions';
import { shareContent } from '../video-watch/shareContent';
import { VideoPlayerProgress } from './VideoPlayerProgress';
import { VideoPlayerSecondaryControls } from './VideoPlayerSecondaryControls';
import { VideoPlayerTransport } from './VideoPlayerTransport';
import type { VideoQuality } from './types';

type VideoPlayerControlsProps = {
  author?: {
    avatar: string;
    href?: string;
    name: string;
    isTrusted?: boolean;
  };
  canPlay: boolean;
  currentTime: number;
  duration: number;
  fullscreen: boolean;
  playing: boolean;
  playbackRate: number;
  qualities: VideoQuality[];
  selectedQuality: number | 'auto';
  settingsOpen: boolean;
  volume: number;
  videoId?: number;
  onFullscreen: () => void;
  onCopyEmbed?: () => void;
  onPlay: () => void;
  onPlaybackRate: (rate: number) => void;
  onQuality: (quality: number | 'auto') => void;
  onScrubEnd: () => void;
  onScrubStart: () => void;
  onSeek: (time: number) => void;
  onSettings: () => void;
  onVolume: (volume: number) => void;
};

const formatTime = (value: number) => {
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

const MobileVideoTime = ({ currentTime, duration }: { currentTime: number; duration: number }) => {
  const [remaining, setRemaining] = useState(false);
  const [ripple, setRipple] = useState<{ id: number; x: number; y: number } | null>(null);
  const label = remaining
    ? `−${formatTime(Math.max(0, duration - currentTime))}`
    : `${formatTime(currentTime)} / ${formatTime(duration)}`;

  return (
    <button
      className="video-player__mobile-time"
      type="button"
      aria-label={remaining ? 'Показать прошедшее и общее время' : 'Показать оставшееся время'}
      aria-pressed={remaining}
      onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const x = event.detail === 0 ? bounds.width / 2 : event.clientX - bounds.left;
        const y = event.detail === 0 ? bounds.height / 2 : event.clientY - bounds.top;
        setRemaining((value) => !value);
        setRipple({ id: Date.now(), x, y });
      }}
    >
      <span>{label}</span>
      {ripple && (
        <span
          className="video-player__mobile-time-ripple"
          key={ripple.id}
          style={{ left: ripple.x, top: ripple.y }}
          onAnimationEnd={() => setRipple(null)}
        />
      )}
    </button>
  );
};

const MobileFullscreenActions = ({ author, videoId }: Pick<VideoPlayerControlsProps, 'author' | 'videoId'>) => {
  const share = () => shareContent();

  return (
    <div className="video-player__fullscreen-actions">
      <div className="video-player__fullscreen-actions-left">
        <VideoReactions compact videoId={videoId} />
        <button className="video-player__fullscreen-share" type="button" aria-label="Поделиться" onClick={() => void share()}>
          <img src="/assets/video-watch/share.svg" alt="" />
        </button>
      </div>
      {author && (
        author.href ? (
          <a className="video-player__fullscreen-author" href={author.href} aria-label={`Автор: ${author.name}`}>
            <img src={author.avatar} alt="" />
            <strong className={author.isTrusted ? 'trusted-name' : undefined}>
              {author.name}
              {author.isTrusted && <TrustedBadge size={15} />}
            </strong>
          </a>
        ) : (
          <div className="video-player__fullscreen-author" aria-label={`Автор: ${author.name}`}>
            <img src={author.avatar} alt="" />
            <strong className={author.isTrusted ? 'trusted-name' : undefined}>
              {author.name}
              {author.isTrusted && <TrustedBadge size={15} />}
            </strong>
          </div>
        )
      )}
    </div>
  );
};

export const VideoPlayerControls = ({
  author,
  canPlay,
  currentTime,
  duration,
  fullscreen,
  playing,
  playbackRate,
  qualities,
  selectedQuality,
  settingsOpen,
  volume,
  videoId,
  onFullscreen,
  onCopyEmbed,
  onPlay,
  onPlaybackRate,
  onQuality,
  onScrubEnd,
  onScrubStart,
  onSeek,
  onSettings,
  onVolume,
}: VideoPlayerControlsProps) => (
  <div className="video-player__controls">
    <VideoPlayerProgress canPlay={canPlay} currentTime={currentTime} duration={duration} onScrubEnd={onScrubEnd} onScrubStart={onScrubStart} onSeek={onSeek} />
    <div className="video-player__controls-row">
      <VideoPlayerTransport
        canPlay={canPlay}
        currentTime={currentTime}
        duration={duration}
        playing={playing}
        onPlay={onPlay}
        onSeek={onSeek}
      />
      <VideoPlayerSecondaryControls
        canPlay={canPlay}
        fullscreen={fullscreen}
        playbackRate={playbackRate}
        qualities={qualities}
        selectedQuality={selectedQuality}
        settingsOpen={settingsOpen}
        volume={volume}
        onFullscreen={onFullscreen}
        onCopyEmbed={onCopyEmbed}
        onPlaybackRate={onPlaybackRate}
        onQuality={onQuality}
        onSettings={onSettings}
        onVolume={onVolume}
      />
      <MobileVideoTime currentTime={currentTime} duration={duration} />
      <button
        className="video-player__mobile-fullscreen"
        type="button"
        aria-label={fullscreen ? 'Выйти из полноэкранного режима' : 'Полноэкранный режим'}
        onClick={onFullscreen}
      >
        <img src="/assets/video-player/fullscreen.svg" alt="" />
      </button>
      <MobileFullscreenActions author={author} videoId={videoId} />
    </div>
  </div>
);
