import { Link } from 'react-router-dom';
import type { PlaylistItem } from '../../api/kiqApi';

type PlaylistCardProps = {
  playlist: PlaylistItem;
};

export const PlaylistCard = ({ playlist }: PlaylistCardProps) => {
  const thumbnail = playlist.thumbnail_url || '/assets/video-thumb-source.png';
  const href = `/playlists/${playlist.id}`;

  return (
    <Link to={href} className="playlist-card" aria-label={playlist.title}>
      <div className="playlist-card__thumb">
        <img src={thumbnail} alt="" loading="lazy" />
        <div className="playlist-card__count">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 6h16M4 10h16M4 14h10" />
          </svg>
          <span>{playlist.video_count} видео</span>
        </div>
        {!playlist.is_public && (
          <span className="playlist-card__private" aria-label="Приватный плейлист">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M18 8h-1V6A5 5 0 007 6v2H6a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V10a2 2 0 00-2-2zm-6 9a2 2 0 110-4 2 2 0 010 4zm3.1-9H8.9V6a3.1 3.1 0 016.2 0v2z" />
            </svg>
          </span>
        )}
      </div>
      <div className="playlist-card__info">
        <p className="playlist-card__title">{playlist.title}</p>
        {playlist.description && (
          <p className="playlist-card__desc">{playlist.description}</p>
        )}
      </div>
    </Link>
  );
};
