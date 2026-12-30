import { ExternalLink, Pencil, Plus, Upload } from 'lucide-react';
import { ChannelLinkIcon } from '../components/common/ChannelLinkIcon';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { kiqApi, type PlaylistItem, type PublicProfile, type VideoItem } from '../api/kiqApi';
import { EmptyState } from '../components/common/EmptyState';
import { TrustedBadge } from '../components/common/TrustedBadge';
import { VideoCard } from '../components/home/VideoCard';
import { PlaylistCard } from '../components/profile/PlaylistCard';
import { CreatePlaylistModal } from '../components/profile/CreatePlaylistModal';
import { SubscribeButton } from '../components/video-watch/SubscribeButton';
import { channelEditPath, channelPath } from '../types/navigation';
import { usePlatformSettings } from '../api/usePlatformSettings';
import { avatarForSize } from '../utils/avatarUrl';

type FollowStatus = {
  followers_count: number;
  following_count: number;
  is_following: boolean;
  is_followed_by: boolean;
};

type ProfileTab = 'videos' | 'playlists' | 'about';

const profileTabs: Array<{ id: ProfileTab; label: string }> = [
  { id: 'videos', label: 'Видео' },
  { id: 'playlists', label: 'Плейлисты' },
  { id: 'about', label: 'О канале' },
];

const tabFromHash = (hash: string): ProfileTab => {
  const value = hash.replace(/^#/, '');
  return profileTabs.some((tab) => tab.id === value) ? value as ProfileTab : 'videos';
};

const SectionHeading = ({ title, action }: { title: string; action?: React.ReactNode }) => (
  <div className="profile-section__heading">
    <h2>{title}</h2>
    {action && <div className="profile-section__action">{action}</div>}
  </div>
);

export const ProfilePage = () => {
  const { settings } = usePlatformSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const { handle = '' } = useParams();
  const username = decodeURIComponent(handle).replace(/^@/, '');
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [followStatus, setFollowStatus] = useState<FollowStatus | null>(null);
  const [userVideos, setUserVideos] = useState<VideoItem[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistItem[]>([]);
  const [followingPreview, setFollowingPreview] = useState<Array<{ id: number; username: string | null; display_name: string; avatar_url: string }>>([]);
  const [followingCount, setFollowingCount] = useState(0);
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [activeTab, setActiveTab] = useState<ProfileTab>(() => tabFromHash(window.location.hash));

  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);

  useEffect(() => {
    setActiveTab(tabFromHash(location.hash));
  }, [location.hash]);

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      setLoading(true);
      setNotFound(false);

      try {
        const publicProfile = await kiqApi.publicProfile(username);
        if (cancelled) return;
        setProfile(publicProfile);

        const [status, me, videos, pls, followingData] = await Promise.all([
          kiqApi.followStatus(publicProfile.id).catch(() => null),
          kiqApi.restoreSession().catch(() => null),
          kiqApi.getUserVideos(username).catch(() => [] as VideoItem[]),
          kiqApi.getUserPlaylists(publicProfile.id).catch(() => [] as PlaylistItem[]),
          kiqApi.getUserFollowing(publicProfile.id, 1, 4).catch(() => null),
        ]);

        if (cancelled) return;
        if (status) setFollowStatus(status);
        setUserVideos(videos);
        setPlaylists(pls);
        setFollowingPreview(followingData?.items ?? []);
        setFollowingCount(followingData?.total_count ?? 0);
        setIsOwner(Boolean(me && me.id === publicProfile.id));
      } catch {
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    const timer = window.setTimeout(() => {
      if (username) {
        void loadProfile();
      } else {
        setNotFound(true);
        setLoading(false);
      }
    }, 0);

    return () => {
      window.clearTimeout(timer);
      cancelled = true;
    };
  }, [username]);

  if (loading) {
    return (
      <div className="profile-page profile-page--skeleton" role="status" aria-label="Загрузка канала">
        <div className="profile-skeleton__banner profile-skeleton__shimmer" />
        <div className="profile-skeleton__summary">
          <div className="profile-skeleton__avatar profile-skeleton__shimmer" />
          <div className="profile-skeleton__copy">
            <div className="profile-skeleton__title profile-skeleton__shimmer" />
            <div className="profile-skeleton__meta profile-skeleton__shimmer" />
            <div className="profile-skeleton__social profile-skeleton__shimmer" />
          </div>
          <div className="profile-skeleton__actions">
            <div className="profile-skeleton__button profile-skeleton__shimmer" />
          </div>
        </div>
        <div className="profile-skeleton__tabs">
          <span className="profile-skeleton__tab profile-skeleton__shimmer" />
          <span className="profile-skeleton__tab profile-skeleton__shimmer" />
          <span className="profile-skeleton__tab profile-skeleton__shimmer" />
        </div>
        <div className="profile-skeleton__body">
          {Array.from({ length: 4 }, (_, index) => (
            <div className="profile-skeleton__card" key={index}>
              <div className="profile-skeleton__thumb profile-skeleton__shimmer" />
              <div className="profile-skeleton__line profile-skeleton__shimmer" />
              <div className="profile-skeleton__line profile-skeleton__line--short profile-skeleton__shimmer" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (notFound || !profile) {
    return <div className="profile-page profile-page--loading">Канал не найден</div>;
  }

  const nickname = profile.display_name || profile.username || username;
  const avatar = avatarForSize(profile.avatar_url, 128) || '/assets/profile/profile-avatar.png';
  const banner = profile.banner_url || '/assets/profile/profile-hero.png';
  const description = profile.bio?.trim() || '';
  const socialLinks = profile.social_links ?? [
    ...(profile.youtube_url ? [{ kind: 'youtube' as const, title: 'YouTube', url: profile.youtube_url }] : []),
    ...(profile.telegram_url ? [{ kind: 'telegram' as const, title: 'Telegram', url: profile.telegram_url }] : []),
  ];
  const joinedAt = profile.created_at ? new Date(profile.created_at).toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric',
  }) : '';
  const followers = followStatus?.followers_count ?? 0;
  const isFollowing = followStatus?.is_following ?? false;

  const selectTab = (tab: ProfileTab) => {
    setActiveTab(tab);
    navigate({
      pathname: location.pathname,
      search: location.search,
      hash: `#${tab}`,
    });
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') {
      return;
    }

    event.preventDefault();

    let nextIndex = currentIndex;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = profileTabs.length - 1;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % profileTabs.length;
    if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + profileTabs.length) % profileTabs.length;

    const nextTab = profileTabs[nextIndex];
    selectTab(nextTab.id);
    window.requestAnimationFrame(() => {
      document.getElementById(`profile-tab-${nextTab.id}`)?.focus();
    });
  };

  const handlePlaylistCreated = (pl: PlaylistItem) => {
    setPlaylists((prev) => [pl, ...prev]);
    setCreatePlaylistOpen(false);
    selectTab('playlists');
  };

  const handleFollowChanged = (nowFollowing: boolean) => {
    setFollowStatus((prev) => prev ? {
      ...prev,
      is_following: nowFollowing,
      followers_count: Math.max(0, prev.followers_count + (nowFollowing ? 1 : -1)),
    } : null);
  };

  return (
    <div className="profile-page">
      <section className="profile-channel" aria-label="Канал пользователя">
        <div className="profile-channel__banner" style={{ backgroundImage: `url(${banner})` }}>
          {socialLinks.length > 0 && (
            <nav className="profile-channel__socials" aria-label="Ссылки автора">
              {socialLinks.slice(0, 3).map((link, index) => (
                <a key={index} href={link.url} target="_blank" rel="noopener noreferrer" aria-label={link.title} title={link.title}>
                  <ChannelLinkIcon kind={link.kind} url={link.url} size={19} />
                </a>
              ))}
              {socialLinks.length > 3 && <button type="button" className="profile-channel__social-more" onClick={() => selectTab('about')} aria-label="Показать все ссылки">+{socialLinks.length - 3}</button>}
            </nav>
          )}
        </div>

        <div className="profile-channel__summary">
          <img className="profile-channel__avatar" src={avatar} alt="" />

          <div className="profile-channel__copy">
            <div className="profile-channel__title-row">
              <h1 className={profile.is_trusted ? 'trusted-name' : undefined}>
                {nickname}
                {profile.is_trusted && <TrustedBadge size={22} />}
              </h1>
              {profile.username && <span className="profile-channel__handle">@{profile.username}</span>}
            </div>

            <div className="profile-channel__stats" aria-label="Статистика канала">
              <span><strong>{followers}</strong> подписчиков</span>
              <span><strong>{userVideos.length}</strong> видео</span>
            </div>

            {followingCount > 0 && (
              <div className="profile-channel__following" aria-label={`Подписан на ${followingCount}`}>
                <div className="profile-channel__following-avatars" aria-hidden="true">
                  {followingPreview.map((item) => (
                    <img
                      key={item.id}
                      src={avatarForSize(item.avatar_url, 64) || '/assets/profile/profile-avatar.png'}
                      alt=""
                    />
                  ))}
                </div>
                <div className="profile-channel__following-copy">
                  <span>Подписки</span>
                  <strong>{followingCount} {followingCount === 1 ? 'автор' : 'авторов'}</strong>
                </div>
              </div>
            )}

            {description && <p className="profile-channel__bio">{description}</p>}
          </div>

          <div className="profile-channel__actions">
            {isOwner ? (
              <button
                className="profile-channel__edit"
                type="button"
                onClick={() => navigate(channelEditPath(username))}
              >
                <Pencil size={17} aria-hidden="true" />
                <span>Редактировать</span>
              </button>
            ) : (
              <SubscribeButton
                userId={profile.id}
                initialIsFollowing={isFollowing}
                onChanged={handleFollowChanged}
              />
            )}
          </div>
        </div>

        <div className="profile-channel__nav" role="tablist" aria-label="Разделы канала">
          {profileTabs.map((tab, index) => (
            <button
              key={tab.id}
              id={`profile-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`profile-panel-${tab.id}`}
              tabIndex={activeTab === tab.id ? 0 : -1}
              onClick={() => selectTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {tab.label}
              {tab.id === 'videos' && <span className="profile-channel__tab-count">{userVideos.length}</span>}
              {tab.id === 'playlists' && <span className="profile-channel__tab-count">{playlists.length}</span>}
            </button>
          ))}
        </div>
      </section>

      <div className="profile-body">
        {activeTab === 'videos' && (
          <section
            className="profile-section profile-tab-panel"
            id="profile-panel-videos"
            role="tabpanel"
            aria-labelledby="profile-tab-videos"
          >
            {userVideos.length > 0 && (
              <SectionHeading
                title="Видео"
                action={isOwner ? (
                  <button
                    type="button"
                    className="profile-section__add-btn profile-section__add-btn--upload"
                    disabled={!settings?.uploads_enabled}
                    onClick={() => navigate('/studio?upload=1')}
                  >
                    <Upload size={17} aria-hidden="true" />
                    <span>Загрузить</span>
                  </button>
                ) : undefined}
              />
            )}

            {userVideos.length > 0 ? (
              <div className="profile-videos-grid">
                {userVideos.map((video) => (
                  <VideoCard
                    key={video.id}
                    title={video.title}
                    author={video.author.display_name || video.author.username || nickname}
                    authorHref={channelPath(video.author.username || username)}
                    avatar={avatarForSize(video.author.avatar_url, 64) || avatar}
                    isTrusted={video.author.is_trusted}
                    duration={video.duration}
                    href={`/video/${video.public_uuid || video.id}`}
                    publishedAt={new Date(video.created_at)}
                    thumbnail={video.thumbnail_url || '/assets/video-thumb-source.png'}
                    views={Number(video.views_count)}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                kind="video"
                className="profile-section__empty"
                hideVisual
                title="Пока нет видео"
                action={isOwner ? (
                  <button
                    type="button"
                    className="empty-state__upload-btn"
                    disabled={!settings?.uploads_enabled}
                    onClick={() => navigate('/studio?upload=1')}
                  >
                    <Upload size={17} aria-hidden="true" />
                    <span>Загрузить видео</span>
                  </button>
                ) : undefined}
              />
            )}
          </section>
        )}

        {activeTab === 'playlists' && (
          <section
            className="profile-section profile-tab-panel"
            id="profile-panel-playlists"
            role="tabpanel"
            aria-labelledby="profile-tab-playlists"
          >
            {playlists.length > 0 && <SectionHeading
              title="Плейлисты"
              action={isOwner ? (
                <button
                  type="button"
                  className="profile-section__add-btn"
                  onClick={() => setCreatePlaylistOpen(true)}
                >
                  <Plus size={15} strokeWidth={2.2} aria-hidden="true" />
                  <span>Создать</span>
                </button>
              ) : undefined}
            />}

            {playlists.length > 0 ? (
              <div className="profile-playlists-grid">
                {playlists.map((pl) => (
                  <PlaylistCard key={pl.id} playlist={pl} />
                ))}
              </div>
            ) : (
              <EmptyState
                kind="playlist"
                className="profile-section__empty"
                hideVisual
                title="Плейлистов пока нет"
                action={isOwner ? (
                  <button type="button" onClick={() => setCreatePlaylistOpen(true)}>
                    Создать плейлист
                  </button>
                ) : undefined}
              />
            )}
          </section>
        )}

        {activeTab === 'about' && (
          <section
            className="profile-section profile-section--about profile-tab-panel"
            id="profile-panel-about"
            role="tabpanel"
            aria-labelledby="profile-tab-about"
          >
            <SectionHeading
              title="О канале"
              action={isOwner ? (
                <button type="button" className="profile-section__add-btn" onClick={() => navigate(channelEditPath(username))}>
                  <img src="/assets/common/edit.svg" alt="" width={15} aria-hidden="true" />
                  <span>Изменить</span>
                </button>
              ) : undefined}
            />
            <div className="profile-about">
              {description ? <p>{description}</p> : <p className="profile-about__empty">Описание не указано</p>}
              {socialLinks.length > 0 && (
                <section className="profile-about__group" aria-label="Ссылки канала">
                  <h3>Ссылки</h3>
                  <nav className="profile-about__links" aria-label="Внешние ссылки">
                    {socialLinks.map((link, index) => (
                      <a key={index} href={link.url} target="_blank" rel="noopener noreferrer">
                        <ChannelLinkIcon kind={link.kind} url={link.url} size={18} />
                        <span>{link.title}</span>
                        <ExternalLink size={14} aria-hidden="true" />
                      </a>
                    ))}
                  </nav>
                </section>
              )}
              {joinedAt && (
                <div className="profile-about__joined">
                  <span>Дата создания канала</span>
                  <strong>{joinedAt}</strong>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {isOwner && (
        <>
          <CreatePlaylistModal
            open={createPlaylistOpen}
            onClose={() => setCreatePlaylistOpen(false)}
            onCreated={handlePlaylistCreated}
          />
        </>
      )}
    </div>
  );
};
