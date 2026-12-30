import { Link } from 'react-router-dom';
import { BannerCarousel } from '../common/BannerCarousel';
import { pagePaths } from '../../types/navigation';

const slides = [
  <Link key="video" className="hero-banner__slide" to={pagePaths.video} aria-label="Перейти к видео">
    <img src="/assets/hero-bg.png" alt="" />
  </Link>,
];

export const HeroBanner = () => (
  <BannerCarousel
    className="hero-banner"
    ariaLabel="Главные разделы KIQ Cast"
    slides={slides}
  />
);
