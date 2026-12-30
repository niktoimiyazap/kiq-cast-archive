import { TrustedBadge } from '../common/TrustedBadge';

type VideoCardProps = {
  avatar?: string;
  duration?: string;
  href?: string;
  onPlay?: () => void;
  publishedAt?: Date;
  thumbnail?: string;
  title: string;
  author: string;
  authorHref?: string;
  isTrusted?: boolean;
  views?: number;
};

const pluralize = (value: number, forms: [string, string, string]) => {
  const lastTwoDigits = value % 100;
  const lastDigit = value % 10;

  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) {
    return forms[2];
  }
  if (lastDigit === 1) {
    return forms[0];
  }
  if (lastDigit >= 2 && lastDigit <= 4) {
    return forms[1];
  }
  return forms[2];
};

const formatPublishedAt = (publishedAt: Date) => {
  const minutes = Math.max(0, Math.floor((Date.now() - publishedAt.getTime()) / 60000));

  if (minutes < 1) {
    return 'только что';
  }
  if (minutes < 60) {
    return `${minutes} ${pluralize(minutes, ['минуту', 'минуты', 'минут'])} назад`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} ${pluralize(hours, ['час', 'часа', 'часов'])} назад`;
  }

  const days = Math.floor(hours / 24);
  if (days < 7) {
    return `${days} ${pluralize(days, ['день', 'дня', 'дней'])} назад`;
  }

  const weeks = Math.floor(days / 7);
  if (weeks < 5) {
    return `${weeks} ${pluralize(weeks, ['неделю', 'недели', 'недель'])} назад`;
  }

  const months = Math.floor(days / 30);
  if (months < 12) {
    return `${months} ${pluralize(months, ['месяц', 'месяца', 'месяцев'])} назад`;
  }

  const years = Math.floor(days / 365);
  return `${years} ${pluralize(years, ['год', 'года', 'лет'])} назад`;
};

const formatViews = (views: number) => {
  const lastTwoDigits = views % 100;
  const lastDigit = views % 10;

  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) {
    return `${views} просмотров`;
  }

  if (lastDigit === 1) {
    return `${views} просмотр`;
  }

  if (lastDigit >= 2 && lastDigit <= 4) {
    return `${views} просмотра`;
  }

  return `${views} просмотров`;
};

export const VideoCard = ({
  avatar = '/assets/avatar.png',
  duration,
  href,
  onPlay,
  publishedAt,
  thumbnail = '/assets/video-placeholder.svg',
  title,
  author,
  authorHref,
  isTrusted = false,
  views,
}: VideoCardProps) => {
  const preview = (
    <>
      <img src={thumbnail} alt="" />
      {duration && <span className="video-card__duration">{duration}</span>}
    </>
  );

  return (
    <article className="video-card">
      {href ? (
        <a className="video-card__thumbnail" href={href} aria-label={title}>{preview}</a>
      ) : onPlay ? (
        <button className="video-card__thumbnail" type="button" aria-label={title} onClick={onPlay}>{preview}</button>
      ) : (
        <div className="video-card__thumbnail">{preview}</div>
      )}
      <div className="video-card__details">
        {authorHref ? (
          <a className="video-card__author-avatar" href={authorHref} aria-label={author}>
            <img className="video-card__avatar" src={avatar} alt="" />
          </a>
        ) : (
          <img className="video-card__avatar" src={avatar} alt="" />
        )}
        <div className="video-card__info">
          <h3>{href ? <a href={href}>{title}</a> : onPlay ? <button type="button" onClick={onPlay}>{title}</button> : title}</h3>
          <p className={isTrusted ? "trusted-name" : undefined}>
            {authorHref ? <a className="video-card__author" href={authorHref}>{author}</a> : author}
            {isTrusted && <TrustedBadge size={15} />}
          </p>
          {views !== undefined && publishedAt && (
            <p className="video-card__meta">
              {formatViews(views)} <span aria-hidden="true">·</span> {formatPublishedAt(publishedAt)}
            </p>
          )}
        </div>
      </div>
    </article>
  );
};
