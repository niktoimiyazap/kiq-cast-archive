import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { channelPath, pagePaths, type PageId } from '../../types/navigation';
import { kiqApi } from '../../api/kiqApi';
import { Tooltip } from '../common/Tooltip';
import { avatarForSize } from '../../utils/avatarUrl';

type SidebarNavItem = {
  id: string;
  label: string;
  icon: string;
  page?: PageId;
  path?: string;
  disabled?: boolean;
};

const mainNavigation: SidebarNavItem[] = [
  { id: 'home', page: 'home', path: pagePaths.home, label: 'Главная', icon: '/assets/sidebar/sidebar-item-1.svg' },
  { id: 'video', page: 'video', path: pagePaths.video, label: 'Видео', icon: '/assets/sidebar/sidebar-item-2.svg' },
  { id: 'audio', label: 'Аудио', icon: '/assets/sidebar/sidebar-item-3.svg', disabled: true },
  { id: 'authors', page: 'authors', path: pagePaths.authors, label: 'Авторы', icon: '/assets/sidebar/sidebar-bottom.svg' },
];

type AppSidebarProps = {
  activePage: PageId;
};

type NavigationStyle = CSSProperties & {
  '--active-index': number;
  '--main-active': number;
};

const getNavigationStyle = (activePage: PageId): NavigationStyle => {
  const activeIndex = mainNavigation.findIndex((item) => item.page === activePage);

  return {
    '--active-index': Math.max(0, activeIndex),
    '--main-active': activePage === 'authors' ? 0 : 1,
  };
};

type CreatorItem = {
  id: number;
  name: string;
  username: string;
  avatar: string;
};

export const AppSidebar = ({ activePage }: AppSidebarProps) => {
  const [creators, setCreators] = useState<CreatorItem[]>([]);

  useEffect(() => {
    let active = true;

    async function loadCreators() {
      try {
        const stored = JSON.parse(localStorage.getItem('kiq-profile') ?? '{}') as { id?: number };
        if (stored.id) {
          const follows = await kiqApi.getUserFollowing(stored.id, 1, 10);
          if (active && follows?.items?.length > 0) {
            setCreators(
              follows.items
                .filter((item) => Boolean(item.username))
                .map((item) => ({
                  id: item.id,
                  name: item.display_name || item.username || 'Автор',
                  username: item.username!,
                  avatar: avatarForSize(item.avatar_url, 64) || '/assets/profile/profile-avatar.png',
                }))
            );
            return;
          }
        }

        const videos = await kiqApi.getVideos('popular', 12);
        if (!active || !videos?.length) return;

        const uniqueAuthors = new Map<number, CreatorItem>();
        for (const video of videos) {
          if (!video.author?.username || uniqueAuthors.has(video.author.id)) continue;
          uniqueAuthors.set(video.author.id, {
            id: video.author.id,
            name: video.author.display_name || video.author.username,
            username: video.author.username,
            avatar: avatarForSize(video.author.avatar_url, 64) || '/assets/profile/profile-avatar.png',
          });
        }
        setCreators(Array.from(uniqueAuthors.values()).slice(0, 5));
      } catch {
        if (active) setCreators([]);
      }
    }

    void loadCreators();
    return () => {
      active = false;
    };
  }, []);

  return (
    <aside className="app-sidebar">
      <nav
        className="app-sidebar__nav"
        aria-label="Основная навигация"
        style={getNavigationStyle(activePage)}
      >
        <span className="app-sidebar__active-indicator" aria-hidden="true" />

        {mainNavigation.map((item) => {
          const disabled = item.disabled;

          if (disabled || !item.path || !item.page) {
            const unavailableLabel = 'Аудио — скоро';

            const disabledItem = (
              <span
                className="app-sidebar__nav-item"
                key={item.id}
                data-page={item.id}
                aria-label={unavailableLabel}
                aria-disabled="true"
                tabIndex={item.id === 'audio' ? 0 : undefined}
              >
                <img src={item.icon} alt="" />
                <span className="app-sidebar__nav-label">{item.label}</span>
              </span>
            );

            return item.id === 'audio' ? (
              <Tooltip label="Аудио — скоро" placement="top" touchPlacement="top" openOnTouch portal key={item.id}>
                {disabledItem}
              </Tooltip>
            ) : disabledItem;
          }

          return (
            <Link
              className="app-sidebar__nav-item"
              key={item.id}
              data-page={item.id}
              to={item.path}
              aria-label={item.label}
              aria-current={activePage === item.page ? 'page' : undefined}
            >
              <img src={item.icon} alt="" />
              <span className="app-sidebar__nav-label">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="app-sidebar__separator" />

      <Link
        className="app-sidebar__wide-item"
        to={pagePaths.authors}
        aria-label="Авторы"
        aria-current={activePage === 'authors' ? 'page' : undefined}
      >
        <img src="/assets/sidebar/sidebar-bottom.svg" alt="" />
      </Link>

      <div className="app-sidebar__creators" aria-label="Подписки">
        {creators.map((creator) => (
          <Link
            className="app-sidebar__avatar"
            to={channelPath(creator.username)}
            key={creator.id}
            title={creator.name}
            aria-label={creator.name}
          >
            <img
              src={creator.avatar}
              alt={creator.name}
              onError={(event) => {
                event.currentTarget.src = '/assets/profile/profile-avatar.png';
              }}
            />
          </Link>
        ))}
      </div>

      <div className="app-sidebar__separator" />

      <div className="app-sidebar__socials">
        <a href="https://vk.com/kiqmedia" target="_blank" rel="noreferrer" aria-label="ВКонтакте">
          <img src="/assets/sidebar/vk-logo.svg" alt="" />
        </a>
        <a href="https://t.me/kiqmedia" target="_blank" rel="noreferrer" aria-label="Telegram">
          <img src="/assets/sidebar/telegram-logo.svg" alt="" />
        </a>
      </div>
    </aside>
  );
};
