import { useEffect, useRef, useState } from 'react';

type VideoPlayerProgressProps = {
  canPlay: boolean;
  currentTime: number;
  duration: number;
  onScrubEnd: () => void;
  onScrubStart: () => void;
  onSeek: (time: number) => void;
};

export const VideoPlayerProgress = ({ canPlay, currentTime, duration, onScrubEnd, onScrubStart, onSeek }: VideoPlayerProgressProps) => {
  const frameRef = useRef<number | null>(null);
  const hapticsActiveRef = useRef(false);
  const lastHapticSecondRef = useRef<number | null>(null);
  const pendingTimeRef = useRef(currentTime);
  const [dragging, setDragging] = useState(false);
  const [scrubTime, setScrubTime] = useState(currentTime);

  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
  }, []);

  const vibrate = (duration: number) => {
    if ('vibrate' in navigator) navigator.vibrate(duration);
  };

  const seekSmoothly = (time: number) => {
    pendingTimeRef.current = time;
    setScrubTime(time);
    const second = Math.floor(time);
    if (hapticsActiveRef.current && second !== lastHapticSecondRef.current) {
      lastHapticSecondRef.current = second;
      vibrate(4);
    }
    if (frameRef.current !== null) return;

    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      onSeek(pendingTimeRef.current);
    });
  };

  const finishScrubbing = () => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    onSeek(pendingTimeRef.current);
    hapticsActiveRef.current = false;
    lastHapticSecondRef.current = null;
    setDragging(false);
    onScrubEnd();
  };

  const displayedTime = dragging ? scrubTime : currentTime;
  const progress = duration > 0 ? Math.min(100, (displayedTime / duration) * 100) : 0;

  return (
    <div className={`video-player__progress${dragging ? ' is-scrubbing' : ''}`}>
      <span style={{ width: `${progress}%` }} />
      <input
        type="range"
        min="0"
        max={duration}
        step="0.01"
        value={displayedTime}
        aria-label="Перемотка видео"
        disabled={!canPlay}
        onChange={(event) => seekSmoothly(Number(event.currentTarget.value))}
        onPointerDown={(event) => {
          pendingTimeRef.current = displayedTime;
          onScrubStart();
          event.currentTarget.setPointerCapture(event.pointerId);
          hapticsActiveRef.current = event.pointerType === 'touch'
            || window.matchMedia('(max-width: 800px), (hover: none) and (pointer: coarse)').matches;
          lastHapticSecondRef.current = Math.floor(displayedTime);
          if (hapticsActiveRef.current) vibrate(10);
          setDragging(true);
        }}
        onPointerUp={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
          finishScrubbing();
        }}
        onPointerCancel={finishScrubbing}
      />
    </div>
  );
};
