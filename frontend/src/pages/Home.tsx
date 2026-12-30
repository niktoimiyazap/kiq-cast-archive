import { useEffect, useState } from 'react';
import { EmptyState } from '../components/common/EmptyState';
import { HeroBanner } from '../components/home/HeroBanner';
import { SectionTitle } from '../components/home/SectionTitle';
import { VideoCard } from '../components/home/VideoCard';
import { kiqApi, type VideoItem } from '../api/kiqApi';
import { channelPath } from '../types/navigation';
import { avatarForSize } from '../utils/avatarUrl';

export const Home = () => {
  const [recommendations, setRecommendations] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    kiqApi.getRecommendations(24)
      .then((items) => { if (active) setRecommendations(items); })
      .catch(() => { if (active) setError('Не удалось загрузить рекомендации. Обновите страницу.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <HeroBanner />
      <section className="video-section">
        <div className="video-section__header">
          <SectionTitle title="Рекомендации" />
        </div>

        {loading ? (
          <div className="video-section__loading">
            <div className="video-grid">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="video-card-skeleton" aria-hidden="true">
                  <div className="video-card-skeleton__thumb" />
                  <div className="video-card-skeleton__body">
                    <div className="video-card-skeleton__line video-card-skeleton__line--title" />
                    <div className="video-card-skeleton__line video-card-skeleton__line--meta" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : recommendations.length > 0 ? (
          <div className="video-grid">
            {recommendations.map((video) => (
              <VideoCard
                key={video.id}
                title={video.title}
                author={video.author.display_name || video.author.username || 'Автор'}
                authorHref={video.author.username ? channelPath(video.author.username) : undefined}
                avatar={avatarForSize(video.author.avatar_url, 64) || '/assets/avatar.png'}
                isTrusted={video.author.is_trusted}
                views={Number(video.views_count)}
                duration={video.duration || undefined}
                publishedAt={new Date(video.created_at)}
                thumbnail={video.thumbnail_url || '/assets/video-thumb-source.png'}
                href={`/video/${video.public_uuid || video.id}`}
              />
            ))}
          </div>
        ) : error ? (
          <EmptyState kind="generic" title={error} compact />
        ) : (
          <EmptyState kind="recommendations" title="Пока без рекомендаций :(" hideVisual />
        )}
      </section>
    </div>
  );
};
