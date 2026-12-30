import { Clapperboard, House, LayoutDashboard, UserRound, UsersRound } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { authPaths, channelPath, pagePaths } from '../../types/navigation';

const currentProfile = (): string | null => {
  try {
    const profile = JSON.parse(localStorage.getItem('kiq-profile') ?? '{}') as { nickname?: string };
    return localStorage.getItem('kiq-authenticated') === 'true' ? profile.nickname || null : null;
  } catch {
    return null;
  }
};

export const AppMobileNavigation = () => {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const [profileHandle, setProfileHandle] = useState(currentProfile);

  useEffect(() => {
    const sync = () => setProfileHandle(currentProfile());
    window.addEventListener('kiq-profile-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('kiq-profile-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    setProfileHandle(currentProfile());
  }, [pathname]);

  const isVideo = pathname.startsWith('/video');
  const isAuthors = pathname.startsWith('/authors');
  const isProfile = pathname.startsWith('/channels/');
  const active = isProfile ? 'profile' : isAuthors ? 'authors' : isVideo ? 'video' : 'home';

  const openProfile = () => {
    if (profileHandle) {
      navigate(channelPath(profileHandle));
      return;
    }
    navigate(authPaths.login, { state: { authBackground: pathname + search + hash } });
  };

  return (
    <nav className="app-mobile-nav" aria-label="Навигация KIQ Cast">
      <Link to={pagePaths.home} className={`app-mobile-nav__item ${active === 'home' ? 'is-active' : ''}`} aria-current={active === 'home' ? 'page' : undefined}>
        <House size={21} aria-hidden="true" /><span>Главная</span>
      </Link>
      <Link to={pagePaths.video} className={`app-mobile-nav__item ${active === 'video' ? 'is-active' : ''}`} aria-current={active === 'video' ? 'page' : undefined}>
        <Clapperboard size={21} aria-hidden="true" /><span>Видео</span>
      </Link>
      <Link to={pagePaths.authors} className={`app-mobile-nav__item ${active === 'authors' ? 'is-active' : ''}`} aria-current={active === 'authors' ? 'page' : undefined}>
        <UsersRound size={21} aria-hidden="true" /><span>Авторы</span>
      </Link>
      <Link to="/studio" className="app-mobile-nav__item">
        <LayoutDashboard size={21} aria-hidden="true" /><span>Студия</span>
      </Link>
      <button type="button" className={`app-mobile-nav__item ${active === 'profile' ? 'is-active' : ''}`} onClick={openProfile} aria-current={active === 'profile' ? 'page' : undefined}>
        <UserRound size={21} aria-hidden="true" /><span>Профиль</span>
      </button>
    </nav>
  );
};
