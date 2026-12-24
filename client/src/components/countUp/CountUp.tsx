import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../../lib/useMediaQuery';

const DURATION_MS = 600;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

interface CountUpProps {
  value: number;
  format?: (n: number) => string;
  fromZero?: boolean;
  decimals?: number;
}

export const CountUp = ({ value, format = (n) => n.toLocaleString(), fromZero = false, decimals = 0 }: CountUpProps) => {
  const scale = 10 ** decimals;
  const reduceMotion = usePrefersReducedMotion();
  const [shown, setShown] = useState(fromZero ? 0 : value);
  const shownRef = useRef(fromZero ? 0 : value);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    if (reduceMotion || !Number.isFinite(value)) return;
    const from = shownRef.current;
    if (from === value) return;
    // Timed from the first frame: a frame's clock can be behind performance.now(), which would count below the start.
    let started: number | null = null;
    const tick = (now: number) => {
      started ??= now;
      const t = Math.min(1, (now - started) / DURATION_MS);
      const next = Math.round((from + (value - from) * easeOutCubic(t)) * scale) / scale;
      shownRef.current = next;
      setShown(next);
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [value, reduceMotion, scale]);

  return <>{format(reduceMotion || !Number.isFinite(value) ? value : shown)}</>;
};
