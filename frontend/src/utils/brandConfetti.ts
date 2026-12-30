import confetti from 'canvas-confetti';

export const launchBrandConfetti = (source: HTMLElement) => {
  const rect = source.getBoundingClientRect();
  const styles = getComputedStyle(document.documentElement);
  const accent = styles.getPropertyValue('--color-accent').trim();
  const accentBright = styles.getPropertyValue('--color-accent-bright').trim();

  void confetti({
    particleCount: 56,
    spread: 62,
    startVelocity: 26,
    gravity: 0.9,
    scalar: 0.78,
    ticks: 150,
    origin: {
      x: (rect.left + rect.width / 2) / window.innerWidth,
      y: (rect.top + rect.height / 2) / window.innerHeight,
    },
    colors: [accent, accentBright],
    disableForReducedMotion: true,
  });
};
