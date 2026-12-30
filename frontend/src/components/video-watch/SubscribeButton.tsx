import { Check } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { launchBrandConfetti } from '../../utils/brandConfetti';
import { kiqApi } from '../../api/kiqApi';
import { authPaths } from '../../types/navigation';

type SubscribeButtonProps = {
  userId: number;
  initialIsFollowing?: boolean;
  onChanged?: (isFollowing: boolean) => void;
};

export const SubscribeButton = ({ userId, initialIsFollowing = false, onChanged }: SubscribeButtonProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [subscribed, setSubscribed] = useState(initialIsFollowing);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const openLogin = () => {
    const authBackground = `${location.pathname}${location.search}${location.hash}`;
    navigate(authPaths.login, { state: { authBackground } });
  };

  const handleSubscribe = async (button: HTMLButtonElement) => {
    if (loading) return;
    if (localStorage.getItem('kiq-authenticated') !== 'true') {
      openLogin();
      return;
    }

    setLoading(true);
    try {
      await kiqApi.follow(userId);
      setSubscribed(true);
      launchBrandConfetti(button);
      onChanged?.(true);
    } catch {
      if (localStorage.getItem('kiq-authenticated') !== 'true') openLogin();
      // Keep the real server state when any other request fails.
    } finally {
      setLoading(false);
    }
  };

  const handleUnsubscribe = async () => {
    setLoading(true);
    try {
      await kiqApi.unfollow(userId);
      setSubscribed(false);
      setConfirmOpen(false);
      onChanged?.(false);
    } catch {
      setConfirmOpen(false);
    } finally {
      setLoading(false);
    }
  };

  const handleClick = (button: HTMLButtonElement) => {
    if (subscribed) {
      setConfirmOpen(true);
    } else {
      void handleSubscribe(button);
    }
  };

  return <>
    <button
      className="video-subscribe"
      type="button"
      aria-pressed={subscribed}
      disabled={loading}
      onClick={(event) => handleClick(event.currentTarget)}
    >
      <Check aria-hidden="true" />
      <span className="video-subscribe__default">Подписаться</span>
      <span className="video-subscribe__active">Вы подписаны</span>
    </button>
    <ConfirmDialog
      open={confirmOpen}
      title="Отписаться от автора?"
      description="Новые видео автора больше не будут появляться в ваших подписках."
      confirmLabel="Отписаться"
      onCancel={() => setConfirmOpen(false)}
      onConfirm={handleUnsubscribe}
    />
  </>;
};
