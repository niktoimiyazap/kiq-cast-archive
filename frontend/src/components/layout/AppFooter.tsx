import { Link } from 'react-router-dom';
import { pagePaths } from '../../types/navigation';

const pageLinks = [
  { label: 'Главная', to: pagePaths.home },
  { label: 'Видео', to: pagePaths.video },
  { label: 'Авторы', to: pagePaths.authors },
];

const socialLinks = [
  { label: 'ВКонтакте', icon: '/assets/sidebar/vk-logo.svg', href: 'https://vk.com/kiqmedia' },
  { label: 'Telegram', icon: '/assets/sidebar/telegram-logo.svg', href: 'https://t.me/kiqmedia' },
];

export const AppFooter = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="app-footer">
      <div className="app-footer__inner">
        <div className="app-footer__brand">
          <img src="/KIQ.png" alt="KIQ" />
          <p>© KIQ Media RUS<br />2021–{currentYear}</p>
        </div>

        <nav className="app-footer__column" aria-label="Страницы">
          <h2>Страницы</h2>
          {pageLinks.map((link) => <Link to={link.to} key={link.label}>{link.label}</Link>)}
        </nav>

        <nav className="app-footer__column app-footer__column--useful" aria-label="Поддержка">
          <h2>Поддержка</h2>
          <a href="https://t.me/kiqmanager" target="_blank" rel="noreferrer">Telegram</a>
        </nav>

        <div className="app-footer__socials" aria-label="Социальные сети">
          {socialLinks.map((social) => (
            <a
              href={social.href}
              target="_blank"
              rel="noreferrer"
              aria-label={social.label}
              key={social.label}
            >
              <img src={social.icon} alt="" />
            </a>
          ))}
        </div>

        <p className="app-footer__version">Версия: beta-0.01</p>
      </div>
    </footer>
  );
};
