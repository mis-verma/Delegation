import { useEffect } from 'react';

/** Dark surfaces waste ink and turn unreadable on paper, so printing always uses the light theme. */
export const usePrintInLightTheme = () => {
  useEffect(() => {
    const root = document.documentElement;
    let previous: string | null = null;
    const before = () => {
      previous = root.getAttribute('data-theme');
      if (previous === 'dark') root.setAttribute('data-theme', 'light');
    };
    const after = () => {
      if (previous === 'dark') root.setAttribute('data-theme', 'dark');
      previous = null;
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
};
