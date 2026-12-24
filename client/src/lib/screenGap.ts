interface ScreenSize {
  screenWidth: number;
  screenHeight: number;
  innerWidth: number;
  innerHeight: number;
}

/** Taller than any iPhone status bar: a bigger difference is the keyboard, not the strip. */
const MAX_GAP = 80;

/** How far the page stops above the bottom of the screen, or null when that cannot be told (keyboard up, split view). */
export const screenGap = ({ screenWidth, screenHeight, innerWidth, innerHeight }: ScreenSize): number | null => {
  if (innerWidth > innerHeight) return 0;
  const gap = screenHeight - innerHeight;
  return innerWidth === screenWidth && gap >= 0 && gap <= MAX_GAP ? gap : null;
};

/** iPhone and iPad apps opened from the Home Screen only: no other browser has `navigator.standalone` set to true. */
export const trackScreenGap = () => {
  if ((navigator as Navigator & { standalone?: boolean }).standalone !== true) return;
  const { style } = document.documentElement;
  const sync = () => {
    const { innerWidth, innerHeight } = window;
    const gap = screenGap({ screenWidth: screen.width, screenHeight: screen.height, innerWidth, innerHeight });
    if (gap === null) return;
    style.setProperty('--screen-gap', `${gap}px`);
    style.setProperty('--app-height', `${innerHeight}px`);
  };
  sync();
  window.addEventListener('resize', sync);
  window.addEventListener('pageshow', sync);
};
