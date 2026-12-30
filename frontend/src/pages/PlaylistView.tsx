import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { kiqApi, type PlaylistItem } from '../api/kiqApi';
import { EmptyState } from '../components/common/EmptyState';
import { PageSkeleton } from '../components/common/PageSkeleton';
import { TrustedBadge } from '../components/common/TrustedBadge';

export const PlaylistViewPage = () => {
  const { playlistId } = useParams<{ playlistId: string }>();
  const navigate = useNavigate();
  const [playlist, setPlaylist] = useState<PlaylistItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [isOwner, setIsOwner] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      const id = Number(playlistId);
      if (!Number.isSafeInteger(id) || id <= 0) { setNotFound(true); setLoading(false); return; }
      setLoading(true); setNotFound(false);
      Promise.all([kiqApi.getPlaylist(id), kiqApi.restoreSession().catch(() => null)])
        .then(([pl, me]) => { if (active) { setPlaylist(pl); setIsOwner(me?.id === pl.user_id); } })
        .catch(() => { if (active) setNotFound(true); })
        .finally(() => { if (active) setLoading(false); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [playlistId]);

  const handleDelete = async () => {
    if (!playlist) return;
    if (!window.confirm('Удалить плейлист? Это действие необратимо.')) return;
    try {
      await kiqApi.deletePlaylist(playlist.id);
      navigate(-1);
    } catch {
      alert('Не удалось удалить плейлист');
    }
  };

  if (loading) {
    return <div className="playlist-page"><PageSkeleton variant="playlist" /></div>;
  }

  if (notFound || !playlist) {
    return <div className="playlist-page playlist-page--loading">Плейлист не найден</div>;
  }

  const videos = playlist.videos ?? [];
  const thumbnail = playlist.thumbnail_url || (videos[0]?.thumbnail_url) || '/assets/video-thumb-source.png';

  return (
    <div className="playlist-page">
      <div className="playlist-hero">
        <div className="playlist-hero__thumb">
          <img src={thumbnail} alt="" />
          {!playlist.is_public && (
            <span className="playlist-hero__private">Приватный</span>
          )}
        </div>
        <div className="playlist-hero__info">
          <h1 className="playlist-hero__title">{playlist.title}</h1>
          {playlist.description && (
            <p className="playlist-hero__desc">{playlist.description}</p>
          )}
          <span className="playlist-hero__count">{videos.length} видео</span>
          {isOwner && (
            <div className="playlist-hero__actions">
              <button
                type="button"
                className="btn btn--danger"
                onClick={handleDelete}
              >
                Удалить плейлист
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="playlist-videos">
        {videos.length === 0 ? (
          <EmptyState kind="playlist" title="Плейлист пуст" compact />
        ) : (
          <ol className="playlist-video-list">
            {videos.map((v, index) => (
              <li key={v.video_id} className="playlist-video-item">
                <span className="playlist-video-item__index">{index + 1}</span>
                <Link
                  to={`/video/${v.public_uuid || v.video_id}`}
                  className="playlist-video-item__thumb"
                >
                  <img src={v.thumbnail_url || '/assets/video-thumb-source.png'} alt="" loading="lazy" />
                  <span className="playlist-video-item__duration">{v.duration}</span>
                </Link>
                <div className="playlist-video-item__info">
                  <Link to={`/video/${v.public_uuid || v.video_id}`} className="playlist-video-item__title">
                    {v.title}
                  </Link>
                  <p className="playlist-video-item__author">
                    <span className={v.author_is_trusted ? 'trusted-name' : undefined}>{v.author_name}</span>
                    {v.author_is_trusted && <TrustedBadge size={14} />}
                  </p>
                  <p className="playlist-video-item__views">{Number(v.views_count).toLocaleString('ru-RU')} просмотров</p>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    className="playlist-video-item__remove"
                    title="Убрать из плейлиста"
                    onClick={async () => {
                      try {
                        await kiqApi.removeVideoFromPlaylist(playlist.id, v.video_id);
                        setPlaylist((prev) => prev ? {
                          ...prev,
                          videos: prev.videos?.filter((x) => x.video_id !== v.video_id),
                          video_count: (prev.video_count ?? 1) - 1,
                        } : null);
                      } catch {
                        alert('Не удалось убрать видео');
                      }
                    }}
                  >
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};
