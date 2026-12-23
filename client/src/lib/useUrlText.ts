import { useEffect, useState } from 'react';

const COMMIT_AFTER_MS = 250;

/** Text that lives in the URL but types at full speed: the box updates at once and the URL follows when typing pauses. */
export const useUrlText = (value: string, commit: (next: string) => void) => {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const [written, setWritten] = useState<string | null>(null);

  // A new URL value is either our own write coming back or a change from outside, such as Clear filters.
  if (value !== seen) {
    setSeen(value);
    setWritten(null);
    if (value !== written) setText(value);
  }

  useEffect(() => {
    if (text === value) return;
    const timer = window.setTimeout(() => {
      setWritten(text);
      commit(text);
    }, COMMIT_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [text, value, commit]);

  return [text, setText] as const;
};
