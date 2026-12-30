import type { ReactNode } from 'react';
import { Carousel } from './Carousel';

type BannerCarouselProps = {
  ariaLabel: string;
  className?: string;
  slides: ReactNode[];
};

export const BannerCarousel = ({
  ariaLabel,
  className = '',
  slides,
}: BannerCarouselProps) => (
  <Carousel
    className={`banner-carousel ${className}`.trim()}
    ariaLabel={ariaLabel}
    slides={slides}
  />
);
