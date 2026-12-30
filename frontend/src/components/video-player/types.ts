import type { ReactNode } from 'react';

export type VideoPlayerProps = {
  author?: {
    avatar: string;
    href?: string;
    name: string;
    isTrusted?: boolean;
  };
  autoPlay?: boolean;
  description?: string;
  duration?: number;
  infoPanel?: {
    content: ReactNode;
    title: ReactNode;
  };
  nextEpisode?: {
    poster?: string;
    title: string;
  };
  onNextEpisode?: () => void;
  onCopyEmbed?: () => void;
  poster?: string;
  qualities?: VideoQuality[];
  src?: string;
  title: string;
  videoId?: string | number;
};

export type VideoQuality = {
  label: string;
  src: string;
  trackId: number;
};
