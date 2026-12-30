import { ArrowLeft, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { kiqApi } from '../../api/kiqApi';
import { AuthModal } from '../common/AuthModal';
import { Tooltip } from '../common/Tooltip';
import { authPaths, channelPath } from '../../types/navigation';
import { usePlatformSettings } from '../../api/usePlatformSettings';
import { Modal } from '../common/Modal';

type AuthLocationState = {
  authBackground?: string;
};

export const AppHeader = () => {
  const { settings, error: settingsError } = usePlatformSettings();
  const [isAdmin, setIsAdmin] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [authenticated, setAuthenticated] = useState(() => localStorage.getItem('kiq-authenticated') === 'true');
  const [searchQuery, setSearchQuery] = useState(() => new URLSearchParams(window.location.search).get('q') ?? '');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const [profileHandle, setProfileHandle] = useState<string | null>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('kiq-profile') ?? '{}') as { nickname?: string };
      return stored.nickname ?? null;
    } catch {
      return null;
    }
  });
  const authMode = location.pathname === authPaths.register ? 'register' : 'login';
  const authOpen = location.pathname === authPaths.login || location.pathname === authPaths.register;
  const locationState = location.state as AuthLocationState | null;

  useEffect(() => {
    if (location.pathname === '/video') {
      setSearchQuery(new URLSearchParams(location.search).get('q') ?? '');
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileSearchOpen) return;
    const frame = window.requestAnimationFrame(() => mobileSearchInputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [mobileSearchOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileSearchOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let active = true;
    void kiqApi.restoreSession().then((profile) => {
      if (!active) return;
      if (!profile) {
        localStorage.removeItem('kiq-authenticated');
        localStorage.removeItem('kiq-profile');
        setAuthenticated(false);
        setProfileHandle(null);
        return;
      }
      const compactProfile = {
        id: profile.id,
        nickname: profile.username || profile.display_name || profile.email.split('@')[0],
        avatar: profile.avatar_url || null,
        role: profile.role || 'user',
      };
      localStorage.setItem('kiq-authenticated', 'true');

      localStorage.setItem('kiq-profile', JSON.stringify(compactProfile));
      setAuthenticated(true);
      setIsAdmin(profile.role === 'admin');
      setProfileHandle(profile.username || null);
    }).catch(() => { if (active) { setAuthenticated(false); setProfileHandle(null); } });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const syncProfile = () => {
      try {
        const stored = JSON.parse(localStorage.getItem('kiq-profile') ?? '{}') as {
          nickname?: string;
          role?: string;
        };
        setProfileHandle(stored.nickname ?? null);
        setAuthenticated(Boolean(stored.nickname));
        setIsAdmin(stored.role === 'admin');
      } catch {
        setProfileHandle(null);
      }
    };

    window.addEventListener('kiq-profile-updated', syncProfile);
    return () => window.removeEventListener('kiq-profile-updated', syncProfile);
  }, []);

  const openProfile = () => {
    if (authenticated && profileHandle) {
      navigate(channelPath(profileHandle));
      return;
    }

    const authBackground = `${location.pathname}${location.search}${location.hash}`;
    navigate(authPaths.login, { state: { authBackground } satisfies AuthLocationState });
  };

  const closeAuth = () => {
    navigate(locationState?.authBackground ?? '/', { replace: true });
  };

  const changeAuthMode = (mode: 'login' | 'register') => {
    navigate(authPaths[mode], { replace: true, state: location.state });
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = searchQuery.trim();
    setMobileSearchOpen(false);
    navigate(query ? `/video?q=${encodeURIComponent(query)}` : '/video');
  };

  const clearSearch = () => {
    setSearchQuery('');
    window.requestAnimationFrame(() => mobileSearchInputRef.current?.focus());
  };

  const completeAuth = (profile: { nickname: string; avatar?: string | null }) => {
    localStorage.setItem('kiq-authenticated', 'true');
    localStorage.setItem('kiq-profile', JSON.stringify(profile));
    setAuthenticated(true);
    setProfileHandle(profile.nickname);
    navigate(channelPath(profile.nickname), { replace: true });
  };

  return (
    <>
      <header className="app-header">
        <a className="app-header__brand" href="/" aria-label="KIQ Cast">
          <img src="/assets/header/header-left.png" alt="KIQ Cast" />
        </a>
        {isAdmin && <Link className="app-header__admin" to="/admin">Управление</Link>}

        <form className="app-header__search app-header__search--desktop" role="search" onSubmit={submitSearch}>
          <label className="app-header__search-field">
            <img className="app-header__search-glyph" src="/assets/search-glyph.svg" alt="" />
            <span className="sr-only">Поиск</span>
            <input
              type="search"
              name="q"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Поиск видео"
              autoComplete="off"
            />
            {searchQuery && (
              <button className="app-header__search-clear" type="button" aria-label="Очистить поиск" onClick={clearSearch}>
                <X size={17} aria-hidden="true" />
              </button>
            )}
          </label>
          <button className="app-header__search-submit" type="submit" aria-label="Найти">
            <img className="app-header__search-submit-icon" src="/assets/search-glyph.svg" alt="" />
          </button>
        </form>

        <button
          className="app-header__mobile-search-button"
          type="button"
          aria-label="Открыть поиск"
          aria-expanded={mobileSearchOpen}
          onClick={() => setMobileSearchOpen(true)}
        >
          <img src="/assets/search-glyph.svg" alt="" />
        </button>

        <div className="app-header__actions">
          {authenticated && (
            <button
              className="app-header__upload"
              type="button"
              title="Открыть студию"
              aria-label="Студия"
              onClick={() => navigate('/studio')}
            >
              <span className="app-header__studio-particles" aria-hidden="true"><i /><i /><i /><i /></span>
              <span className="app-header__studio-icon" aria-hidden="true">✦</span>
              <span className="app-header__studio-label">Студия</span>
            </button>
          )}
          <Tooltip label="Уведомления" placement="bottom">
            <button className="app-header__icon-button" type="button" aria-label="Уведомления">
              <img src="/assets/header/header-icon-2.svg" alt="" />
            </button>
          </Tooltip>
          <Tooltip label="Профиль" placement="bottom">
            <button className="app-header__profile" type="button" aria-label="Профиль" onClick={openProfile}>
              <img className="app-header__desktop-icon" src="/assets/header/header-right-group.svg" alt="" />
              <img className="app-header__mobile-icon" src="/assets/mobile/profile-glyph.svg" alt="" />
            </button>
          </Tooltip>
        </div>
      </header>

      <div className={`app-search-mobile${mobileSearchOpen ? ' app-search-mobile--open' : ''}`} aria-hidden={!mobileSearchOpen}>
        <button className="app-search-mobile__back" type="button" aria-label="Закрыть поиск" onClick={() => setMobileSearchOpen(false)}>
          <ArrowLeft size={22} aria-hidden="true" />
        </button>
        <form className="app-search-mobile__form" role="search" onSubmit={submitSearch}>
          <label className="app-search-mobile__field">
            <img className="app-search-mobile__glyph" src="/assets/search-glyph.svg" alt="" />
            <span className="sr-only">Поиск</span>
            <input
              ref={mobileSearchInputRef}
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Поиск видео"
              autoComplete="off"
              tabIndex={mobileSearchOpen ? 0 : -1}
            />
            {searchQuery && (
              <button type="button" aria-label="Очистить поиск" onClick={clearSearch} tabIndex={mobileSearchOpen ? 0 : -1}>
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </label>
          <button className="app-search-mobile__submit" type="submit" tabIndex={mobileSearchOpen ? 0 : -1}>Найти</button>
        </form>
      </div>
      <button
        className={`app-search-mobile__backdrop${mobileSearchOpen ? ' app-search-mobile__backdrop--open' : ''}`}
        type="button"
        aria-label="Закрыть поиск"
        tabIndex={mobileSearchOpen ? 0 : -1}
        onClick={() => setMobileSearchOpen(false)}
      />

      {authMode === 'register' && authOpen && !settings?.registration_enabled
        ? <Modal open title="Регистрация" onClose={closeAuth}><p>{settingsError || (settings ? 'Регистрация временно отключена администратором.' : 'Проверка доступности регистрации…')}</p><button onClick={() => changeAuthMode('login')}>Войти в существующий аккаунт</button></Modal>
        : <AuthModal mode={authMode} open={authOpen} onClose={closeAuth} onModeChange={changeAuthMode} onAuthenticated={completeAuth} />}
    </>
  );
};
