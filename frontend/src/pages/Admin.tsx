import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Clapperboard,
  Copy,
  KeyRound,
  Eye,
  ExternalLink,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError, kiqApi, type AuditEntry, type MeProfile, type PlatformSettings, type TrustedAuthorApplication, type TrustedAuthorCode } from '../api/kiqApi';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { AdminCommentReports } from '../components/common/AdminCommentReports';
import { AdminAppeals, AdminSanctions } from '../components/common/AdminPolicy';
import { TrustedBadge } from '../components/common/TrustedBadge';
import { Modal } from '../components/common/Modal';
import { VideoPlayer } from '../components/video-player';
import '../styles/admin.css';

type Tab = 'overview' | 'moderation' | 'reports' | 'appeals' | 'applications' | 'videos' | 'users' | 'audit';
type AdminVideo = Awaited<ReturnType<typeof kiqApi.adminListVideos>>['items'][number];
type AdminModerationVideo = Awaited<ReturnType<typeof kiqApi.adminListModerationVideos>>['items'][number];
type AdminUser = Awaited<ReturnType<typeof kiqApi.adminListUsers>>['items'][number];
type Stats = Awaited<ReturnType<typeof kiqApi.adminGetStats>>;
type ConfirmAction = {
  title: string;
  description: string;
  confirmLabel: string;
  action: () => Promise<unknown>;
  message: string;
};

const tabs = [
  { id: 'overview', label: 'Обзор', title: 'Обзор и настройки', Icon: LayoutDashboard },
  { id: 'moderation', label: 'Модерация', title: 'Модерация видео', Icon: ShieldCheck },
  { id: 'reports', label: 'Жалобы', title: 'Жалобы на комментарии', Icon: ShieldCheck },
  { id: 'appeals', label: 'Обращения', title: 'Обращения авторов', Icon: ShieldCheck },
  { id: 'applications', label: 'Заявки на авторство', title: 'Заявки на авторство', Icon: UserPlus },
  { id: 'videos', label: 'Видео', title: 'Видео', Icon: Clapperboard },
  { id: 'users', label: 'Пользователи', title: 'Пользователи', Icon: Users },
  { id: 'audit', label: 'Журнал', title: 'Журнал модерации', Icon: History },
] as const;

const flags = [
  { key: 'uploads_enabled', title: 'Загрузка видео', description: 'Разрешить загрузку и публикацию новых видео.' },
  { key: 'registration_enabled', title: 'Регистрация', description: 'Разрешить создание новых аккаунтов.' },
  { key: 'trusted_applications_enabled', title: 'Заявки на доверенного автора', description: 'Разрешить отправку новых заявок в KIQ Cast Partners. Уже отправленные заявки останутся доступными для рассмотрения.' },
] as const;

const errorMessage = (err: unknown) => err instanceof Error ? err.message : 'Не удалось выполнить запрос';

export const AdminPage = () => {
  const [user, setUser] = useState<MeProfile | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [stats, setStats] = useState<Stats | null>(null);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [videos, setVideos] = useState<AdminVideo[]>([]);
  const [moderationVideos, setModerationVideos] = useState<AdminModerationVideo[]>([]);
  const [trustedApplications, setTrustedApplications] = useState<TrustedAuthorApplication[]>([]);
  const [reviewingApplication, setReviewingApplication] = useState<TrustedAuthorApplication | null>(null);
  const [applicationNote, setApplicationNote] = useState('');
  const [applicationVideoUrls, setApplicationVideoUrls] = useState<Record<number, string>>({});
  const [applicationVideosLoading, setApplicationVideosLoading] = useState(false);
  const [applicationVideosError, setApplicationVideosError] = useState('');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [trustedCodes, setTrustedCodes] = useState<TrustedAuthorCode[]>([]);
  const [trustedCodeModal, setTrustedCodeModal] = useState(false);
  const [trustedCodeLabel, setTrustedCodeLabel] = useState('');
  const [trustedCodeDays, setTrustedCodeDays] = useState(30);
  const [createdTrustedCode, setCreatedTrustedCode] = useState('');
  const [editingTrustedCode, setEditingTrustedCode] = useState<TrustedAuthorCode | null>(null);
  const [editTrustedCodeLabel, setEditTrustedCodeLabel] = useState('');
  const [editTrustedCodeDays, setEditTrustedCodeDays] = useState(30);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [moderating, setModerating] = useState<AdminVideo | null>(null);
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState<AdminModerationVideo | null>(null);
  const [reviewReason, setReviewReason] = useState('');
  const [previewing, setPreviewing] = useState<AdminModerationVideo | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [adminCreateMode, setAdminCreateMode] = useState<'search' | 'manual'>('search');
  const [adminSearch, setAdminSearch] = useState('');
  const [adminCandidates, setAdminCandidates] = useState<AdminUser[]>([]);
  const [adminSearchLoading, setAdminSearchLoading] = useState(false);
  const [confirming, setConfirming] = useState<ConfirmAction | null>(null);
  const [sanctionUser, setSanctionUser] = useState<AdminUser | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let active = true;
    localStorage.removeItem('kiq_admin_token');
    localStorage.removeItem('kiq_admin_user');
    kiqApi.restoreSession().then((me) => {
      if (active && me?.role === 'admin' && !me.is_banned) setUser(me);
    }).catch(() => {
      if (active) setError('Не удалось проверить сессию. Попробуйте войти ещё раз.');
    }).finally(() => {
      if (active) setRestoring(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        if (tab === 'overview') {
          const [summary, config] = await Promise.all([kiqApi.adminGetStats(), kiqApi.getPlatformSettings()]);
          if (active) {
            setStats(summary);
            setSettings(config);
          }
        } else if (tab === 'moderation') {
          const result = await kiqApi.adminListModerationVideos(search, page, 20);
          if (active) {
            setModerationVideos(result.items ?? []);
            setTotal(result.total);
          }
        } else if (tab === 'reports') {
          // Очередь жалоб загружается внутри AdminCommentReports.
        } else if (tab === 'applications') {
          const result = await kiqApi.adminListTrustedAuthorApplications('pending');
          if (active) {
            setTrustedApplications(result.items ?? []);
            setTotal(result.items?.length ?? 0);
          }
        } else if (tab === 'videos') {
          const result = await kiqApi.adminListVideos(search, page, 20);
          if (active) {
            setVideos(result.items ?? []);
            setTotal(result.total);
          }
        } else if (tab === 'users') {
          const [result, codes] = await Promise.all([
            kiqApi.adminListUsers(search, page, 20),
            kiqApi.adminListTrustedAuthorCodes(),
          ]);
          if (active) {
            setUsers(result.items ?? []);
            setTrustedCodes(codes.items ?? []);
            setTotal(result.total);
          }
        } else {
          const result = await kiqApi.adminAudit();
          if (active) setAudit(result);
        }
      } catch (err) {
        if (active) {
          setError(errorMessage(err));
          if (err instanceof ApiError && [401, 403].includes(err.status)) setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 200);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [user, tab, search, page, revision]);

  useEffect(() => {
    if (!creating || adminCreateMode !== 'search') return;

    const query = adminSearch.trim();
    if (!query) {
      setAdminCandidates([]);
      setAdminSearchLoading(false);
      return;
    }

    setAdminCandidates([]);
    setAdminSearchLoading(true);

    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const result = await kiqApi.adminListUsers(query, 1, 8);
        if (active) setAdminCandidates(result.items ?? []);
      } catch (err) {
        if (active) setError(errorMessage(err));
      } finally {
        if (active) setAdminSearchLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [creating, adminCreateMode, adminSearch]);

  const act = async (action: () => Promise<unknown>, message: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(message);
      setRevision((value) => value + 1);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const login = async (event: FormEvent) => {
    event.preventDefault();
    await act(async () => {
      await kiqApi.adminLogin({ email: email.trim(), password });
      const me = await kiqApi.me();
      if (me.role !== 'admin') throw new Error('Требуются права администратора');
      setPassword('');
      setUser(me);
    }, 'Вы вошли в панель управления');
  };

  const selectTab = (nextTab: Tab) => {
    setMobileNavOpen(false);
    setTab(nextTab);
    setSearch('');
    setPage(1);
    setTotal(0);
    setError('');
    setNotice('');
  };

  const closeAdminSearch = () => {
    setCreating(false);
    setAdminCreateMode('search');
    setAdminSearch('');
    setAdminCandidates([]);
    setAdminSearchLoading(false);
  };

  const closeModerationPreview = () => {
    setPreviewUrl('');
    setPreviewing(null);
    setPreviewLoading(false);
  };

  const openModerationPreview = (video: AdminModerationVideo) => {
    setPreviewing(video);
    setPreviewLoading(true);
    setError('');
  };

  useEffect(() => {
    if (!previewing) return;
    let active = true;
    const start = async () => {
      try {
        await kiqApi.adminStartModerationVideoSession();
        await kiqApi.adminCheckModerationVideo(previewing.id);
        if (active) setPreviewUrl(kiqApi.adminModerationVideoURL(previewing.id));
      } catch (err) {
        if (active) { setError(errorMessage(err)); setPreviewing(null); }
      } finally {
        if (active) setPreviewLoading(false);
      }
    };
    void start();
    const timer = window.setInterval(() => { void kiqApi.adminStartModerationVideoSession().catch(() => {}); }, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [previewing]);

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];
    const reviewVideos = reviewingApplication?.review_videos ?? [];

    setApplicationVideoUrls({});
    setApplicationVideosError('');

    if (!reviewingApplication || reviewVideos.length === 0) {
      setApplicationVideosLoading(false);
      return () => {
        active = false;
      };
    }

    setApplicationVideosLoading(true);
    void Promise.all(reviewVideos.map(async (video) => {
      const blob = await kiqApi.adminFetchVideo(video.id);
      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      return [video.id, url] as const;
    }))
      .then((entries) => {
        if (!active) return;
        setApplicationVideoUrls(Object.fromEntries(entries));
      })
      .catch((err) => {
        if (!active) return;
        setApplicationVideosError(errorMessage(err));
      })
      .finally(() => {
        if (active) setApplicationVideosLoading(false);
      });

    return () => {
      active = false;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [reviewingApplication]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const previousOverflow = document.body.style.overflow;
    const media = window.matchMedia('(max-width: 800px)');
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    const closeOnDesktop = () => {
      if (!media.matches) setMobileNavOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    media.addEventListener('change', closeOnDesktop);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
      media.removeEventListener('change', closeOnDesktop);
    };
  }, [mobileNavOpen]);

  const currentTab = tabs.find((item) => item.id === tab) ?? tabs[0];

  if (restoring) {
    return <main className="admin-session-check" role="status">Проверка сессии…</main>;
  }

  if (!user) {
    return (
      <main className="admin-layout">
        <div className="admin-login-wrapper">
          <div className="admin-login-card">
            <div className="admin-login-card__header">
              <img className="admin-login-logo" src="/KIQ_CAST_Logo.png" alt="KIQ Cast" />
              <p>Вход в панель управления</p>
            </div>
            {error && <p className="admin-error-box" role="alert">{error}</p>}
            <form className="admin-login-form" onSubmit={login}>
              <label className="admin-field">
                Электронная почта
                <input
                  className="admin-input"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>
              <label className="admin-field">
                Пароль
                <input
                  className="admin-input"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </label>
              <button className="admin-btn admin-btn--primary" disabled={busy}>
                {busy ? 'Вход…' : 'Войти'}
              </button>
            </form>
            <Link className="admin-login-back" to="/">
              <ArrowLeft size={16} aria-hidden="true" />
              На сайт
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="admin-layout admin-layout--panel">
      {mobileNavOpen && (
        <button type="button" className="admin-sidebar__scrim" aria-label="Закрыть меню управления" onClick={() => setMobileNavOpen(false)} />
      )}
      <aside className={`admin-sidebar ${mobileNavOpen ? 'is-open' : ''}`} id="admin-mobile-navigation">
        <div className="admin-sidebar__brand">
          <Link to="/" aria-label="KIQ Cast" onClick={() => setMobileNavOpen(false)}>
            <img src="/KIQ_CAST_Logo.png" alt="KIQ Cast" />
          </Link>
          <span>Управление</span>
          <button type="button" className="admin-sidebar__close admin-icon-btn" aria-label="Закрыть меню" onClick={() => setMobileNavOpen(false)}>
            <X size={19} aria-hidden="true" />
          </button>
        </div>

        <nav className="admin-nav" aria-label="Разделы управления">
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              className={`admin-nav__item ${tab === id ? 'is-active' : ''}`}
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => selectTab(id)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="admin-sidebar__footer">
          <Link to="/" onClick={() => setMobileNavOpen(false)}>
            <ExternalLink size={16} aria-hidden="true" />
            На сайт
          </Link>
        </div>
      </aside>

      <section className="admin-workspace">
        <header className="admin-topbar">
          <div className="admin-topbar__heading">
            <button
              type="button"
              className="admin-menu-toggle admin-icon-btn"
              aria-label="Открыть меню управления"
              aria-expanded={mobileNavOpen}
              aria-controls="admin-mobile-navigation"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <h1>{currentTab.title}</h1>
          </div>
          <div className="admin-topbar__actions">
            <Link className="admin-topbar__site-link" to="/" aria-label="На сайт">
              <ExternalLink size={18} aria-hidden="true" />
            </Link>
            <div className="admin-account">
              <strong>{user.display_name || user.username || 'Администратор'}</strong>
              <span>{user.email}</span>
            </div>
            <button
              className="admin-icon-btn"
              type="button"
              aria-label="Выйти"
              disabled={busy}
              onClick={() => void act(async () => {
                await kiqApi.logout();
                setUser(null);
              }, 'Вы вышли')}
            >
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className="admin-content" aria-busy={loading}>
          {(error || notice) && (
            <div className="admin-toast-stack" aria-live="polite">
              {error && <p className="admin-error-box" role="alert">{error}</p>}
              {notice && <p className="admin-notice" role="status">{notice}</p>}
            </div>
          )}

          {tab === 'appeals' && <AdminAppeals />}

          {tab === 'overview' && (
            <>
              <div className="admin-stats-grid">
                {[
                  ['Пользователи', stats?.total_users],
                  ['Администраторы', stats?.total_admins],
                  ['Заблокированы', stats?.banned_users],
                  ['Видео', stats?.total_videos],
                  ['Просмотры', stats?.total_views],
                ].map(([label, value]) => (
                  <div className="admin-stat-card" key={label}>
                    <span className="admin-stat-card__label">{label}</span>
                    <strong className="admin-stat-card__value">{value ?? '—'}</strong>
                  </div>
                ))}
              </div>

              <section className="admin-section">
                <div className="admin-section__heading">
                  <h2>Возможности платформы</h2>
                </div>
                <div className="admin-settings">
                  {flags.map(({ key, title, description }) => {
                    const enabled = settings?.[key] ?? false;
                    return (
                      <div className="admin-setting" key={key}>
                        <div>
                          <h3>{title}</h3>
                          <p>{description}</p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={title}
                          className={`admin-switch ${enabled ? 'is-on' : ''}`}
                          disabled={!settings || busy || loading}
                          onClick={() => void act(async () => {
                            setSettings(await kiqApi.adminUpdateSettings({ [key]: !settings?.[key] }));
                            window.dispatchEvent(new Event('kiq-platform-changed'));
                          }, 'Настройки сохранены')}
                        >
                          <span>{enabled ? 'Включено' : 'Отключено'}</span>
                          <span className="admin-switch__track" aria-hidden="true">
                            <span className="admin-switch__thumb" />
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {(tab === 'moderation' || tab === 'videos' || tab === 'users') && (
            <div className="admin-toolbar">
              <label className="admin-search-box">
                <Search size={18} aria-hidden="true" />
                <input
                  className="admin-input"
                  type="search"
                  aria-label="Поиск"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder={tab === 'users' ? 'Имя или почта' : 'Название или автор'}
                />
              </label>
              {tab === 'users' && (
                <div className="admin-toolbar__actions">
                  <button
                    className="admin-btn admin-btn--secondary"
                    type="button"
                    onClick={() => {
                      setCreatedTrustedCode('');
                      setTrustedCodeLabel('');
                      setTrustedCodeDays(30);
                      setTrustedCodeModal(true);
                    }}
                  >
                    <KeyRound size={17} aria-hidden="true" />
                    Новый код
                  </button>
                  <button
                    className="admin-btn admin-btn--primary"
                    onClick={() => {
                      setAdminCreateMode('search');
                      setCreating(true);
                    }}
                  >
                    <UserPlus size={17} aria-hidden="true" />
                    Добавить администратора
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'reports' && <AdminCommentReports />}

          {tab === 'moderation' && (
            <div className="admin-table-wrap">
              <table className="admin-table admin-table--moderation">
                <thead>
                  <tr>
                    <th>Видео</th>
                    <th>Автор</th>
                    <th>Доступ</th>
                    <th>Отправлено</th>
                    <th>Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {moderationVideos.map((video) => (
                    <tr key={video.id}>
                      <td data-label="Видео">
                        <div className="admin-moderation-video">
                          <img src={video.thumbnail_url || '/assets/video-thumb-source.png'} alt="" />
                          <div className="admin-cell">
                            <strong>{video.title}</strong>
                            <small>№ {video.id} · {video.duration || '00:00'}</small>
                          </div>
                        </div>
                      </td>
                      <td data-label="Автор">
                        <div className="admin-cell">
                          <span>{video.author_name}</span>
                          <small>{video.author_email}</small>
                        </div>
                      </td>
                      <td data-label="Доступ">
                        <span className="admin-status admin-status--pending">
                          {video.visibility === 'public' ? 'Открытый' : 'По ссылке'}
                        </span>
                      </td>
                      <td data-label="Отправлено">
                        <div className="admin-cell">{new Date(video.created_at).toLocaleString('ru-RU')}</div>
                      </td>
                      <td data-label="Действия">
                        <div className="admin-action-group">
                          <button
                            className="admin-btn admin-btn--secondary admin-btn--sm"
                            type="button"
                            disabled={busy || previewLoading}
                            onClick={() => void openModerationPreview(video)}
                          >
                            <Eye size={15} aria-hidden="true" />
                            Просмотреть
                          </button>
                          <button
                            className="admin-btn admin-btn--primary admin-btn--sm"
                            type="button"
                            disabled={busy}
                            onClick={() => void act(() => kiqApi.adminReviewVideo(video.id, 'approve'), 'Видео одобрено')}
                          >
                            <Check size={15} aria-hidden="true" />
                            Одобрить
                          </button>
                          <button
                            className="admin-btn admin-btn--danger admin-btn--sm"
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setReviewReason('');
                              setRejecting(video);
                            }}
                          >
                            <XCircle size={15} aria-hidden="true" />
                            Отклонить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!loading && moderationVideos.length === 0 && <p className="admin-empty">Очередь модерации пуста.</p>}
            </div>
          )}

          {tab === 'applications' && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Автор</th>
                    <th>О заявке</th>
                    <th>Отправлено</th>
                    <th>Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {trustedApplications.map((application) => (
                    <tr key={application.id}>
                      <td data-label="Автор">
                        <div className="admin-cell">
                          <strong>{application.display_name || application.username || 'Без имени'}</strong>
                          <small>{application.email}</small>
                        </div>
                      </td>
                      <td data-label="О заявке">
                        <div className="admin-cell">
                          <span className="admin-application-preview">{application.about}</span>
                          <small>
                            {(application.review_videos?.length ?? 0) === 2
                              ? '2 видео для проверки · контент подтверждён · правила приняты'
                              : 'Видео не привязаны · автору нужно выбрать их заново'}
                          </small>
                        </div>
                      </td>
                      <td data-label="Отправлено">
                        <div className="admin-cell">{new Date(application.created_at).toLocaleString('ru-RU')}</div>
                      </td>
                      <td data-label="Действия">
                        <button
                          className="admin-btn admin-btn--secondary admin-btn--sm"
                          type="button"
                          onClick={() => {
                            setApplicationNote('');
                            setReviewingApplication(application);
                          }}
                        >
                          <Eye size={15} aria-hidden="true" />
                          Просмотреть
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!loading && trustedApplications.length === 0 && <p className="admin-empty">Новых заявок нет.</p>}
            </div>
          )}

          {tab === 'videos' && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Видео</th>
                    <th>Автор</th>
                    <th>Статус</th>
                    <th>Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {videos.map((video) => (
                    <tr key={video.id}>
                      <td data-label="Видео">
                        <div className="admin-cell">
                          {video.status === 'ready' && video.visibility !== 'private' ? (
                            <Link className="admin-primary-link" to={`/video/${video.id}`}>{video.title}</Link>
                          ) : (
                            <strong>{video.title}</strong>
                          )}
                          <small>№ {video.id} · {video.views_count} просмотров</small>
                          {video.block_reason && <small className="admin-cell__warning">{video.block_reason}</small>}
                        </div>
                      </td>
                      <td data-label="Автор">
                        <div className="admin-cell">
                          <span>{video.author_name}</span>
                          <small>{video.author_email}</small>
                        </div>
                      </td>
                      <td data-label="Статус">
                        <div className="admin-cell">
                          <span className={`admin-status ${video.is_blocked || video.status === 'error' || video.status === 'rejected' ? 'admin-status--danger' : video.status === 'ready' ? 'admin-status--active' : video.status === 'pending' ? 'admin-status--pending' : ''}`}>
                            {video.is_blocked
                              ? 'Заблокировано'
                              : video.status === 'ready'
                                ? 'Опубликовано'
                                : video.status === 'pending'
                                  ? 'На модерации'
                                  : video.status === 'rejected'
                                    ? 'Отклонено'
                                    : video.status === 'error'
                                      ? 'Ошибка обработки'
                                      : 'Обработка'}
                          </span>
                          {video.moderation_reason && <small className="admin-cell__warning">{video.moderation_reason}</small>}
                        </div>
                      </td>
                      <td data-label="Действия">
                        <div className="admin-action-group">
                          {video.status === 'ready' && (
                            <button
                              className="admin-btn admin-btn--secondary admin-btn--sm"
                              disabled={busy}
                              onClick={() => {
                                if (video.is_blocked) {
                                  void act(() => kiqApi.adminModerateVideo(video.id, false), 'Видео восстановлено');
                                } else {
                                  setReason('');
                                  setModerating(video);
                                }
                              }}
                            >
                              {video.is_blocked ? 'Восстановить' : 'Заблокировать'}
                            </button>
                          )}
                          <button
                            className="admin-btn admin-btn--danger admin-btn--sm"
                            disabled={busy}
                            onClick={() => setConfirming({
                              title: 'Удалить видео?',
                              description: `«${video.title}» будет удалено навсегда. Это действие нельзя отменить.`,
                              confirmLabel: 'Удалить',
                              action: () => kiqApi.adminDeleteVideo(video.id),
                              message: 'Видео удалено',
                            })}
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!loading && videos.length === 0 && <p className="admin-empty">Видео не найдены.</p>}
            </div>
          )}

          {tab === 'users' && (
            <>
              <section className="admin-section admin-trusted-codes">
                <div className="admin-section__heading">
                  <div>
                    <h2>Доверенные авторы</h2>
                    <p>Создайте код, чтобы выдать автору галочку и публиковать новые видео без проверки.</p>
                  </div>
                </div>

                {createdTrustedCode && (
                  <div className="admin-trusted-code__created">
                    <div>
                      <span>Новый код — скопируйте его сейчас</span>
                      <code>{createdTrustedCode}</code>
                    </div>
                    <button
                      className="admin-btn admin-btn--secondary admin-btn--sm"
                      type="button"
                      onClick={() => void navigator.clipboard.writeText(createdTrustedCode)}
                    >
                      <Copy size={15} aria-hidden="true" />
                      Скопировать
                    </button>
                  </div>
                )}

                <div className="admin-table-wrap">
                  <table className="admin-table admin-table--trusted-codes">
                    <thead>
                      <tr>
                        <th>Код</th>
                        <th>Название</th>
                        <th>Статус</th>
                        <th>Действует до</th>
                        <th>Действия</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trustedCodes.map((code) => {
                        const expired = Boolean(code.expires_at && new Date(code.expires_at).getTime() <= Date.now());
                        const state = code.used_at ? 'Использован' : code.revoked_at ? 'Отозван' : expired ? 'Истёк' : 'Активен';
                        return (
                          <tr key={code.id}>
                            <td data-label="Код"><div className="admin-cell"><code>{code.code_prefix}</code></div></td>
                            <td data-label="Название"><div className="admin-cell">{code.label || '—'}</div></td>
                            <td data-label="Статус">
                              <span className={`admin-status ${state === 'Активен' ? 'admin-status--active' : state === 'Использован' ? 'admin-status--admin' : 'admin-status--danger'}`}>
                                {state}
                              </span>
                            </td>
                            <td data-label="Действует до">
                              <div className="admin-cell">{code.expires_at ? new Date(code.expires_at).toLocaleString('ru-RU') : '—'}</div>
                            </td>
                            <td data-label="Действия">
                              <div className="admin-action-group">
                                {!code.used_at && !code.revoked_at && (
                                  <>
                                    <button
                                      className="admin-btn admin-btn--secondary admin-btn--sm"
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        const remainingDays = code.expires_at
                                          ? Math.max(1, Math.ceil((new Date(code.expires_at).getTime() - Date.now()) / 86_400_000))
                                          : 30;
                                        setEditingTrustedCode(code);
                                        setEditTrustedCodeLabel(code.label);
                                        setEditTrustedCodeDays(Math.min(365, remainingDays));
                                      }}
                                    >
                                      Изменить
                                    </button>
                                    <button
                                      className="admin-btn admin-btn--secondary admin-btn--sm"
                                      type="button"
                                      disabled={busy}
                                      onClick={() => setConfirming({
                                        title: 'Отозвать код?',
                                        description: code.code_prefix + ' больше нельзя будет использовать.',
                                        confirmLabel: 'Отозвать',
                                        action: () => kiqApi.adminRevokeTrustedAuthorCode(code.id),
                                        message: 'Код отозван',
                                      })}
                                    >
                                      Отозвать
                                    </button>
                                  </>
                                )}
                                <button
                                  className="admin-btn admin-btn--secondary admin-btn--sm"
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirming({
                                    title: 'Удалить код?',
                                    description: code.used_at
                                      ? 'Код исчезнет из списка. Доверие у автора останется.'
                                      : 'Код исчезнет из списка и больше не будет работать.',
                                    confirmLabel: 'Удалить',
                                    action: () => kiqApi.adminDeleteTrustedAuthorCode(code.id),
                                    message: 'Код удалён',
                                  })}
                                >
                                  Удалить
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!loading && trustedCodes.length === 0 && <p className="admin-empty">Пока ни одного кода.</p>}
                </div>
              </section>

              <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Пользователь</th>
                    <th>Роль</th>
                    <th>Статус</th>
                    <th>Видео</th>
                    <th>Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((person) => (
                    <tr key={person.id}>
                      <td data-label="Пользователь">
                        <div className="admin-cell">
                          <strong className="admin-user-name">
                            {person.display_name || person.username || 'Без имени'}
                            {person.is_trusted && <TrustedBadge size={16} />}
                          </strong>
                          <small>{person.email}</small>
                          <small>{person.is_trusted ? 'Доверенный Автор' : 'Обычный Автор'}</small>
                          {person.trusted_at && <small>Выдан: {new Date(person.trusted_at).toLocaleDateString('ru-RU')} · {person.is_trusted ? 'Действует 6 месяцев' : 'Срок истёк'}</small>}
                        </div>
                      </td>
                      <td data-label="Роль">
                        <div className="admin-cell">
                          <span className={`admin-status ${person.role === 'admin' ? 'admin-status--admin' : ''}`}>
                            {person.role === 'admin' ? 'Администратор' : 'Пользователь'}
                          </span>
                        </div>
                      </td>
                      <td data-label="Статус">
                        <div className="admin-cell">
                          <span className={`admin-status ${person.is_banned ? 'admin-status--danger' : 'admin-status--active'}`}>
                            {person.is_banned ? 'Заблокирован' : 'Активен'}
                          </span>
                        </div>
                      </td>
                      <td data-label="Видео">
                        <div className="admin-cell">{person.video_count}</div>
                      </td>
                      <td data-label="Действия">
                        <div className="admin-action-group">
                          {person.trusted_at && (
                            <button
                              className="admin-btn admin-btn--secondary admin-btn--sm"
                              disabled={busy}
                              onClick={() => setConfirming({
                                title: 'Продлить статус Доверенного Автора?',
                                description: `Для ${person.display_name || person.email} начнётся новый шестимесячный срок. Проверьте соблюдение правил перед продлением.`,
                                confirmLabel: 'Продлить на 6 месяцев',
                                action: () => kiqApi.adminRenewTrustedAuthor(person.id),
                                message: 'Статус продлён на 6 месяцев',
                              })}
                            >
                              Продлить
                            </button>
                          )}
                          {person.is_trusted && (
                            <button
                              className="admin-btn admin-btn--secondary admin-btn--sm"
                              disabled={busy}
                              onClick={() => setConfirming({
                                title: 'Снять статус доверенного автора?',
                                description: `${person.display_name || person.email} снова будет отправлять новые видео на модерацию.`,
                                confirmLabel: 'Снять доверие',
                                action: () => kiqApi.adminRevokeTrustedAuthor(person.id),
                                message: 'Статус доверенного автора снят',
                              })}
                            >
                              Снять доверие
                            </button>
                          )}
                          <button type="button" className="admin-btn admin-btn--secondary admin-btn--sm" disabled={busy} onClick={() => setSanctionUser(person)}>Ограничения</button>
                          <button
                            className="admin-btn admin-btn--secondary admin-btn--sm"
                            disabled={busy || person.id === user.id}
                            onClick={() => setConfirming({
                              title: person.is_banned ? 'Разблокировать пользователя?' : 'Заблокировать пользователя?',
                              description: person.email,
                              confirmLabel: person.is_banned ? 'Разблокировать' : 'Заблокировать',
                              action: () => person.is_banned ? kiqApi.adminUnbanUser(person.id) : kiqApi.adminBanUser(person.id),
                              message: 'Статус пользователя обновлён',
                            })}
                          >
                            {person.is_banned ? 'Разблокировать' : 'Заблокировать'}
                          </button>
                          <button
                            className="admin-btn admin-btn--secondary admin-btn--sm"
                            disabled={busy || person.id === user.id}
                            onClick={() => setConfirming({
                              title: person.role === 'admin' ? 'Снять права администратора?' : 'Назначить администратором?',
                              description: person.email,
                              confirmLabel: person.role === 'admin' ? 'Снять права' : 'Назначить',
                              action: () => kiqApi.adminSetUserRole(person.id, person.role === 'admin' ? 'user' : 'admin'),
                              message: 'Права обновлены',
                            })}
                          >
                            {person.role === 'admin' ? 'Снять права' : 'Назначить администратором'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!loading && users.length === 0 && <p className="admin-empty">Пользователи не найдены.</p>}
              </div>
              {sanctionUser && <AdminSanctions userId={sanctionUser.id} name={sanctionUser.display_name || sanctionUser.email} onClose={() => setSanctionUser(null)} />}
            </>
          )}

          {(tab === 'users' || tab === 'videos' || tab === 'moderation') && (
            <div className="admin-pagination">
              <button
                className="admin-btn admin-btn--secondary"
                disabled={page === 1 || loading}
                onClick={() => setPage((value) => value - 1)}
              >
                Назад
              </button>
              <span>Страница {page} · Всего: {total}</span>
              <button
                className="admin-btn admin-btn--secondary"
                disabled={page * 20 >= total || loading}
                onClick={() => setPage((value) => value + 1)}
              >
                Далее
              </button>
            </div>
          )}

          {tab === 'audit' && (
            <section className="admin-section">
              <p className="admin-section__description">Последние 100 изменений настроек и решений по модерации.</p>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Администратор</th>
                      <th>Действие</th>
                      <th>Подробности</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.map((entry) => (
                      <tr key={entry.id}>
                        <td data-label="Дата"><div className="admin-cell">{new Date(entry.created_at).toLocaleString('ru-RU')}</div></td>
                        <td data-label="Администратор"><div className="admin-cell">№ {entry.actor_id}</div></td>
                        <td data-label="Действие">
                          <div className="admin-cell">
                            {{ 'settings.update': 'Изменены настройки', 'video.block': 'Блокировка видео', 'video.unblock': 'Восстановление видео', 'video.approve': 'Видео одобрено', 'video.reject': 'Видео отклонено' }[entry.action] || entry.action}
                            {entry.target_id ? ` № ${entry.target_id}` : ''}
                          </div>
                        </td>
                        <td data-label="Подробности"><div className="admin-cell">{entry.details}</div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!loading && audit.length === 0 && <p className="admin-empty">Изменений пока нет.</p>}
              </div>
            </section>
          )}
        </main>
      </section>

      {reviewingApplication && (
        <Modal
          open
          className="admin-application-modal"
          title="Заявка на авторство"
          onClose={() => {
            if (!busy) setReviewingApplication(null);
          }}
        >
          <div className="admin-application-review">
            <div className="admin-application-review__author">
              <strong>{reviewingApplication.display_name || reviewingApplication.username || 'Без имени'}</strong>
              <span>{reviewingApplication.email}</span>
              <small>{new Date(reviewingApplication.created_at).toLocaleString('ru-RU')}</small>
            </div>

            <section className="admin-application-review__body">
              <h3>Что планирует публиковать</h3>
              <p>{reviewingApplication.about}</p>
            </section>

            <div className="admin-application-review__videos">
              <div className="admin-application-review__videos-head">
                <strong>Видео для проверки</strong>
                <span>{reviewingApplication.review_videos?.length ?? 0}/2</span>
              </div>

              {(reviewingApplication.review_videos ?? []).length > 0 ? (
                <div className="admin-application-review__video-list">
                  {(reviewingApplication.review_videos ?? []).map((video) => (
                    <article className="admin-application-review__video" key={video.id}>
                      {applicationVideoUrls[video.id] ? (
                        <VideoPlayer src={applicationVideoUrls[video.id]} poster={video.thumbnail_url || undefined} title={video.title} />
                      ) : (
                        <div className="admin-application-review__video-loading">
                          {applicationVideosLoading ? 'Загружаем видео…' : 'Видео недоступно'}
                        </div>
                      )}
                      <div>
                        <strong>{video.title}</strong>
                        <small>
                          № {video.id} · {video.status === 'pending' ? 'на модерации' : video.visibility === 'private' ? 'приватное' : 'опубликовано'}
                        </small>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="admin-modal-note">
                  Видео к этой заявке не привязаны. Решение заблокировано, пока автор не выберет два ролика заново.
                </p>
              )}
              {applicationVideosError && <p className="admin-modal-note">{applicationVideosError}</p>}
            </div>

            <div className="admin-application-review__criteria">
              <span><Check size={15} aria-hidden="true" /> Свой контент или есть права на публикацию</span>
              <span><Check size={15} aria-hidden="true" /> Согласен соблюдать правила KIQ Cast</span>
            </div>

            <div className="admin-application-review__decision">
              <div className="admin-application-review__decision-head">
                <strong>Комментарий автору</strong>
                <span>{applicationNote.length}/500</span>
              </div>
              <p>Автор увидит этот текст в разделе партнёрства после решения. При отказе комментарий обязателен.</p>
              <textarea
                className="admin-input admin-textarea admin-application-review__decision-input"
                value={applicationNote}
                maxLength={500}
                aria-label="Комментарий автору"
                placeholder="Например: укажите, что нужно исправить, или добавьте короткий комментарий к одобрению."
                onChange={(event) => setApplicationNote(event.target.value)}
              />
            </div>

            <div className="admin-action-group admin-application-review__actions">
              <button
                className="admin-btn admin-btn--primary"
                type="button"
                disabled={busy || (reviewingApplication.review_videos?.length ?? 0) !== 2}
                onClick={() => void act(async () => {
                  await kiqApi.adminApproveTrustedAuthorApplication(reviewingApplication.id, applicationNote);
                  setReviewingApplication(null);
                  setApplicationNote('');
                }, 'Заявка одобрена, автор получил доверенный статус')}
              >
                <Check size={16} aria-hidden="true" />
                Принять
              </button>
              <button
                className="admin-btn admin-btn--danger"
                type="button"
                disabled={busy || (reviewingApplication.review_videos?.length ?? 0) !== 2}
                onClick={() => void act(async () => {
                  if (!applicationNote.trim()) throw new Error('Для отказа добавьте комментарий автору');
                  await kiqApi.adminRejectTrustedAuthorApplication(reviewingApplication.id, applicationNote);
                  setReviewingApplication(null);
                  setApplicationNote('');
                }, 'Заявка отклонена')}
              >
                <XCircle size={16} aria-hidden="true" />
                Отклонить
              </button>
            </div>
          </div>
        </Modal>
      )}

      {previewing && (
        <Modal
          open
          className="admin-moderation-modal"
          title="Просмотр перед публикацией"
          onClose={closeModerationPreview}
        >
          <div className="admin-moderation-preview-wrap">
            <div className="admin-moderation-preview-meta">
              <strong>{previewing.title}</strong>
              <span>{previewing.author_name} · {previewing.visibility === 'public' ? 'Открытый доступ' : 'Доступ по ссылке'}</span>
            </div>
            {previewLoading ? (
              <p className="admin-modal-note">Загружаем видео для проверки…</p>
            ) : previewUrl ? (
              <VideoPlayer src={previewUrl} title={previewing.title} />
            ) : null}
            <div className="admin-action-group admin-moderation-preview-actions">
              <button
                className="admin-btn admin-btn--primary"
                type="button"
                disabled={busy || previewLoading}
                onClick={() => void act(async () => {
                  await kiqApi.adminReviewVideo(previewing.id, 'approve');
                  closeModerationPreview();
                }, 'Видео одобрено')}
              >
                <Check size={16} aria-hidden="true" />
                Одобрить
              </button>
              <button
                className="admin-btn admin-btn--danger"
                type="button"
                disabled={busy || previewLoading}
                onClick={() => {
                  const video = previewing;
                  closeModerationPreview();
                  setReviewReason('');
                  setRejecting(video);
                }}
              >
                <XCircle size={16} aria-hidden="true" />
                Отклонить
              </button>
            </div>
          </div>
        </Modal>
      )}

      {rejecting && (
        <Modal
          open
          title="Отклонить видео"
          onClose={() => {
            if (!busy) setRejecting(null);
          }}
        >
          <form
            className="admin-modal-form"
            onSubmit={(event) => {
              event.preventDefault();
              void act(async () => {
                await kiqApi.adminReviewVideo(rejecting.id, 'reject', reviewReason);
                setRejecting(null);
                setReviewReason('');
              }, 'Видео отклонено');
            }}
          >
            <p className="admin-modal-subtitle">{rejecting.title}</p>
            <label className="admin-field">
              Причина
              <textarea
                className="admin-input admin-textarea"
                value={reviewReason}
                onChange={(event) => setReviewReason(event.target.value)}
                required
                maxLength={1000}
                placeholder="Что нужно исправить перед повторной публикацией"
              />
            </label>
            <button className="admin-btn admin-btn--danger" disabled={busy || !reviewReason.trim()}>
              {busy ? 'Отклоняем…' : 'Отклонить'}
            </button>
          </form>
        </Modal>
      )}

      {moderating && (
        <Modal
          open
          title="Заблокировать видео"
          onClose={() => {
            if (!busy) setModerating(null);
          }}
        >
          <form
            className="admin-modal-form"
            onSubmit={(event) => {
              event.preventDefault();
              void act(async () => {
                await kiqApi.adminModerateVideo(moderating.id, true, reason);
                setModerating(null);
              }, 'Видео заблокировано');
            }}
          >
            <p className="admin-modal-subtitle">{moderating.title}</p>
            {error && <p className="admin-error-box" role="alert">{error}</p>}
            <label className="admin-field">
              Причина
              <textarea
                className="admin-input admin-textarea"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
                maxLength={1000}
              />
            </label>
            <p className="admin-modal-note">Видео исчезнет из каталога и рекомендаций, а прямая ссылка станет недоступна.</p>
            <button className="admin-btn admin-btn--danger" disabled={busy || !reason.trim()}>
              Заблокировать
            </button>
          </form>
        </Modal>
      )}

      {trustedCodeModal && (
        <Modal
          open
          title="Новый код для автора"
          onClose={() => {
            if (!busy) setTrustedCodeModal(false);
          }}
        >
          <form
            className="admin-modal-form"
            onSubmit={(event) => {
              event.preventDefault();
              void act(async () => {
                const created = await kiqApi.adminCreateTrustedAuthorCode({
                  label: trustedCodeLabel.trim(),
                  expires_in_days: trustedCodeDays,
                });
                setCreatedTrustedCode(created.code);
                setTrustedCodeModal(false);
              }, 'Код создан');
            }}
          >
            <label className="admin-field">
              Название
              <input
                className="admin-input"
                value={trustedCodeLabel}
                onChange={(event) => setTrustedCodeLabel(event.target.value)}
                maxLength={100}
                placeholder="Например, Иван · партнёрский канал"
              />
            </label>
            <label className="admin-field">
              Срок, дней
              <input
                className="admin-input"
                type="number"
                min={1}
                max={365}
                value={trustedCodeDays}
                onChange={(event) => setTrustedCodeDays(Math.max(1, Math.min(365, Number(event.target.value) || 1)))}
              />
            </label>
            <p className="admin-modal-note">
              Код можно использовать один раз. После активации у автора появится галочка, а новые видео будут публиковаться сразу.
            </p>
            <button className="admin-btn admin-btn--primary" disabled={busy}>
              {busy ? 'Создаём…' : 'Создать'}
            </button>
          </form>
        </Modal>
      )}

      {editingTrustedCode && (
        <Modal
          open
          title="Изменить код"
          onClose={() => {
            if (!busy) setEditingTrustedCode(null);
          }}
        >
          <form
            className="admin-modal-form"
            onSubmit={(event) => {
              event.preventDefault();
              const code = editingTrustedCode;
              void act(async () => {
                await kiqApi.adminUpdateTrustedAuthorCode(code.id, {
                  label: editTrustedCodeLabel.trim(),
                  expires_in_days: editTrustedCodeDays,
                });
                setEditingTrustedCode(null);
              }, 'Код обновлён');
            }}
          >
            <p className="admin-modal-subtitle">{editingTrustedCode.code_prefix}</p>
            <label className="admin-field">
              Название
              <input
                className="admin-input"
                value={editTrustedCodeLabel}
                onChange={(event) => setEditTrustedCodeLabel(event.target.value)}
                maxLength={100}
              />
            </label>
            <label className="admin-field">
              Новый срок, дней
              <input
                className="admin-input"
                type="number"
                min={1}
                max={365}
                value={editTrustedCodeDays}
                onChange={(event) => setEditTrustedCodeDays(Math.max(1, Math.min(365, Number(event.target.value) || 1)))}
              />
            </label>
            <p className="admin-modal-note">Срок будет отсчитан заново от текущего момента.</p>
            <button className="admin-btn admin-btn--primary" disabled={busy}>
              {busy ? 'Сохраняем…' : 'Сохранить'}
            </button>
          </form>
        </Modal>
      )}

      {creating && (
        <Modal
          open
          className="admin-user-modal"
          title="Добавить администратора"
          onClose={() => {
            if (!busy) closeAdminSearch();
          }}
        >
          {adminCreateMode === 'search' ? (
            <div className="admin-user-picker">
              <label className="admin-search-box admin-user-picker__search">
                <Search size={18} aria-hidden="true" />
                <input
                  className="admin-input"
                  type="search"
                  autoFocus
                  data-modal-autofocus
                  value={adminSearch}
                  onChange={(event) => setAdminSearch(event.target.value)}
                  placeholder="Поиск по имени, @нику или почте"
                  aria-label="Найти пользователя"
                />
              </label>

              <div className="admin-user-picker__results" aria-busy={adminSearchLoading}>
                {!adminSearch.trim() && (
                  <p className="admin-user-picker__empty">Введите имя, @ник или почту пользователя</p>
                )}
                {adminSearch.trim() && adminSearchLoading && adminCandidates.length === 0 && (
                  <p className="admin-user-picker__empty">Ищем…</p>
                )}
                {adminSearch.trim() && !adminSearchLoading && adminCandidates.length === 0 && (
                  <p className="admin-user-picker__empty">Пользователи не найдены.</p>
                )}
                {adminCandidates.map((person) => {
                  const alreadyAdmin = person.role === 'admin';
                  return (
                    <button
                      key={person.id}
                      type="button"
                      className="admin-user-picker__item"
                      disabled={alreadyAdmin || busy}
                      onClick={() => {
                        closeAdminSearch();
                        setConfirming({
                          title: 'Назначить администратором?',
                          description: person.username
                            ? `${person.display_name || person.username} · @${person.username}`
                            : person.display_name || person.email,
                          confirmLabel: 'Назначить',
                          action: () => kiqApi.adminSetUserRole(person.id, 'admin'),
                          message: 'Администратор назначен',
                        });
                      }}
                    >
                      <img
                        src={person.avatar_url || '/assets/profile/profile-avatar.png'}
                        alt=""
                        className="admin-user-picker__avatar"
                      />
                      <span className="admin-user-picker__identity">
                        <strong>{person.display_name || person.username || 'Без имени'}</strong>
                        <span>{person.username ? `@${person.username}` : person.email}</span>
                        {alreadyAdmin && <small>Этот пользователь уже администратор</small>}
                      </span>
                      {!alreadyAdmin && <span className="admin-user-picker__action">Назначить</span>}
                    </button>
                  );
                })}
              </div>

              <div className="admin-user-picker__mode">
                <span>Не нашли пользователя?</span>
                <button
                  type="button"
                  className="admin-user-picker__mode-link"
                  onClick={() => setAdminCreateMode('manual')}
                >
                  Ввести вручную
                </button>
              </div>
            </div>
          ) : (
            <form
              className="admin-modal-form admin-manual-admin-form"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                void act(async () => {
                  await kiqApi.adminCreateAdmin({
                    email: String(data.get('email')),
                    username: String(data.get('username')),
                    display_name: String(data.get('display_name')),
                    password: String(data.get('password')),
                  });
                  closeAdminSearch();
                }, 'Администратор создан');
              }}
            >
              <label className="admin-field">
                Почта
                <input
                  className="admin-input"
                  name="email"
                  type="email"
                  autoFocus
                  data-modal-autofocus
                  required
                  autoComplete="off"
                />
              </label>
              <label className="admin-field">
                Имя пользователя
                <input className="admin-input" name="username" type="text" required autoComplete="off" maxLength={50} />
              </label>
              <label className="admin-field">
                Отображаемое имя
                <input className="admin-input" name="display_name" type="text" required autoComplete="off" maxLength={100} />
              </label>
              <label className="admin-field">
                Пароль
                <input
                  className="admin-input"
                  name="password"
                  type="password"
                  required
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  placeholder="8–72 символа"
                />
              </label>

              <button className="admin-btn admin-btn--primary" disabled={busy}>
                {busy ? 'Создаём…' : 'Создать администратора'}
              </button>
              <div className="admin-user-picker__mode">
                <span>Уже есть аккаунт?</span>
                <button
                  type="button"
                  className="admin-user-picker__mode-link"
                  disabled={busy}
                  onClick={() => setAdminCreateMode('search')}
                >
                  Найти пользователя
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      <ConfirmDialog
        open={Boolean(confirming)}
        title={confirming?.title ?? ''}
        description={confirming?.description ?? ''}
        confirmLabel={confirming?.confirmLabel ?? 'Подтвердить'}
        onCancel={() => {
          if (!busy) setConfirming(null);
        }}
        onConfirm={() => {
          if (!confirming) return;
          const pending = confirming;
          setConfirming(null);
          void act(pending.action, pending.message);
        }}
      />
    </div>
  );
};
