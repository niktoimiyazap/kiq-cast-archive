import './page-skeleton.css';

type PageSkeletonProps = { variant: 'video' | 'playlist' | 'editor' | 'comments' };

export const PageSkeleton = ({ variant }: PageSkeletonProps) => (
  <div className={`page-skeleton page-skeleton--${variant}`} role="status" aria-label="Загрузка содержимого">
    {variant === 'video' ? (
      <><div className="page-skeleton__main"><div className="page-skeleton__player page-skeleton__pulse" /><div className="page-skeleton__line page-skeleton__line--title page-skeleton__pulse" /><div className="page-skeleton__line page-skeleton__pulse" /><div className="page-skeleton__author"><div className="page-skeleton__avatar page-skeleton__pulse" /><div className="page-skeleton__line page-skeleton__pulse" /></div></div><div className="page-skeleton__aside">{Array.from({ length: 4 }, (_, i) => <div className="page-skeleton__related" key={i}><div className="page-skeleton__thumbnail page-skeleton__pulse" /><div className="page-skeleton__related-lines"><div className="page-skeleton__line page-skeleton__pulse" /><div className="page-skeleton__line page-skeleton__line--short page-skeleton__pulse" /></div></div>)}</div></>
    ) : variant === 'playlist' ? (
      <><div className="page-skeleton__hero"><div className="page-skeleton__cover page-skeleton__pulse" /><div className="page-skeleton__hero-copy"><div className="page-skeleton__line page-skeleton__line--title page-skeleton__pulse" /><div className="page-skeleton__line page-skeleton__pulse" /><div className="page-skeleton__line page-skeleton__line--short page-skeleton__pulse" /></div></div>{Array.from({ length: 4 }, (_, i) => <div className="page-skeleton__playlist-row" key={i}><div className="page-skeleton__thumbnail page-skeleton__pulse" /><div className="page-skeleton__related-lines"><div className="page-skeleton__line page-skeleton__pulse" /><div className="page-skeleton__line page-skeleton__line--short page-skeleton__pulse" /></div></div>)}</>
    ) : variant === 'editor' ? (
      <><div className="page-skeleton__line page-skeleton__line--title page-skeleton__pulse" /><div className="page-skeleton__line page-skeleton__pulse" /><div className="page-skeleton__editor-banner page-skeleton__pulse" /><div className="page-skeleton__editor-avatar page-skeleton__pulse" /><div className="page-skeleton__editor-fields">{Array.from({ length: 3 }, (_, i) => <div className="page-skeleton__editor-field page-skeleton__pulse" key={i} />)}</div></>
    ) : Array.from({ length: 3 }, (_, i) => <div className="page-skeleton__comment" key={i}><div className="page-skeleton__avatar page-skeleton__pulse" /><div className="page-skeleton__related-lines"><div className="page-skeleton__line page-skeleton__pulse" /><div className="page-skeleton__line page-skeleton__line--short page-skeleton__pulse" /></div></div>)}
  </div>
);
