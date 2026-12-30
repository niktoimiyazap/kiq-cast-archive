import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Clapperboard,
  Clock3,
  Copy,
  Eye,
  ExternalLink,
  ListVideo,
  MessageCircle,
  MoreHorizontal,
  PlaySquare,
  Sparkles,
  Plus,
  Settings,
  SlidersHorizontal,
  Trash2,
  Users,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  kiqApi,
  type MeProfile,
  type PlaylistItem,
  type TrustedAuthorApplication,
  type VideoComment,
  type VideoItem,
} from '../api/kiqApi';
import { ActionSheet } from '../components/common/ActionSheet';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { TrustedBadge } from '../components/common/TrustedBadge';
import { CreatePlaylistModal } from '../components/profile/CreatePlaylistModal';
import { UploadVideoModal } from '../components/profile/UploadVideoModal';
import {
  StudioAuthorGate,
  type StudioAuthorStatus,
} from '../components/studio/StudioAuthorGate';
import { channelEditPath, channelPath } from '../types/navigation';
import { usePlatformSettings } from '../api/usePlatformSettings';
import { avatarForSize } from '../utils/avatarUrl';

type StudioTab = 'overview' | 'content' | 'analytics' | 'comments' | 'playlists' | 'channel';

type StudioComment = VideoComment & {
  videoId: number;
  videoTitle: string;
};

const tabs: Array<{
  id: StudioTab;
  label: string;
  path: string;
  icon: typeof BarChart3;
}> = [
  { id: 'overview', label: 'Обзор', path: '/studio', icon: BarChart3 },
  { id: 'content', label: 'Контент', path: '/studio/content', icon: Clapperboard },
  { id: 'analytics', label: 'Аналитика', path: '/studio/analytics', icon: BarChart3 },
  { id: 'comments', label: 'Комментарии', path: '/studio/comments', icon: MessageCircle },
  { id: 'playlists', label: 'Плейлисты', path: '/studio/playlists', icon: ListVideo },
  { id: 'channel', label: 'Канал', path: '/studio/channel', icon: Settings },
];

const tabFromPath = (pathname: string): StudioTab => {
  if (pathname.startsWith('/studio/content')) return 'content';
  if (pathname.startsWith('/studio/analytics')) return 'analytics';
  if (pathname.startsWith('/studio/comments')) return 'comments';
  if (pathname.startsWith('/studio/playlists')) return 'playlists';
  if (pathname.startsWith('/studio/channel')) return 'channel';
  return 'overview';
};

const StudioMobileNavigation = ({ activeTab, username }: { activeTab: StudioTab; username?: string | null }) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = activeTab === 'playlists' || activeTab === 'channel';

  return (
    <>
      <nav className="studio-mobile-nav" aria-label="Разделы Студии">
        {tabs.slice(0, 4).map(({ id, label, path, icon: Icon }) => (
          <Link
            key={id}
            className={`studio-mobile-nav__item ${activeTab === id ? 'is-active' : ''}`}
            to={path}
            aria-current={activeTab === id ? 'page' : undefined}
          >
            <Icon size={21} aria-hidden="true" />
            <span>{id === 'content' ? 'Видео' : id === 'comments' ? 'Комменты' : label}</span>
          </Link>
        ))}
        <button
          className={`studio-mobile-nav__item ${moreActive ? 'is-active' : ''}`}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(true)}
        >
          <MoreHorizontal size={21} aria-hidden="true" />
          <span>Ещё</span>
        </button>
      </nav>
      <ActionSheet className="studio-more-sheet" open={moreOpen} title="Разделы Студии" onClose={() => setMoreOpen(false)}>
        <nav className="studio-more-links" aria-label="Другие разделы">
          {tabs.slice(4).map(({ id, label, path, icon: Icon }) => (
            <Link
              key={id}
              className={activeTab === id ? 'is-active' : undefined}
              to={path}
              aria-current={activeTab === id ? 'page' : undefined}
              onClick={() => setMoreOpen(false)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{label}</span>
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          ))}
          {username && (
            <Link to={channelPath(username)} onClick={() => setMoreOpen(false)}>
              <ExternalLink size={20} aria-hidden="true" />
              <span>Открыть канал</span>
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          )}
          <Link to="/" onClick={() => setMoreOpen(false)}>
            <PlaySquare size={20} aria-hidden="true" />
            <span>На KIQ Cast</span>
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </nav>
      </ActionSheet>
    </>
  );
};

const formatNumber = (value: number) => new Intl.NumberFormat('ru-RU').format(value);

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

const formatCommentDate = (value: string) =>
  new Date(value).toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

const greetingForNow = () => {
  const hour = new Date().getHours();
  if (hour < 5) return 'Доброй ночи';
  if (hour < 12) return 'Доброе утро';
  if (hour < 18) return 'Добрый день';
  return 'Добрый вечер';
};

let cachedStudioProfile: MeProfile | null = null;

const StudioLoadingShell = ({ activeTab, profile }: { activeTab: StudioTab; profile: MeProfile | null }) => (
  <div className="studio-layout studio-layout--loading" aria-busy="true">
    <aside className="studio-sidebar">
      <Link className="studio-brand" to="/">
        <img src="/KIQ_CAST_Logo.png" alt="KIQ Cast" />
        <span>Студия</span>
      </Link>

      {profile?.username ? (
        <div className="studio-channel">
          <img src={avatarForSize(profile.avatar_url, 128) || '/assets/profile/profile-avatar.png'} alt="" />
          <div>
            <strong className="studio-channel__name">
              <span>{profile.display_name || profile.username}</span>
              {profile.author_status === 'trusted' && <TrustedBadge size={15} />}
            </strong>
            <small>@{profile.username}</small>
          </div>
        </div>
      ) : (
        <div className="studio-loading-channel" aria-hidden="true">
          <span className="studio-skeleton studio-skeleton--avatar" />
          <div>
            <span className="studio-skeleton studio-skeleton--name" />
            <span className="studio-skeleton studio-skeleton--handle" />
          </div>
        </div>
      )}

      <nav className="studio-nav" aria-label="Разделы студии">
        {tabs.map(({ id, label, path, icon: Icon }) => (
          <Link
            key={id}
            className={`studio-nav__item ${activeTab === id ? 'is-active' : ''}`}
            to={path}
          >
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </aside>

    <section className="studio-workspace">
      <header className="studio-topbar">
        <div>
          <h1>{tabs.find((tab) => tab.id === activeTab)?.label ?? 'Студия'}</h1>
        </div>
      </header>

      <main className="studio-content studio-content--loading" aria-label="Загрузка студии">
        {activeTab === 'overview' ? (
          <div className="studio-loading-home" aria-hidden="true">
            <div>
              <span className="studio-skeleton studio-skeleton--greeting" />
              <span className="studio-skeleton studio-skeleton--question" />
            </div>
            <div className="studio-loading-summary">
              <div>
                <span className="studio-skeleton studio-skeleton--metric-value" />
                <span className="studio-skeleton studio-skeleton--metric-label" />
              </div>
              <div>
                <span className="studio-skeleton studio-skeleton--metric-value" />
                <span className="studio-skeleton studio-skeleton--metric-label" />
              </div>
              <div>
                <span className="studio-skeleton studio-skeleton--metric-value" />
                <span className="studio-skeleton studio-skeleton--metric-label" />
              </div>
            </div>
            <div className="studio-loading-columns">
              <span className="studio-skeleton studio-skeleton--content" />
              <span className="studio-skeleton studio-skeleton--aside" />
            </div>
          </div>
        ) : (
          <>
            <div className="studio-skeleton studio-skeleton--content" />
            <div className="studio-skeleton studio-skeleton--aside" />
          </>
        )}
      </main>
    </section>
    <StudioMobileNavigation activeTab={activeTab} username={profile?.username} />
  </div>
);

export const StudioPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { settings } = usePlatformSettings();
  const activeTab = tabFromPath(location.pathname);

  const [me, setMe] = useState<MeProfile | null>(() =>
    localStorage.getItem('kiq-authenticated') === 'true' ? cachedStudioProfile : null,
  );
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistItem[]>([]);
  const [followers, setFollowers] = useState(0);
  const [comments, setComments] = useState<StudioComment[]>([]);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [deleteVideo, setDeleteVideo] = useState<VideoItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [accessVideo, setAccessVideo] = useState<VideoItem | null>(null);
  const [copiedVideoId, setCopiedVideoId] = useState<number | null>(null);
  const [authorStatus, setAuthorStatus] = useState<StudioAuthorStatus | null>(null);
  const [authorStatusChecked, setAuthorStatusChecked] = useState(false);
  const [trustedApplication, setTrustedApplication] = useState<TrustedAuthorApplication | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('upload') === '1') {
      setUploadOpen(true);
    }
  }, [location.search]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError('');

      try {
        const profile = await kiqApi.restoreSession();
        if (!profile?.username) {
          cachedStudioProfile = null;
          navigate('/login', { replace: true });
          return;
        }

        const [userVideos, userPlaylists, follow, applicationResult] = await Promise.all([
          kiqApi.getMyVideos().catch(() => [] as VideoItem[]),
          kiqApi.getUserPlaylists(profile.id).catch(() => [] as PlaylistItem[]),
          kiqApi.followStatus(profile.id).catch(() => null),
          kiqApi.getTrustedAuthorApplication().catch(() => ({ application: null })),
        ]);

        if (!active) return;

        cachedStudioProfile = profile;
        setMe(profile);
        setAuthorStatus(profile.author_setup_complete ? profile.author_status : null);
        setAuthorStatusChecked(true);
        setVideos(userVideos);
        setPlaylists(userPlaylists);
        setFollowers(follow?.followers_count ?? 0);
        setTrustedApplication(applicationResult.application);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Не удалось загрузить студию');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [navigate]);

  const publishedVideos = useMemo(
    () => videos.filter((video) => video.status === 'ready' && video.visibility === 'public'),
    [videos],
  );

  const pendingCount = useMemo(
    () => videos.filter((video) => video.status === 'pending').length,
    [videos],
  );

  useEffect(() => {
    if (activeTab !== 'comments' && activeTab !== 'overview') return;

    if (publishedVideos.length === 0) {
      setComments([]);
      setCommentsLoaded(true);
      setCommentsLoading(false);
      return;
    }

    let active = true;
    setCommentsLoaded(false);
    setCommentsLoading(true);

    void Promise.all(
      publishedVideos.map(async (video) => {
        const items = await kiqApi.getVideoComments(video.id).catch(() => [] as VideoComment[]);
        return items.map((comment) => ({
          ...comment,
          videoId: video.id,
          videoTitle: video.title,
        }));
      }),
    ).then((groups) => {
      if (!active) return;
      setComments(
        groups
          .flat()
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
      );
      setCommentsLoaded(true);
    }).finally(() => {
      if (active) setCommentsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [activeTab, publishedVideos]);

  const totalViews = useMemo(
    () => publishedVideos.reduce((sum, video) => sum + Number(video.views_count || 0), 0),
    [publishedVideos],
  );

  const averageViews = publishedVideos.length ? Math.round(totalViews / publishedVideos.length) : 0;

  const topVideos = useMemo(
    () => [...publishedVideos].sort((a, b) => Number(b.views_count) - Number(a.views_count)).slice(0, 5),
    [publishedVideos],
  );

  const latestVideos = useMemo(
    () => [...publishedVideos].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 5),
    [publishedVideos],
  );

  const commentedVideoCount = useMemo(
    () => new Set(comments.map((comment) => comment.videoId)).size,
    [comments],
  );

  const closeUpload = () => {
    setUploadOpen(false);

    const params = new URLSearchParams(location.search);
    if (!params.has('upload')) return;
    params.delete('upload');

    const search = params.toString();
    navigate({
      pathname: location.pathname,
      search: search ? `?${search}` : '',
    }, { replace: true });
  };

  const resolveAuthorStatus = async (status: StudioAuthorStatus, code?: string) => {
    if (!me) throw new Error('Сессия не найдена');

    if (status === 'trusted') {
      await kiqApi.redeemTrustedAuthorCode(code ?? '');
    } else {
      await kiqApi.completeRegularAuthorSetup();
    }

    const profile = await kiqApi.me();
    setMe(profile);
    setAuthorStatus(profile.author_status);
    if (profile.author_status === 'trusted') {
      setTrustedApplication(null);
    }
  };

  const videoPageUrl = (videoId: number) => {
    const video = videos.find((item) => item.id === videoId);
    return `${window.location.origin}/video/${video?.public_uuid || videoId}`;
  };

  const copyVideoLink = async (videoId: number) => {
    await navigator.clipboard.writeText(videoPageUrl(videoId));
    setCopiedVideoId(videoId);
    window.setTimeout(() => {
      setCopiedVideoId((current) => current === videoId ? null : current);
    }, 1600);
  };

  const openVideoEditor = (video: VideoItem) => setAccessVideo(video);

  const handleDeleteVideo = async () => {
    if (!deleteVideo || deleting) return;

    setDeleting(true);
    setError('');

    try {
      await kiqApi.deleteVideo(deleteVideo.id);
      setVideos((items) => items.filter((video) => video.id !== deleteVideo.id));
      setComments((items) => items.filter((comment) => comment.videoId !== deleteVideo.id));
      setDeleteVideo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить видео');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <StudioLoadingShell activeTab={activeTab} profile={me} />;
  }

  if (!me?.username) {
    return null;
  }

  const channelName = me.display_name || me.username;
  const greetingName = (me.display_name || me.username).trim().split(/\s+/)[0];
  const avatar = avatarForSize(me.avatar_url, 128) || '/assets/profile/profile-avatar.png';
  const latestVideo = latestVideos[0] ?? null;

  return (
    <div className="studio-layout">
      <aside className="studio-sidebar">
        <Link className="studio-brand" to="/">
          <img src="/KIQ_CAST_Logo.png" alt="KIQ Cast" />
          <span>Студия</span>
        </Link>

        <div className="studio-channel">
          <img src={avatar} alt="" />
          <div>
            <strong className="studio-channel__name">
              <span>{channelName}</span>
              {authorStatus === 'trusted' && <TrustedBadge size={15} />}
            </strong>
            <small>@{me.username}</small>
          </div>
        </div>

        <nav className="studio-nav" aria-label="Разделы студии">
          {tabs.map(({ id, label, path, icon: Icon }) => (
            <Link
              key={id}
              className={`studio-nav__item ${activeTab === id ? 'is-active' : ''}`}
              to={path}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>

        <div className="studio-sidebar__footer">
          <Link to={channelPath(me.username)}>
            <ExternalLink size={16} aria-hidden="true" />
            Открыть канал
          </Link>
          <Link to="/">
            <PlaySquare size={16} aria-hidden="true" />
            На KIQ Cast
          </Link>
        </div>
      </aside>

      <section className="studio-workspace">
        <header className="studio-topbar">
          <div>
            <h1>{tabs.find((tab) => tab.id === activeTab)?.label ?? 'Студия'}</h1>
          </div>

          <div className="studio-topbar__actions">
            {authorStatus === 'regular' && (
              <button
                className="studio-trust-upgrade"
                type="button"
                aria-label={trustedApplication?.status === 'pending' ? 'Заявка на рассмотрении' : 'Стать доверенным автором'}
                onClick={() => {
                  void Promise.all([
                    kiqApi.getTrustedAuthorApplication(),
                    kiqApi.me(),
                  ]).then(([applicationResult, profile]) => {
                    setTrustedApplication(applicationResult.application);
                    setMe(profile);
                    setAuthorStatus(profile.author_status);
                    if (profile.author_status !== 'trusted') {
                      navigate(
                        applicationResult.application?.status === 'pending'
                          ? '/partners/apply'
                          : '/partners',
                      );
                    }
                  }).catch(() => {
                    navigate(
                      trustedApplication?.status === 'pending'
                        ? '/partners/apply'
                        : '/partners',
                    );
                  });
                }}
              >
                <Sparkles className="studio-trust-upgrade__mobile-icon" size={19} aria-hidden="true" />
                <span className="studio-trust-upgrade__label">
                  {trustedApplication?.status === 'pending' ? 'Заявка на рассмотрении' : 'Стать доверенным автором'}
                </span>
                <span className="studio-trust-upgrade__particles" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
              </button>
            )}
            <button
              className="studio-btn studio-btn--primary"
              type="button"
              disabled={!settings?.uploads_enabled}
              onClick={() => setUploadOpen(true)}
            >
              <img src="/assets/common/upload.svg" alt="" width={17} aria-hidden="true" />
              Загрузить видео
            </button>
          </div>
        </header>

        <main className="studio-content">
          {error && <p className="studio-error" role="alert">{error}</p>}

          {activeTab === 'overview' && (
            <div className="studio-home">
              <div className="studio-overview-greeting">
                <img src={avatar} alt="" />
                <div>
                  <strong className="trusted-name">
                    {greetingForNow()}, {greetingName}
                    {authorStatus === 'trusted' && <TrustedBadge size={18} />}
                  </strong>
                  <span>@{me.username}</span>
                </div>
              </div>

              <section className="studio-metrics studio-metrics--overview" aria-label="Сводка канала">
                <div className="studio-metric">
                  <div className="studio-metric__garland" aria-hidden="true">
                    <Eye /><Eye /><Eye /><Eye />
                  </div>
                  <span>Просмотры</span>
                  <strong>{formatNumber(totalViews)}</strong>
                </div>
                <div className="studio-metric">
                  <div className="studio-metric__garland" aria-hidden="true">
                    <Users /><Users /><Users /><Users />
                  </div>
                  <span>Подписчики</span>
                  <strong>{formatNumber(followers)}</strong>
                </div>
                <div className="studio-metric">
                  <div className="studio-metric__garland" aria-hidden="true">
                    <Clapperboard /><Clapperboard /><Clapperboard /><Clapperboard />
                  </div>
                  <span>Видео</span>
                  <strong>{formatNumber(publishedVideos.length)}</strong>
                </div>
              </section>

              <section className="studio-overview-main">
                <div className="studio-panel studio-overview-feature">
                  <div className="studio-panel__heading">
                    <h2>Последнее видео</h2>
                    <Link className="studio-panel__link" to="/studio/content">
                      Весь контент
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </div>

                  {latestVideo ? (
                    <Link className="studio-video-row studio-overview-video" to={`/video/${latestVideo.public_uuid || latestVideo.id}`}>
                      <img src={latestVideo.thumbnail_url || '/assets/video-thumb-source.png'} alt="" />
                      <div className="studio-video-row__copy">
                        <strong>{latestVideo.title}</strong>
                        <span>{formatDate(latestVideo.created_at)} · {formatNumber(Number(latestVideo.views_count))} просмотров</span>
                      </div>
                    </Link>
                  ) : (
                    <div className="studio-empty">
                      <Clapperboard size={26} aria-hidden="true" />
                      <h3>Видео пока нет</h3>
                      <button type="button" onClick={() => setUploadOpen(true)}><img src="/assets/common/upload.svg" alt="" width={16} aria-hidden="true" />Загрузить видео</button>
                    </div>
                  )}
                </div>

                <div className="studio-panel studio-overview-comments">
                  <div className="studio-panel__heading">
                    <h2>Последние комментарии</h2>
                    <Link className="studio-panel__link" to="/studio/comments">
                      Все комментарии
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </div>

                  {commentsLoading ? (
                    <p className="studio-status studio-status--overview">Загружаем комментарии…</p>
                  ) : comments.length > 0 ? (
                    <div className="studio-overview-comments__list">
                      {comments.slice(0, 3).map((comment) => (
                        <Link key={comment.id} to={`/video/${comment.videoId}`} className="studio-overview-comment">
                          <img src={avatarForSize(comment.avatar_url, 64) || '/assets/avatar.png'} alt="" />
                          <div>
                            <span>
                              <strong>{comment.author_name || 'Пользователь'}</strong>
                              <small>{formatCommentDate(comment.created_at)}</small>
                            </span>
                            <p>{comment.body}</p>
                            <small>{comment.videoTitle}</small>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="studio-overview-comments__empty">Комментариев пока нет.</p>
                  )}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'content' && (
            <section className="studio-panel studio-panel--full">
              <div className="studio-panel__heading">
                <div>
                  <h2>Видео</h2>
                  <p>
                    {videos.length
                      ? `${videos.length} видео${pendingCount ? ` · ${pendingCount} на модерации` : ''}`
                      : 'Видео пока нет'}
                  </p>
                </div>
                <button
                  className="studio-btn studio-btn--primary studio-btn--sm"
                  type="button"
                  disabled={!settings?.uploads_enabled}
                  onClick={() => setUploadOpen(true)}
                >
                  <img src="/assets/common/upload.svg" alt="" width={16} aria-hidden="true" />
                  Добавить
                </button>
              </div>

              {videos.length > 0 ? (
                <div className="studio-content-table">
                  <div className="studio-content-table__head">
                    <span>Видео</span>
                    <span>Дата</span>
                    <span>Просмотры</span>
                    <span>Действия</span>
                  </div>
                  {videos.map((video) => {
                    const pending = video.status === 'pending';
                    const rejected = video.status === 'rejected';
                    const canOpen = video.status === 'ready';
                    const accessLabel = video.visibility === 'public'
                      ? 'Открытый доступ'
                      : video.visibility === 'unlisted'
                        ? 'Доступ по ссылке'
                        : 'Только вы';

                    const content = (
                      <>
                        <img src={video.thumbnail_url || '/assets/video-thumb-source.png'} alt="" />
                        <div>
                          <div className="studio-content-row__pending-heading">
                            <strong>{video.title}</strong>
                            {pending && (
                              <span className="studio-moderation-badge">
                                <Clock3 size={12} aria-hidden="true" />
                                На модерации
                              </span>
                            )}
                            {rejected && <span className="studio-moderation-badge is-rejected">Отклонено</span>}
                          </div>
                          <span>{rejected && video.moderation_reason ? video.moderation_reason : video.description || ''}</span>
                          <small className="studio-content-row__access">
                            {video.visibility === 'unlisted' && video.status === 'ready'
                              ? videoPageUrl(video.id)
                              : accessLabel}
                          </small>
                        </div>
                      </>
                    );

                    return (
                      <div className={`studio-content-row ${pending ? 'studio-content-row--moderation' : ''}`} key={video.id}>
                        {canOpen ? (
                          <Link className="studio-content-row__video" to={`/video/${video.public_uuid || video.id}`}>{content}</Link>
                        ) : (
                          <div className="studio-content-row__video studio-content-row__video--pending">{content}</div>
                        )}
                        <div className="studio-content-row__meta">
                          <span data-label="Дата" title="Дата публикации"><Clock3 size={13} aria-hidden="true" />{formatDate(video.created_at)}</span>
                          <span data-label="Просмотры" title="Просмотры"><Eye size={14} aria-hidden="true" />{pending || rejected ? '—' : formatNumber(Number(video.views_count))}</span>
                        </div>
                        <div className="studio-content-row__actions">
                          {video.visibility === 'unlisted' && video.status === 'ready' && (
                            <button
                              className="studio-copy-action"
                              type="button"
                              onClick={() => void copyVideoLink(video.id)}
                              aria-label={copiedVideoId === video.id ? 'Ссылка скопирована' : 'Скопировать ссылку'}
                              title={copiedVideoId === video.id ? 'Скопировано' : 'Скопировать ссылку'}
                            >
                              <Copy size={17} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            className="studio-access-action"
                            type="button"
                            onClick={() => openVideoEditor(video)}
                            aria-label="Редактировать видео"
                            title="Редактировать видео"
                          >
                            <SlidersHorizontal size={17} aria-hidden="true" />
                          </button>
                          {canOpen && (
                            <Link to={`/video/${video.public_uuid || video.id}`} aria-label="Открыть видео">
                              <ExternalLink size={17} aria-hidden="true" />
                            </Link>
                          )}
                          <button type="button" onClick={() => setDeleteVideo(video)} aria-label="Удалить видео">
                            <Trash2 size={17} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="studio-empty studio-empty--large">
                  <Clapperboard size={28} aria-hidden="true" />
                  <h3>Здесь появятся ваши видео</h3>
                  <p>Загрузите первый ролик, чтобы начать наполнять канал.</p>
                  <button type="button" onClick={() => setUploadOpen(true)}><img src="/assets/common/upload.svg" alt="" width={16} aria-hidden="true" />Загрузить видео</button>
                </div>
              )}
            </section>
          )}

          {activeTab === 'analytics' && (
            <>
              <section className="studio-metrics studio-metrics--analytics">
                <div className="studio-metric">
                  <div className="studio-metric__garland" aria-hidden="true">
                    <Eye /><Eye /><Eye /><Eye />
                  </div>
                  <span>Всего просмотров</span>
                  <strong>{formatNumber(totalViews)}</strong>
                </div>
                <div className="studio-metric">
                  <div className="studio-metric__garland" aria-hidden="true">
                    <BarChart3 /><BarChart3 /><BarChart3 /><BarChart3 />
                  </div>
                  <span>Среднее на видео</span>
                  <strong>{formatNumber(averageViews)}</strong>
                </div>
                <div className="studio-metric">
                  <div className="studio-metric__garland" aria-hidden="true">
                    <Users /><Users /><Users /><Users />
                  </div>
                  <span>Подписчики</span>
                  <strong>{formatNumber(followers)}</strong>
                </div>
              </section>

              <section className="studio-panel studio-panel--full">
                <div className="studio-panel__heading">
                  <div>
                    <h2>Лучшие видео</h2>
                  </div>
                </div>

                {topVideos.length > 0 ? (
                  <div className="studio-ranking">
                    {topVideos.map((video, index) => {
                      const share = totalViews > 0 ? Math.round((Number(video.views_count) / totalViews) * 100) : 0;
                      return (
                        <Link className="studio-ranking__row" key={video.id} to={`/video/${video.public_uuid || video.id}`}>
                          <span className="studio-ranking__position">{index + 1}</span>
                          <img src={video.thumbnail_url || '/assets/video-thumb-source.png'} alt="" />
                          <div>
                            <strong>{video.title}</strong>
                            <span>{formatNumber(Number(video.views_count))} просмотров</span>
                          </div>
                          <div className="studio-ranking__bar" aria-label={`${share}% всех просмотров канала`}>
                            <span style={{ width: `${share}%` }} />
                          </div>
                          <span>{share}%</span>
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <div className="studio-empty">
                    <BarChart3 size={24} aria-hidden="true" />
                    <p>Аналитика появится после публикации видео.</p>
                  </div>
                )}
              </section>
            </>
          )}

          {activeTab === 'comments' && (
            <section className="studio-panel studio-panel--full">
              <div className="studio-panel__heading">
                <div>
                  <h2>Комментарии</h2>
                </div>
                {commentsLoaded && (
                  <div className="studio-comments__summary">
                    <span>{formatNumber(comments.length)} комментариев</span>
                    <span>{formatNumber(commentedVideoCount)} видео</span>
                  </div>
                )}
              </div>

              {commentsLoading && <p className="studio-status">Загружаем комментарии…</p>}

              {!commentsLoading && comments.length > 0 && (
                <div className="studio-comments">
                  {comments.map((comment) => (
                    <article className="studio-comment" key={comment.id}>
                      <img src={avatarForSize(comment.avatar_url, 64) || '/assets/avatar.png'} alt="" />
                      <div className="studio-comment__body">
                        <div className="studio-comment__meta">
                          <strong>{comment.author_name || 'Пользователь'}</strong>
                          <span>{formatCommentDate(comment.created_at)}</span>
                        </div>
                        <p>{comment.body}</p>
                        <Link to={`/video/${comment.videoId}`}>{comment.videoTitle}</Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {!commentsLoading && commentsLoaded && comments.length === 0 && (
                <div className="studio-empty">
                  <MessageCircle size={24} aria-hidden="true" />
                  <p>Комментариев под вашими видео пока нет.</p>
                </div>
              )}

              {!commentsLoading && !commentsLoaded && publishedVideos.length === 0 && (
                <div className="studio-empty">
                  <MessageCircle size={24} aria-hidden="true" />
                  <p>Сначала опубликуйте видео.</p>
                </div>
              )}
            </section>
          )}

          {activeTab === 'playlists' && (
            <section className="studio-panel studio-panel--full">
              <div className="studio-panel__heading">
                <div>
                  <h2>Плейлисты</h2>
                </div>
                <button className="studio-btn studio-btn--primary studio-btn--sm" type="button" onClick={() => setPlaylistOpen(true)}>
                  <Plus size={16} aria-hidden="true" />
                  Создать
                </button>
              </div>

              {playlists.length > 0 ? (
                <div className="studio-playlists">
                  {playlists.map((playlist) => (
                    <Link className="studio-playlist-row" key={playlist.id} to={`/playlists/${playlist.id}`}>
                      <img src={playlist.thumbnail_url || '/assets/video-thumb-source.png'} alt="" />
                      <div>
                        <strong>{playlist.title}</strong>
                        <span>{playlist.video_count} видео · {playlist.is_public ? 'Открытый' : 'Приватный'}</span>
                      </div>
                      <ExternalLink size={17} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="studio-empty studio-empty--large">
                  <ListVideo size={28} aria-hidden="true" />
                  <h3>Плейлистов пока нет</h3>
                  <p>Соберите видео в удобную подборку.</p>
                  <button type="button" onClick={() => setPlaylistOpen(true)}>Создать плейлист</button>
                </div>
              )}
            </section>
          )}

          {activeTab === 'channel' && (
            <section className="studio-channel-settings">
              <div className="studio-channel-settings__preview">
                <div
                  className="studio-channel-settings__banner"
                  style={{ backgroundImage: `url(${me.banner_url || '/assets/profile/profile-hero.png'})` }}
                />
                <img src={avatar} alt="" />
              </div>

              <div className="studio-channel-settings__copy">
                <h2 className="trusted-name">
                  {channelName}
                  {authorStatus === 'trusted' && <TrustedBadge size={20} />}
                </h2>
                <p>@{me.username}</p>
                {me.bio && <div>{me.bio}</div>}

                <div className="studio-channel-settings__actions">
                  <Link className="studio-btn studio-btn--primary" to={channelEditPath(me.username)}>
                    <img src="/assets/common/edit.svg" alt="" width={16} aria-hidden="true" />
                    Редактировать канал
                  </Link>
                  <Link className="studio-btn studio-btn--secondary" to={channelPath(me.username)}>
                    <ExternalLink size={16} aria-hidden="true" />
                    Открыть канал
                  </Link>
                </div>
              </div>
            </section>
          )}
        </main>
      </section>

      <StudioMobileNavigation activeTab={activeTab} username={me.username} />

      {authorStatus && (
        <UploadVideoModal
          open={uploadOpen}
          authorStatus={authorStatus}
          onClose={closeUpload}
          onVideoUploaded={(video) => {
            setVideos((items) => [video, ...items]);
            setUploadOpen(false);
            navigate('/studio/content');
            if (video.visibility === 'unlisted') {
              setAccessVideo(video);
            }
          }}
        />
      )}

      <StudioAuthorGate
        open={authorStatusChecked && !authorStatus}
        mode="setup"
        onRouteStepChange={() => navigate('/partners')}
        onResolved={resolveAuthorStatus}
      />

      <CreatePlaylistModal
        open={playlistOpen}
        onClose={() => setPlaylistOpen(false)}
        onCreated={(playlist) => {
          setPlaylists((items) => [playlist, ...items]);
          setPlaylistOpen(false);
        }}
      />

      {accessVideo && authorStatus && (
        <UploadVideoModal
          key={accessVideo.id}
          open
          editVideo={accessVideo}
          authorStatus={authorStatus}
          onClose={() => setAccessVideo(null)}
          onVideoUploaded={() => undefined}
          onVideoUpdated={(updated) => {
            setVideos((items) => items.map((video) => video.id === updated.id ? updated : video));
            setAccessVideo(null);
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteVideo)}
        title="Удалить видео?"
        description={deleteVideo ? `«${deleteVideo.title}» будет удалено навсегда.` : ''}
        confirmLabel={deleting ? 'Удаляем…' : 'Удалить'}
        onCancel={() => {
          if (!deleting) setDeleteVideo(null);
        }}
        onConfirm={() => void handleDeleteVideo()}
      />
    </div>
  );
};
