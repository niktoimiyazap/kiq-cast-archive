import { useCallback, useEffect, useRef, useState } from 'react';
import type { VideoPlayerProps } from './types';
import { FullscreenInfoPanel } from './FullscreenInfoPanel';
import { NextEpisodeOverlay } from './NextEpisodeOverlay';
import { VideoPlayerControls } from './VideoPlayerControls';

type WebkitDocument = Document & {
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenElement?: Element | null;
};

type OrientationScreen = Screen & {
  lockOrientation?: (orientation: string) => boolean;
  mozLockOrientation?: (orientation: string) => boolean;
  msLockOrientation?: (orientation: string) => boolean;
};

const getFullscreenElement = () => document.fullscreenElement
  ?? (document as WebkitDocument).webkitFullscreenElement
  ?? null;

const unlockOrientation = () => {
  try {
    screen.orientation.unlock();
  } catch {
    // Orientation control is optional in mobile browsers.
  }
};

const lockOrientation = async (modes: string[]) => {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (orientation: string) => Promise<void>;
  };

  if (orientation.lock) {
    for (const mode of modes) {
      try {
        await orientation.lock(mode);
        return true;
      } catch {
        // Try the broader orientation mode or a legacy implementation below.
      }
    }
  }

  const legacyScreen = screen as OrientationScreen;
  for (const mode of modes) {
    const locked = legacyScreen.lockOrientation?.(mode)
      ?? legacyScreen.mozLockOrientation?.(mode)
      ?? legacyScreen.msLockOrientation?.(mode)
      ?? false;
    if (locked) return true;
  }
  return false;
};

const lockPortraitOrientation = () => lockOrientation(['portrait-primary', 'portrait']);
const lockLandscapeOrientation = () => lockOrientation(['landscape-primary', 'landscape']);

const requestPlayerFullscreen = async (player: HTMLDivElement) => {
  const webkitPlayer = player as HTMLDivElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };

  if (player.requestFullscreen) await player.requestFullscreen();
  else await webkitPlayer.webkitRequestFullscreen?.();
};

const exitPlayerFullscreen = async () => {
  const webkitDocument = document as WebkitDocument;
  if (document.exitFullscreen) await document.exitFullscreen();
  else await webkitDocument.webkitExitFullscreen?.();
};

export const VideoPlayer = ({
  author,
  autoPlay = false,
  description,
  duration: fallbackDuration = 1428,
  infoPanel,
  nextEpisode,
  onCopyEmbed,
  onNextEpisode,
  poster,
  qualities = [],
  src,
  title,
  videoId,
}: VideoPlayerProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pendingQualityChangeRef = useRef<{ resume: boolean; time: number } | null>(null);
  const previousVolumeRef = useRef(0.58);
  const dragStartYRef = useRef<number | null>(null);
  const dragDistanceRef = useRef(0);
  const [dragStartHeight, setDragStartHeight] = useState<number | null>(null);
  const suppressClickRef = useRef(false);
  const controlsManuallyHiddenRef = useRef(false);
  const controlsHideTimeoutRef = useRef<number | null>(null);
  const requestedOrientationRef = useRef<'auto' | 'portrait' | 'landscape'>('auto');
  const orientationBeforeFullscreenRef = useRef<'portrait' | 'landscape'>('portrait');
  const restoringOrientationRef = useRef(false);
  const previousVideoIdRef = useRef(videoId);
  const previousSrcRef = useRef(src);
  const resumeAfterScrubRef = useRef(false);
  const scrubbingRef = useRef(false);
  const [activeSrc, setActiveSrc] = useState(src);
  const [canPlay, setCanPlay] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(fallbackDuration);
  const [dragOffset, setDragOffset] = useState(0);
  const [draggingPlayer, setDraggingPlayer] = useState(false);
  const [ended, setEnded] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [infoPanelOpen, setInfoPanelOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [showSoundPrompt, setShowSoundPrompt] = useState(false);
  const [selectedQuality, setSelectedQuality] = useState<number | 'auto'>('auto');
  const [volume, setVolume] = useState(0.58);

  useEffect(() => {
    if (!contextMenu) return;
    const closeOnPointer = (event: PointerEvent) => {
      if (!(event.target as Element).closest('.video-player__context-menu')) setContextMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('pointerdown', closeOnPointer);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('pointerdown', closeOnPointer);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [contextMenu]);

  // Native HLS on Safari; Media Source Extensions via hls.js elsewhere.
  // The uploaded original is always available as a playback fallback.
  useEffect(() => {
    const video = videoRef.current;
    const streamURL = activeSrc;
    if (!video || !streamURL?.endsWith('.m3u8')) return;
    let disposed = false;
    let instance: import('hls.js').default | null = null;
    const original = qualities.find((quality) => !quality.src.endsWith('.m3u8'))?.src;
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = streamURL;
      video.load();
      return;
    }
    void import('hls.js').then(({ default: Hls }) => {
      if (disposed) return;
      if (!Hls.isSupported()) {
        if (original) setActiveSrc(original);
        return;
      }
      instance = new Hls({ enableWorker: true, lowLatencyMode: false });
      instance.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal && original) setActiveSrc(original);
      });
      instance.loadSource(streamURL);
      instance.attachMedia(video);
    }).catch(() => { if (!disposed && original) setActiveSrc(original); });
    return () => { disposed = true; instance?.destroy(); };
  }, [activeSrc, qualities]);

  useEffect(() => {
    const videoChanged = !Object.is(previousVideoIdRef.current, videoId);
    const srcChanged = !Object.is(previousSrcRef.current, src);
    if (!videoChanged && !srcChanged) return;

    previousVideoIdRef.current = videoId;
    previousSrcRef.current = src;

    const nextSrc = selectedQuality === 'auto'
      ? src
      : qualities.find((item) => item.trackId === selectedQuality)?.src ?? src;
    const video = videoRef.current;

    if (videoChanged) {
      pendingQualityChangeRef.current = { resume: autoPlay, time: 0 };
      setCanPlay(false);
      setControlsVisible(true);
      setCurrentTime(0);
      setDuration(fallbackDuration);
      setEnded(false);
      setInfoPanelOpen(false);
      setPlaying(false);
      setSettingsOpen(false);
      setShowSoundPrompt(false);
    }
    setActiveSrc(nextSrc);

    if (video) video.load();
  }, [activeSrc, autoPlay, fallbackDuration, qualities, selectedQuality, src, videoId]);


  useEffect(() => {
    const onFullscreenChange = () => {
      const active = getFullscreenElement() === containerRef.current;
      setFullscreen(active);
      if (!active) setInfoPanelOpen(false);
      if (active && requestedOrientationRef.current !== 'auto') {
        void (requestedOrientationRef.current === 'portrait'
          ? lockPortraitOrientation()
          : lockLandscapeOrientation());
      } else if (!active) {
        requestedOrientationRef.current = 'auto';
        if (!restoringOrientationRef.current) unlockOrientation();
      }
    };
    const restorePortrait = () => {
      if (getFullscreenElement() === containerRef.current && requestedOrientationRef.current !== 'auto') {
        void (requestedOrientationRef.current === 'portrait'
          ? lockPortraitOrientation()
          : lockLandscapeOrientation());
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    window.addEventListener('orientationchange', restorePortrait);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
      window.removeEventListener('orientationchange', restorePortrait);
    };
  }, []);

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video || !canPlay) return;

    try {
      if (video.paused) await video.play();
      else video.pause();
    } catch (error) {
      console.error('Failed to change video playback state.', error);
    }
  };

  const seek = (time: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(time, duration));
    setCurrentTime(video.currentTime);
    setEnded(false);
  };

  const startScrubbing = () => {
    const video = videoRef.current;
    if (!video) return;
    scrubbingRef.current = true;
    resumeAfterScrubRef.current = !video.paused;
    video.pause();
  };

  const finishScrubbing = async () => {
    const video = videoRef.current;
    const shouldResume = resumeAfterScrubRef.current;
    scrubbingRef.current = false;
    resumeAfterScrubRef.current = false;
    if (!video || !shouldResume) return;

    try {
      await video.play();
    } catch (error) {
      console.error('Failed to resume video after seeking.', error);
    }
  };

  const changeQuality = (quality: number | 'auto') => {
    const nextSrc = quality === 'auto' ? src : qualities.find((item) => item.trackId === quality)?.src;
    setSelectedQuality(quality);

    const video = videoRef.current;
    if (!video || !nextSrc || nextSrc === activeSrc) return;

    pendingQualityChangeRef.current = { resume: !video.paused, time: video.currentTime };
    setCanPlay(false);
    setActiveSrc(nextSrc);
  };

  const changePlaybackRate = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
  };

  const changeVolume = (value: number) => {
    setVolume(value);
    if (value > 0) previousVolumeRef.current = value;
    if (value > 0) setShowSoundPrompt(false);
    if (videoRef.current) {
      videoRef.current.muted = false;
      videoRef.current.volume = value;
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;

    if (video.muted || volume === 0) {
      const restoredVolume = previousVolumeRef.current || 0.58;
      video.muted = false;
      video.volume = restoredVolume;
      setVolume(restoredVolume);
      setShowSoundPrompt(false);
    } else {
      previousVolumeRef.current = volume;
      video.muted = true;
      setVolume(0);
    }
  };

  const enableSound = async () => {
    const video = videoRef.current;
    if (!video) return;

    const restoredVolume = previousVolumeRef.current || 0.58;
    video.muted = false;
    video.volume = restoredVolume;
    setVolume(restoredVolume);
    setShowSoundPrompt(false);

    if (video.paused) {
      try {
        await video.play();
      } catch (error) {
        console.error('Failed to resume video with sound.', error);
      }
    }
  };

  const toggleFullscreen = async () => {
    if (getFullscreenElement()) {
      restoringOrientationRef.current = true;
      const restorePortrait = orientationBeforeFullscreenRef.current === 'portrait';
      await (restorePortrait ? lockPortraitOrientation() : lockLandscapeOrientation());
      await exitPlayerFullscreen();
      window.setTimeout(() => {
        unlockOrientation();
        restoringOrientationRef.current = false;
      }, 500);
    }
    else {
      const rotateToLandscape = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
      orientationBeforeFullscreenRef.current = screen.orientation.type.startsWith('portrait')
        || (!screen.orientation.type && window.innerHeight >= window.innerWidth)
        ? 'portrait'
        : 'landscape';
      requestedOrientationRef.current = rotateToLandscape ? 'landscape' : 'auto';
      unlockOrientation();
      const player = containerRef.current;
      if (player) {
        await requestPlayerFullscreen(player);
        if (rotateToLandscape) {
          const locked = await lockLandscapeOrientation();
          if (!locked) {
            window.setTimeout(() => {
              if (requestedOrientationRef.current === 'landscape' && getFullscreenElement() === player) {
                void lockLandscapeOrientation();
              }
            }, 250);
          }
        }
      }
    }
  };

  const enterPortraitFullscreen = async () => {
    const player = containerRef.current;
    if (!player) return;

    try {
      orientationBeforeFullscreenRef.current = screen.orientation.type.startsWith('portrait')
        || (!screen.orientation.type && window.innerHeight >= window.innerWidth)
        ? 'portrait'
        : 'landscape';
      requestedOrientationRef.current = 'portrait';
      if (!getFullscreenElement()) await requestPlayerFullscreen(player);
      const locked = await lockPortraitOrientation();
      if (!locked) {
        window.setTimeout(() => {
          if (requestedOrientationRef.current === 'portrait' && getFullscreenElement() === player) {
            void lockPortraitOrientation();
          }
        }, 250);
      }
    } catch (error) {
      if (!getFullscreenElement()) {
        console.error('Failed to enter portrait fullscreen mode.', error);
      }
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, button, [contenteditable="true"]')) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const key = event.key.toLowerCase();
      const preventAndRun = (action: () => void) => {
        event.preventDefault();
        action();
      };

      if (event.code === 'Space' || key === 'k') {
        event.preventDefault();
        if (!event.repeat) void togglePlay();
      } else if (key === 'arrowleft') {
        preventAndRun(() => seek(currentTime - 5));
      } else if (key === 'arrowright') {
        preventAndRun(() => seek(currentTime + 5));
      } else if (key === 'j') {
        preventAndRun(() => seek(currentTime - 10));
      } else if (key === 'l') {
        preventAndRun(() => seek(currentTime + 10));
      } else if (key === 'arrowup') {
        preventAndRun(() => changeVolume(Math.min(1, volume + 0.05)));
      } else if (key === 'arrowdown') {
        preventAndRun(() => changeVolume(Math.max(0, volume - 0.05)));
      } else if (key === 'm') {
        event.preventDefault();
        if (!event.repeat) toggleMute();
      } else if (key === 'f') {
        event.preventDefault();
        if (!event.repeat) void toggleFullscreen();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const clearControlsHideTimeout = useCallback(() => {
    if (controlsHideTimeoutRef.current === null) return;
    window.clearTimeout(controlsHideTimeoutRef.current);
    controlsHideTimeoutRef.current = null;
  }, []);

  const scheduleControlsHide = useCallback(() => {
    clearControlsHideTimeout();
    if (!playing || settingsOpen) return;

    controlsHideTimeoutRef.current = window.setTimeout(() => {
      controlsHideTimeoutRef.current = null;
      controlsManuallyHiddenRef.current = false;
      setControlsVisible(false);
    }, 2200);
  }, [clearControlsHideTimeout, playing, settingsOpen]);

  useEffect(() => {
    if (!playing || settingsOpen) {
      clearControlsHideTimeout();
      if (!controlsManuallyHiddenRef.current) setControlsVisible(true);
      return;
    }

    if (controlsVisible) scheduleControlsHide();
    return clearControlsHideTimeout;
  }, [clearControlsHideTimeout, controlsVisible, playing, scheduleControlsHide, settingsOpen]);

  const handlePlayerClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, input, a, [role="menu"], [role="dialog"]')) return;

    if (window.matchMedia('(max-width: 800px), (hover: none)').matches) {
      setControlsVisible((current) => {
        controlsManuallyHiddenRef.current = current;
        return !current;
      });
      return;
    }

    void togglePlay();
  };

  const handlePlayerDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('button, input, a, [role="menu"], [role="dialog"]')) return;
    if (!window.matchMedia('(max-width: 800px), (hover: none)').matches) return;

    event.preventDefault();
    controlsManuallyHiddenRef.current = true;
    setControlsVisible(false);
  };

  const resetPlayerDrag = () => {
    dragStartYRef.current = null;
    dragDistanceRef.current = 0;
    setDragStartHeight(null);
    setDraggingPlayer(false);
    setDragOffset(0);
  };

  const handlePlayerPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (event.pointerType !== 'touch' || getFullscreenElement() || target.closest('button, input, a, [role="menu"], [role="dialog"]')) return;

    dragStartYRef.current = event.clientY;
    dragDistanceRef.current = 0;
    setDragStartHeight(event.currentTarget.getBoundingClientRect().height);
    setDraggingPlayer(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePlayerPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch') {
      controlsManuallyHiddenRef.current = false;
      setControlsVisible(true);
      scheduleControlsHide();
      return;
    }
    if (dragStartYRef.current === null) return;
    const distance = Math.max(0, event.clientY - dragStartYRef.current);
    dragDistanceRef.current = distance;
    setDragOffset(Math.min(distance, 150));
    if (distance > 4) event.preventDefault();
  };

  const handlePlayerPointerLeave = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch' || !playing || settingsOpen) return;
    clearControlsHideTimeout();
    controlsManuallyHiddenRef.current = false;
    setControlsVisible(false);
  };

  const handlePlayerPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const shouldOpenFullscreen = dragDistanceRef.current >= 72;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    resetPlayerDrag();

    if (shouldOpenFullscreen) {
      suppressClickRef.current = true;
      requestAnimationFrame(() => {
        suppressClickRef.current = false;
      });
      void enterPortraitFullscreen();
    }
  };

  return (
    <div
      className={`video-player${controlsVisible ? ' are-controls-visible' : ''}${draggingPlayer ? ' is-dragging' : ''}${fullscreen && infoPanelOpen ? ' has-info-panel' : ''}`}
      ref={containerRef}
      style={dragOffset > 0 && dragStartHeight ? {
        aspectRatio: 'auto',
        height: `${dragStartHeight + dragOffset}px`,
      } : undefined}
      aria-label="Видеоплеер"
      aria-keyshortcuts="Space K ArrowLeft ArrowRight J L ArrowUp ArrowDown M F"
      onClick={handlePlayerClick}
      onContextMenu={(event) => {
        if (!onCopyEmbed) return;
        event.preventDefault();
        const bounds = event.currentTarget.getBoundingClientRect();
        setContextMenu({
          x: Math.max(0, Math.min(event.clientX - bounds.left, bounds.width - 230)),
          y: Math.max(0, Math.min(event.clientY - bounds.top, bounds.height - 52)),
        });
      }}
      onDoubleClick={handlePlayerDoubleClick}
      onPointerCancel={resetPlayerDrag}
      onPointerDown={handlePlayerPointerDown}
      onPointerLeave={handlePlayerPointerLeave}
      onPointerMove={handlePlayerPointerMove}
      onPointerUp={handlePlayerPointerUp}
    >
      {contextMenu && onCopyEmbed && (
        <div className="video-player__context-menu" role="menu" style={{ left: contextMenu.x, top: contextMenu.y }}>
          <button type="button" role="menuitem" autoFocus onClick={() => { onCopyEmbed(); setContextMenu(null); }}>Копировать код плеера</button>
        </div>
      )}
      {activeSrc ? (
        <video
          ref={videoRef}
          src={activeSrc?.endsWith('.m3u8') ? undefined : activeSrc}
          poster={poster}
          preload="metadata"
          playsInline
          onCanPlay={(event) => {
            setCanPlay(true);
            if (scrubbingRef.current) return;
            const pending = pendingQualityChangeRef.current;
            pendingQualityChangeRef.current = null;
            const shouldPlay = pending ? pending.resume : autoPlay;

            if (shouldPlay && event.currentTarget.paused) {
              const video = event.currentTarget;
              void video.play()
                .then(() => setShowSoundPrompt(video.muted || video.volume === 0))
                .catch(async () => {
                  video.muted = true;
                  setVolume(0);
                  try {
                    await video.play();
                    setShowSoundPrompt(true);
                  } catch (error) {
                    console.error('Failed to start video playback automatically.', error);
                  }
                });
            }
          }}
          onDurationChange={(event) => setDuration(event.currentTarget.duration || fallbackDuration)}
          onEnded={() => {
            setEnded(true);
            setPlaying(false);
            setSettingsOpen(false);
          }}
          onLoadedMetadata={(event) => {
            // Safari may delay canplay until after the user requests playback.
            // Metadata availability is enough to enable the play gesture.
            setCanPlay(true);
            event.currentTarget.volume = volume;
            event.currentTarget.playbackRate = playbackRate;
            setDuration(event.currentTarget.duration || fallbackDuration);
            const pending = pendingQualityChangeRef.current;
            if (pending) {
              event.currentTarget.currentTime = Math.min(pending.time, event.currentTarget.duration || pending.time);
              setCurrentTime(event.currentTarget.currentTime);
            }
          }}
          onLoadedData={() => setCanPlay(true)}
          onError={() => setCanPlay(false)}
          onPause={() => setPlaying(false)}
          onPlay={() => {
            setEnded(false);
            setPlaying(true);
          }}
          onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        />
      ) : poster ? (
        <img className="video-player__poster" src={poster} alt="" />
      ) : null}

      <div className="video-player__heading">
        <strong>{title}</strong>
        {description && (
          <button
            className="video-player__heading-description"
            type="button"
            aria-label="Открыть описание"
            onClick={() => {
              if (fullscreen && infoPanel) setInfoPanelOpen(true);
            }}
          >
            {description}
          </button>
        )}
      </div>

      {infoPanel && (
        <FullscreenInfoPanel
          open={fullscreen && infoPanelOpen}
          title={infoPanel.title}
          onClose={() => setInfoPanelOpen(false)}
        >
          {infoPanel.content}
        </FullscreenInfoPanel>
      )}

      {showSoundPrompt && (
        <button className="video-player__sound-prompt" type="button" onClick={() => void enableSound()}>
          <span className="video-player__sound-prompt-icon" aria-hidden="true">
            <img src="/assets/video-player/volume.svg" alt="" />
          </span>
          <span>ВКЛЮЧИТЬ ЗВУК</span>
        </button>
      )}

      {canPlay && !playing && !ended && (
        <button
          className="video-player__center-play"
          type="button"
          aria-label="Воспроизвести"
          aria-keyshortcuts="Space K"
          onClick={togglePlay}
        >
          <img src="/assets/video-player/play.svg" alt="" />
        </button>
      )}

      {ended && nextEpisode && (
        <NextEpisodeOverlay
          poster={nextEpisode.poster}
          title={nextEpisode.title}
          onCancel={() => setEnded(false)}
          onWatch={onNextEpisode}
        />
      )}

      <VideoPlayerControls
        canPlay={canPlay}
        videoId={typeof videoId === 'number' ? videoId : videoId ? Number(videoId) || undefined : undefined}
        author={author}
        currentTime={currentTime}
        duration={duration}
        fullscreen={fullscreen}
        playing={playing}
        playbackRate={playbackRate}
        qualities={qualities}
        selectedQuality={selectedQuality}
        settingsOpen={settingsOpen}
        volume={volume}
        onFullscreen={toggleFullscreen}
        onCopyEmbed={onCopyEmbed}
        onPlay={togglePlay}
        onPlaybackRate={changePlaybackRate}
        onQuality={changeQuality}
        onScrubEnd={() => void finishScrubbing()}
        onScrubStart={startScrubbing}
        onSeek={seek}
        onSettings={() => setSettingsOpen((open) => !open)}
        onVolume={changeVolume}
      />
    </div>
  );
};
