import { VideoCard } from '../home/VideoCard';

type RelatedVideo = {
  author: string;
  authorHref?: string;
  duration?: string;
  id: number;
  public_uuid?: string;
  publishedAt: Date;
  title: string;
  views: number;
};

type VideoInfoContentProps = {
  author: {
    avatar: string;
    href: string;
    name: string;
    subscribers: string;
  };
  dateLabel: string;
  description: string;
  relatedVideos: RelatedVideo[];
  viewsLabel: string;
};

export const VideoInfoContent = ({
  author,
  dateLabel,
  description,
  relatedVideos,
  viewsLabel,
}: VideoInfoContentProps) => (
  <div className="video-info-content">
    <div className="video-info-content__meta">
      <strong>{viewsLabel}</strong>
      <span>{dateLabel}</span>
    </div>

    <a className="video-info-content__author" href={author.href}>
      <img src={author.avatar} alt="" />
      <span>
        <strong>{author.name}</strong>
        <small>{author.subscribers}</small>
      </span>
    </a>

    <p className="video-info-content__text">{description}</p>

    <section className="video-info-content__recommendations" aria-label="Другие видео">
      <h3>Другие видео</h3>
      <div className="video-info-content__rail">
        {relatedVideos.map((video) => (
          <VideoCard
            {...video}
            thumbnail="/assets/video-thumb-source.png"
            href={`/video/${video.public_uuid || video.id}`}
            key={video.id}
          />
        ))}
      </div>
    </section>
  </div>
);
