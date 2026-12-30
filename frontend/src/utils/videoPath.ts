import type { VideoItem } from '../api/kiqApi';

// Internal numeric IDs remain unchanged; public links prefer the stable UUID.
export const videoPath = (video: Pick<VideoItem, 'id' | 'public_uuid'>): string =>
  `/video/${video.public_uuid || video.id}`;

export const videoShareURL = (video: Pick<VideoItem, 'id' | 'public_uuid'>): string =>
  `${window.location.origin}${videoPath(video)}`;
