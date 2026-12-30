import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { kiqApi, type VideoItem } from '../api/kiqApi';
import { VideoPlayer } from '../components/video-player';
import '../styles/embed-video.css';

export const EmbedVideoPage = () => {
  const { videoId = '' } = useParams();
  const [video, setVideo] = useState<VideoItem | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setVideo(null);
    setError(false);
    const load = async () => {
      try {
        let id: number;
        if (/^[1-9][0-9]*$/.test(videoId)) id = Number(videoId);
        else if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(videoId)) id = (await kiqApi.resolveVideoUUID(videoId)).id;
        else throw new Error('Invalid video ID');
        const item = await kiqApi.getVideoById(id);
        if (item.visibility === 'private' || item.status !== 'ready') throw new Error('Video unavailable');
        if (active) setVideo(item);
      } catch {
        if (active) setError(true);
      }
    };
    void load();
    return () => { active = false; };
  }, [videoId]);

  if (!video) return <div className="embed-video__state" role="status">{error ? 'Видео недоступно' : 'Загрузка видео…'}</div>;
  return <div className="embed-video"><VideoPlayer
    src={video.stream_url || video.video_url}
    poster={video.preview_urls?.['1280'] || video.thumbnail_url || undefined}
    title={video.title}
    qualities={video.stream_url ? [
      { label: 'Авто', trackId: 1, src: video.stream_url },
      ...['360p', '720p', '1080p'].filter((level) => Boolean(video.quality_urls?.[level])).map((level, index) => ({ label: level, trackId: index + 2, src: video.quality_urls![level] })),
      { label: 'Оригинал', trackId: 5, src: video.video_url },
    ] : [{ label: 'Оригинал', trackId: 1, src: video.video_url }]}
  /></div>;
};
