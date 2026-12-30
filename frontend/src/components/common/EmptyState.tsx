import type { ReactNode } from 'react';
import { Inbox, ListVideo, MessageCircle, Play, Search, Tv } from 'lucide-react';

export type EmptyStateKind =
  | 'video'
  | 'playlist'
  | 'shows'
  | 'search'
  | 'comments'
  | 'recommendations'
  | 'generic';

type EmptyStateProps = {
  kind?: EmptyStateKind;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
  hideVisual?: boolean;
  className?: string;
};

const icons = {
  video: Play,
  playlist: ListVideo,
  shows: Tv,
  search: Search,
  comments: MessageCircle,
  recommendations: Inbox,
  generic: Inbox,
} satisfies Record<EmptyStateKind, typeof Play>;

export const EmptyState = ({
  kind = 'generic',
  title,
  description,
  action,
  compact = false,
  hideVisual = false,
  className = '',
}: EmptyStateProps) => {
  const Icon = icons[kind];

  return (
    <div
      className={`empty-state empty-state--${kind}${compact ? ' empty-state--compact' : ''}${hideVisual ? ' empty-state--text-only' : ''}${className ? ` ${className}` : ''}`}
      role="status"
    >
      {!hideVisual && (
        <div className="empty-state__visual" aria-hidden="true">
          <span className="empty-state__sheet empty-state__sheet--back" />
          <span className="empty-state__sheet empty-state__sheet--middle" />
          <span className="empty-state__sheet empty-state__sheet--front">
            <span className="empty-state__icon">
              <Icon strokeWidth={2.1} />
            </span>
            <span className="empty-state__dash empty-state__dash--wide" />
            <span className="empty-state__dash" />
          </span>
          <span className="empty-state__spark empty-state__spark--one" />
          <span className="empty-state__spark empty-state__spark--two" />
        </div>
      )}

      <div className="empty-state__content">
        <h3>{title}</h3>
        {description && <p>{description}</p>}
        {action && <div className="empty-state__action">{action}</div>}
      </div>
    </div>
  );
};
