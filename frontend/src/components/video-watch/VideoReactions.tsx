import { useEffect, useState } from 'react';
import { ReactionButton, type ReactionType } from '../common/ReactionButton';
import { kiqApi } from '../../api/kiqApi';

type VideoReactionsProps = {
  videoId?: number;
  count?: number;
  compact?: boolean;
};

export const VideoReactions = ({ videoId, count = 0, compact = false }: VideoReactionsProps) => {
  const [reaction, setReaction] = useState<ReactionType | null>(null);
  const [likeCount, setLikeCount] = useState(count);
  const [dislikeCount, setDislikeCount] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!videoId) return;

    let active = true;
    void Promise.all([
      kiqApi.getVideoLikeStatus(videoId),
      kiqApi.getVideoDislikeStatus(videoId),
    ]).then(([likeStatus, dislikeStatus]) => {
      if (!active) return;
      setLikeCount(likeStatus.count);
      setDislikeCount(dislikeStatus.count);
      setReaction(
        likeStatus.is_liked
          ? 'like'
          : dislikeStatus.is_disliked
            ? 'dislike'
            : null,
      );
    }).catch(() => {
      // Public counts may still be unavailable while the backend is restarting.
    });

    return () => {
      active = false;
    };
  }, [videoId]);

  const toggleReaction = async (type: ReactionType) => {
    if (!videoId || loading) return;

    const previousReaction = reaction;
    const previousLikeCount = likeCount;
    const previousDislikeCount = dislikeCount;
    const removing = previousReaction === type;

    setLoading(true);

    if (removing) {
      setReaction(null);
      if (type === 'like') setLikeCount((value) => Math.max(0, value - 1));
      if (type === 'dislike') setDislikeCount((value) => Math.max(0, value - 1));
    } else {
      setReaction(type);

      if (type === 'like') {
        setLikeCount((value) => value + 1);
        if (previousReaction === 'dislike') {
          setDislikeCount((value) => Math.max(0, value - 1));
        }
      } else {
        setDislikeCount((value) => value + 1);
        if (previousReaction === 'like') {
          setLikeCount((value) => Math.max(0, value - 1));
        }
      }
    }

    try {
      if (removing) {
        if (type === 'like') await kiqApi.unlikeVideo(videoId);
        else await kiqApi.undislikeVideo(videoId);
      } else if (type === 'like') {
        await kiqApi.likeVideo(videoId);
      } else {
        await kiqApi.dislikeVideo(videoId);
      }
    } catch {
      setReaction(previousReaction);
      setLikeCount(previousLikeCount);
      setDislikeCount(previousDislikeCount);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`video-reactions${compact ? ' is-compact' : ''}`}>
      <ReactionButton
        type="like"
        disabled={loading || !videoId}
        count={likeCount}
        pressed={reaction === 'like'}
        onClick={() => void toggleReaction('like')}
      />
      <span className="video-reactions__divider" aria-hidden="true" />
      <ReactionButton
        type="dislike"
        disabled={loading || !videoId}
        pressed={reaction === 'dislike'}
        onClick={() => void toggleReaction('dislike')}
      />
    </div>
  );
};
