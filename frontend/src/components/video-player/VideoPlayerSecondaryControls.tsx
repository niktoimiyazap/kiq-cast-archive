import { Tooltip } from '../common/Tooltip';
import type { VideoQuality } from './types';
import { VideoQualityMenu } from './VideoQualityMenu';

type VideoPlayerSecondaryControlsProps = {
  canPlay: boolean;
  fullscreen: boolean;
  qualities: VideoQuality[];
  playbackRate: number;
  selectedQuality: number | 'auto';
  settingsOpen: boolean;
  volume: number;
  onFullscreen: () => void;
  onCopyEmbed?: () => void;
  onPlaybackRate: (rate: number) => void;
  onQuality: (quality: number | 'auto') => void;
  onSettings: () => void;
  onVolume: (volume: number) => void;
};

export const VideoPlayerSecondaryControls = ({
  canPlay,
  fullscreen,
  qualities,
  playbackRate,
  selectedQuality,
  settingsOpen,
  volume,
  onFullscreen,
  onCopyEmbed,
  onPlaybackRate,
  onQuality,
  onSettings,
  onVolume,
}: VideoPlayerSecondaryControlsProps) => (
  <div className="video-player__secondary">
    <label className="video-player__volume">
      <img src="/assets/video-player/volume.svg" alt="" />
      <span className="video-player__volume-slider">
        <span style={{ width: `${volume * 100}%` }} />
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          aria-label="Громкость"
          disabled={!canPlay}
          onChange={(event) => onVolume(Number(event.target.value))}
        />
      </span>
    </label>
    <div className="video-player__settings-wrap">
      <Tooltip label="Настройки">
        <button
          className="video-player__settings"
          type="button"
          aria-label="Настройки воспроизведения"
          aria-expanded={settingsOpen}
          disabled={!canPlay}
          onClick={onSettings}
        >
          <img src="/assets/video-player/settings.svg" alt="" />
        </button>
      </Tooltip>
      <VideoQualityMenu
        open={settingsOpen}
        playbackRate={playbackRate}
        qualities={qualities}
        selectedQuality={selectedQuality}
        onClose={onSettings}
        onCopyEmbed={onCopyEmbed}
        onPlaybackRate={onPlaybackRate}
        onSelect={onQuality}
      />
    </div>
    <Tooltip label={fullscreen ? 'Выйти из полноэкранного режима' : 'Полноэкранный режим'} placement="top-end">
      <button type="button" aria-label={fullscreen ? 'Выйти из полноэкранного режима' : 'Полноэкранный режим'} onClick={onFullscreen}>
        <img src="/assets/video-player/fullscreen.svg" alt="" />
      </button>
    </Tooltip>
  </div>
);
