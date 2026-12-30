import type { MouseEventHandler } from 'react';
import { Tooltip } from './Tooltip';

export type ReactionType = 'like' | 'dislike';

type ReactionButtonProps = {
  type: ReactionType;
  count?: number;
  disabled?: boolean;
  pressed?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
};

const reactionConfig: Record<ReactionType, { icon: string; label: string }> = {
  like: { icon: '/assets/video-watch/like.svg', label: 'Нравится' },
  dislike: { icon: '/assets/video-watch/dislike.svg', label: 'Не нравится' },
};

export const ReactionButton = ({
  type,
  count,
  disabled = false,
  pressed,
  onClick,
}: ReactionButtonProps) => {
  const reaction = reactionConfig[type];

  return (
    <Tooltip label={reaction.label}>
      <button
        className="reaction-button"
        type="button"
        aria-label={reaction.label}
        aria-pressed={pressed}
        disabled={disabled}
        onClick={onClick}
      >
        <img src={reaction.icon} alt="" />
        {count !== undefined && <span className="reaction-button__count">{count}</span>}
      </button>
    </Tooltip>
  );
};
