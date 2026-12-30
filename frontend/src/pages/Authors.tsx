import { useEffect, useState } from 'react';
import { kiqApi, type AuthorSummary } from '../api/kiqApi';
import { MakerCard } from '../components/authors/MakerCard';
import { EmptyState } from '../components/common/EmptyState';
import { channelPath } from '../types/navigation';
import { avatarForSize } from '../utils/avatarUrl';

export const Authors = () => {
  const [authors, setAuthors] = useState<AuthorSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    kiqApi.getAuthors(100)
      .then((items) => {
        if (!active) return;
        setAuthors(items);
      })
      .catch(() => {
        if (active) setError('Не удалось загрузить авторов');
      })
      .finally(() => {
        if (active) setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="authors-page">
      <h1>Авторы</h1>

      {!loaded && (
        <div className="authors-page__grid authors-page__grid--skeleton" role="status" aria-label="Загрузка авторов">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="author-card-skeleton" key={index}>
              <div className="author-card-skeleton__line" />
              <div className="author-card-skeleton__line author-card-skeleton__line--short" />
            </div>
          ))}
        </div>
      )}
      {error && <p className="authors-page__status" role="alert">{error}</p>}

      {loaded && !error && authors.length === 0 && (
        <EmptyState
          kind="generic"
          title="Авторов пока нет :("
          hideVisual
        />
      )}

      {authors.length > 0 && (
        <div className="authors-page__grid">
          {authors.map((author) => (
            <MakerCard
              key={author.id}
              name={author.display_name || author.username || 'Автор'}
              role={`@${author.username}`}
              image={avatarForSize(author.avatar_url, 256) || '/assets/profile/profile-avatar.png'}
              isTrusted={author.is_trusted}
              href={channelPath(author.username!)}
            />
          ))}
        </div>
      )}
    </section>
  );
};
