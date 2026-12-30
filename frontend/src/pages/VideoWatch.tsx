import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { ApiError, kiqApi, type VideoItem } from '../api/kiqApi';
import { VideoCard } from '../components/home/VideoCard';
import { PageSkeleton } from '../components/common/PageSkeleton';
import { useToast } from '../components/common/ToastContext';
import { VideoPlayer } from '../components/video-player';
import { ChannelInfo, ShareButton, ShareSheet, SubscribeButton, VideoReactions } from '../components/video-watch';
import { PublishedComments } from '../components/video-watch/PublishedComments';
import { channelEditPath, channelPath } from '../types/navigation';
import { avatarForSize } from '../utils/avatarUrl';

const VIEW_COOLDOWN_MS = 30 * 60 * 1000;
const pendingViewRegistrations = new Set<number>();

const registerVideoViewOnce = async (videoId: number) => {
  if (typeof window === 'undefined' || pendingViewRegistrations.has(videoId)) return null;

  const key = `kiq-video-view:${videoId}`;
  const now = Date.now();
  const lastRegisteredAt = Number(window.sessionStorage.getItem(key) || 0);

  if (Number.isFinite(lastRegisteredAt) && now - lastRegisteredAt < VIEW_COOLDOWN_MS) {
    return null;
  }

  pendingViewRegistrations.add(videoId);
  window.sessionStorage.setItem(key, String(now));

  try {
    return await kiqApi.registerVideoView(videoId);
  } catch {
    window.sessionStorage.removeItem(key);
    return null;
  } finally {
    pendingViewRegistrations.delete(videoId);
  }
};

export const VideoWatchPage = () => {
  const { videoId = '' } = useParams();
  const [resolvedId, setResolvedId] = useState<number | null>(null);
  const [resolutionError, setResolutionError] = useState(false);

  useEffect(() => {
    let active = true;
    setResolvedId(null);
    setResolutionError(false);
    if (/^[1-9][0-9]*$/.test(videoId)) {
      setResolvedId(Number(videoId));
    } else if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(videoId)) {
      void kiqApi.resolveVideoUUID(videoId).then(({ id }) => {
        if (active) setResolvedId(id);
      }).catch(() => {
        if (active) setResolutionError(true);
      });
    } else {
      setResolutionError(true);
    }
    return () => { active = false; };
  }, [videoId]);

  if (resolutionError) return <section className="video-section"><h1>Видео недоступно</h1></section>;
  if (resolvedId === null) return <div className="video-watch-page"><PageSkeleton variant="video" /></div>;
  return <VideoWatch key={resolvedId} id={resolvedId} />;
};

const VideoWatch = ({ id }: { id: number }) => {
  const { showToast } = useToast();
  const [video, setVideo] = useState<VideoItem | null>(null);
  const [related, setRelated] = useState<VideoItem[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [viewerId, setViewerId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    let privateObjectUrl = '';

    const load = async () => {
      setLoading(true);
      setError('');

      try {
        const profile = await kiqApi.restoreSession().catch(() => null);
        if (!active) return;
        setViewerId(profile?.id ?? null);

        let item = await kiqApi.getVideoById(id);
        if (!active) return;

        if (item.visibility === 'private') {
          const blob = await kiqApi.fetchPrivateVideo(id);
          if (!active) return;
          privateObjectUrl = URL.createObjectURL(blob);
          item = { ...item, video_url: privateObjectUrl };
        }

        setVideo(item);

        void registerVideoViewOnce(id).then((result) => {
          if (!active || !result) return;
          setVideo((current) => current && current.id === id
            ? { ...current, views_count: result.views_count }
            : current);
        });

        if (item.visibility === 'private') {
          setRelated([]);
        } else {
          const other = await kiqApi.getRelatedVideos(id, item.author.id, 6).catch(() => []);
          if (active) setRelated(other);
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiError && err.status === 404
            ? 'Видео недоступно. Возможно, автор ограничил к нему доступ.'
            : 'Не удалось загрузить видео. Попробуйте обновить страницу.',
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
      if (privateObjectUrl) URL.revokeObjectURL(privateObjectUrl);
    };
  }, [id]);

  if (loading) {
    return <div className="video-watch-page"><PageSkeleton variant="video" /></div>;
  }

  if (!video || error) {
    return (
      <section className="video-section">
        <h1>Видео недоступно</h1>
        <p role="alert">{error}</p>
        <Link to="/video">Вернуться к видео</Link>
      </section>
    );
  }

  const author = {
    avatar: avatarForSize(video.author.avatar_url, 128) || '/assets/avatar.png',
    href: video.author.username ? channelPath(video.author.username) : undefined,
    name: video.author.display_name || video.author.username || 'Автор',
    isTrusted: video.author.is_trusted,
  };

  return (
    <div className="video-watch-page">
      <div className={`video-watch__layout${video.visibility === 'private' ? ' video-watch__layout--single' : ''}`}>
        <main className="video-watch__main">
          <VideoPlayer
            src={video.stream_url || video.video_url}
            poster={video.preview_urls?.['1280'] || video.thumbnail_url || '/assets/video-placeholder.svg'}
            title={video.title}
            videoId={id}
            onCopyEmbed={video.visibility === 'private' ? undefined : () => {
              const url = `${window.location.origin}/embed/${video.public_uuid || video.id}`;
              const code = `<iframe src="${url}" title="KIQ Cast" width="640" height="360" allow="fullscreen; picture-in-picture" allowfullscreen></iframe>`;
              if (!navigator.clipboard?.writeText) { showToast('Не удалось скопировать код плеера'); return; }
              void navigator.clipboard.writeText(code).then(() => showToast('Код плеера скопирован')).catch(() => showToast('Не удалось скопировать код плеера'));
            }}
            author={author}
            description={video.description || ''}
            qualities={video.stream_url ? [
              { label: 'Авто', trackId: 1, src: video.stream_url },
              ...['360p', '720p', '1080p'].filter((level) => Boolean(video.quality_urls?.[level])).map((level, index) => ({ label: level, trackId: index + 2, src: video.quality_urls![level] })),
              { label: 'Оригинал', trackId: 5, src: video.video_url },
            ] : [{ label: 'Оригинал', trackId: 1, src: video.video_url }]}
          />

          <section className="video-watch__details">
            <h1>{video.title}</h1>
            <p className="video-watch__meta">
              {video.views_count} просмотров
              <span aria-hidden="true">·</span>
              {new Date(video.created_at).toLocaleDateString('ru-RU')}
              <span aria-hidden="true">·</span>
              {video.age_rating === 'unrated' ? 'Без возрастной маркировки' : video.age_rating}
              {video.series_title && (
                <>
                  <span aria-hidden="true">·</span>
                  {video.series_title} · Сезон {video.season_number}, выпуск {video.episode_number}
                </>
              )}
              {video.visibility !== 'public' && (
                <>
                  <span aria-hidden="true">·</span>
                  {video.visibility === 'unlisted' ? 'Доступ по ссылке' : 'Только вы'}
                </>
              )}
            </p>

            <div className="video-watch__actions">
              <div className="video-watch__author-actions">
                <ChannelInfo
                  {...author}
                  subscribers={video.author.username ? `@${video.author.username}` : 'Автор'}
                  isTrusted={video.author.is_trusted}
                />
                {viewerId === video.author.id && video.author.username ? (
                  <Link
                    className="video-subscribe video-subscribe--edit"
                    to={channelEditPath(video.author.username)}
                  >
                    <Pencil size={16} aria-hidden="true" />
                    <span>Редактировать</span>
                  </Link>
                ) : (
                  <SubscribeButton userId={video.author.id} />
                )}
              </div>

              {video.visibility !== 'private' && (
                <div className="video-watch__engagement">
                  <VideoReactions videoId={id} />
                  <ShareButton />
                </div>
              )}
            </div>

            {video.description && (
              <p className="video-watch__description-text">{video.description}</p>
            )}

            {video.visibility !== 'private' && <PublishedComments videoId={id} />}
          </section>
        </main>

        {video.visibility !== 'private' && (
          <aside className="video-watch__next">
            <section className="video-watch__recommendation-section">
              <h2>Другие видео</h2>
              <div className="video-watch__recommendations">
                {related.map((item) => (
                  <VideoCard
                    key={item.id}
                    title={item.title}
                    thumbnail={item.thumbnail_url || '/assets/video-placeholder.svg'}
                    avatar={avatarForSize(item.author.avatar_url, 64) || '/assets/avatar.png'}
                    author={item.author.display_name || item.author.username || 'Автор'}
                    authorHref={item.author.username ? channelPath(item.author.username) : undefined}
                    isTrusted={item.author.is_trusted}
                    duration={item.duration}
                    views={item.views_count}
                    publishedAt={new Date(item.created_at)}
                    href={`/video/${item.public_uuid || item.id}`}
                  />
                ))}
              </div>
              {related.length === 0 && <p className="video-watch__recommendations-empty">Других видео пока нет.</p>}
            </section>
          </aside>
        )}
      </div>

      <ShareSheet />
    </div>
  );
};
