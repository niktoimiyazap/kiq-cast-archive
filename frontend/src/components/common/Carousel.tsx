import { useEffect, useRef, useState, type ReactNode } from 'react';

const DEFAULT_AUTOPLAY_DELAY = 5000;
const SWIPE_THRESHOLD = 40;

type CarouselProps = {
  ariaLabel: string;
  className?: string;
  slides: ReactNode[];
};

export const Carousel = ({ ariaLabel, className = '', slides }: CarouselProps) => {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const pointerStartX = useRef<number | null>(null);

  const showPrevious = () => {
    setActiveSlide((current) => (current - 1 + slides.length) % slides.length);
  };

  const showNext = () => {
    setActiveSlide((current) => (current + 1) % slides.length);
  };

  useEffect(() => {
    if (
      slides.length < 2
      || isPaused
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setInterval(showNext, DEFAULT_AUTOPLAY_DELAY);
    return () => window.clearInterval(timer);
  }, [isPaused, slides.length]);

  const finishSwipe = (clientX: number) => {
    if (pointerStartX.current === null || slides.length < 2) return;

    const distance = clientX - pointerStartX.current;
    pointerStartX.current = null;

    if (Math.abs(distance) < SWIPE_THRESHOLD) return;
    if (distance > 0) showPrevious();
    else showNext();
  };

  return (
    <section
      className={`carousel ${className}`.trim()}
      aria-label={ariaLabel}
      aria-roledescription="карусель"
      tabIndex={0}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') showPrevious();
        if (event.key === 'ArrowRight') showNext();
      }}
      onPointerDown={(event) => {
        pointerStartX.current = event.clientX;
      }}
      onPointerUp={(event) => finishSwipe(event.clientX)}
      onPointerCancel={() => {
        pointerStartX.current = null;
      }}
    >
      <div
        className="carousel__track"
        style={{ transform: `translateX(-${activeSlide * 100}%)` }}
      >
        {slides.map((slide, index) => (
          <div
            className="carousel__slide"
            role="group"
            aria-roledescription="слайд"
            aria-label={`${index + 1} из ${slides.length}`}
            aria-hidden={index !== activeSlide}
            key={index}
          >
            {slide}
          </div>
        ))}
      </div>

      {slides.length > 1 && (
        <div className="carousel__pagination" aria-label="Выбрать слайд">
          {slides.map((_, index) => {
            const distance = Math.abs(index - activeSlide);

            return (
              <button
                className="carousel__dot"
                type="button"
                data-distance={Math.min(distance, 4)}
                aria-label={`Показать слайд ${index + 1}`}
                aria-current={index === activeSlide ? 'true' : undefined}
                onClick={() => setActiveSlide(index)}
                key={index}
              />
            );
          })}
        </div>
      )}
    </section>
  );
};
