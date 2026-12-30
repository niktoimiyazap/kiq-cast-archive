import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { kiqApi, type VideoItem } from '../../api/kiqApi';
import { EmptyState } from '../common/EmptyState';
import { channelPath } from '../../types/navigation';
import { avatarForSize } from '../../utils/avatarUrl';
import { SectionTitle } from './SectionTitle';
import { VideoCard } from './VideoCard';

type VideoFilter = 'new' | 'old' | 'popular';

const filters: { id: VideoFilter; label: string }[] = [
  { id: 'new', label: 'Новые' },
  { id: 'old', label: 'Старые' },
  { id: 'popular', label: 'Популярные' },
];

export const VideoGrid = ({
  showFilters = false,
  title = 'Популярное',
}: {
  showFilters?: boolean;
  title?: string;
}) => {
  const [filter, setFilter] = useState<VideoFilter>('new');
  const [items, setItems] = useState<VideoItem[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const [params] = useSearchParams();
  const search = params.get('q') || '';

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!filterMenuRef.current?.contains(event.target as Node)) setFilterMenuOpen(false);
    };

    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');

      kiqApi.getVideos(filter, 100, search)
        .then((data) => {
          if (active) setItems(data);
        })
        .catch(() => {
          if (active) {
            setError('Не удалось загрузить видео');
            setItems([]);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [filter, search, revision]);

  const emptyKind = search ? 'search' : 'video';
  const emptyTitle = search ? 'Ничего не найдено' : 'Видео ещё не опубликованы';

  return (
    <section className="video-section">
      <div className="video-section__header">
        <SectionTitle title={search ? `Поиск: ${search}` : title} />

        {showFilters && (
          <>
            <div className="video-filters" aria-label="Сортировка видео">
              {filters.map((item) => (
                <button
                  className="video-filters__button"
                  key={item.id}
                  aria-pressed={filter === item.id}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="video-sort" ref={filterMenuRef}>
              <button
                className="video-sort__trigger"
                type="button"
                aria-haspopup="menu"
                aria-expanded={filterMenuOpen}
                onClick={() => setFilterMenuOpen((open) => !open)}
              >
                <span>{filters.find((item) => item.id === filter)?.label}</span>
                <ChevronDown size={16} aria-hidden="true" />
              </button>
              <div
                className={`video-sort__menu${filterMenuOpen ? ' video-sort__menu--open' : ''}`}
                role="menu"
                aria-hidden={!filterMenuOpen}
              >
                {filters.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={filter === item.id}
                    tabIndex={filterMenuOpen ? 0 : -1}
                    onClick={() => {
                      setFilter(item.id);
                      setFilterMenuOpen(false);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {loading ? (
        <div className="video-grid video-grid--skeleton" role="status" aria-label="Загрузка видео">
          {Array.from({ length: 8 }, (_, index) => (
            <div className="video-card-skeleton" key={index}>
              <div className="video-card-skeleton__thumb" />
              <div className="video-card-skeleton__details">
                <div className="video-card-skeleton__avatar" />
                <div className="video-card-skeleton__copy">
                  <div className="video-card-skeleton__line" />
                  <div className="video-card-skeleton__line video-card-skeleton__line--short" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <EmptyState
          kind="generic"
          title={error}
          compact
          action={<button onClick={() => setRevision((value) => value + 1)}>Повторить</button>}
        />
      ) : items.length === 0 ? (
        <EmptyState kind={emptyKind} title={emptyTitle} />
      ) : (
        <div className="video-grid">
          {items.map((video) => (
            <VideoCard
              key={video.id}
              title={video.title}
              author={video.author.display_name || video.author.username || 'Автор'}
              authorHref={video.author.username ? channelPath(video.author.username) : undefined}
              avatar={avatarForSize(video.author.avatar_url, 64) || '/assets/avatar.png'}
              isTrusted={video.author.is_trusted}
              views={video.views_count}
              duration={video.duration}
              publishedAt={new Date(video.created_at)}
              thumbnail={video.thumbnail_url || '/assets/video-placeholder.svg'}
              href={`/video/${video.public_uuid || video.id}`}
            />
          ))}
        </div>
      )}
    </section>
  );
};
