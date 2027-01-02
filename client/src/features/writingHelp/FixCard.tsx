import { useEffect, useLayoutEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { Button } from '../../components/button';
import type { WritingIssue } from './issues';

const GAP = 6;
const EDGE = 8;

interface FixCardProps {
  issue: WritingIssue;
  onFix: (fix: string) => void;
  onIgnore: () => void;
  onClose: () => void;
}

/** Opens at the marked word. The box keeps the cursor throughout, so a phone's keyboard stays up. */
export const FixCard = ({ issue, onFix, onIgnore, onClose }: FixCardProps) => {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const card = ref.current;
    const mark = document.querySelector(`[data-writing-mark="${issue.start}"]`)?.getClientRects()[0];
    if (!card || !mark) return;
    const view = window.visualViewport;
    const bottom = (view?.offsetTop ?? 0) + (view?.height ?? window.innerHeight);
    const below = mark.bottom + GAP;
    const top = below + card.offsetHeight + EDGE > bottom ? mark.top - GAP - card.offsetHeight : below;
    card.style.top = `${Math.max(EDGE, top)}px`;
    card.style.left = `${Math.max(EDGE, Math.min(mark.left, document.documentElement.clientWidth - card.offsetWidth - EDGE))}px`;
  }, [issue]);

  useEffect(() => {
    const card = ref.current;
    // A dialog under the card must not take a press on it as a press outside, nor Escape as its own.
    const keepPress = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const keepFocus = (e: MouseEvent) => e.preventDefault();
    const onPointerDown = (e: PointerEvent) => {
      if (!card?.contains(e.target as Node)) onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    card?.addEventListener('pointerdown', keepPress);
    card?.addEventListener('mousedown', keepFocus);
    window.addEventListener('pointerdown', onPointerDown, { capture: true });
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      card?.removeEventListener('pointerdown', keepPress);
      card?.removeEventListener('mousedown', keepFocus);
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
      window.removeEventListener('keydown', onKeyDown, { capture: true });
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="group"
      aria-label={issue.type === 'spelling' ? `Spelling: ${issue.text}` : `Grammar: ${issue.text}`}
      className="pointer-events-auto fixed z-[86] flex w-max max-w-[min(20rem,calc(100vw-1rem))] flex-col gap-2 rounded-2xl border border-border bg-surface p-2 shadow-float animate-in fade-in-0 zoom-in-97 duration-150 motion-reduce:animate-none"
    >
      {issue.reason && <p className="px-2 pt-1 t-meta text-text-secondary">{issue.reason}</p>}
      <div className="flex flex-wrap gap-1.5">
        {issue.fixes.map((fix, i) => (
          <Button
            key={fix}
            size="sm"
            variant={i === 0 ? 'primary' : 'outline'}
            tabIndex={-1}
            onClick={() => onFix(fix)}
            className={i === 0 ? 'bg-primary-800 text-white hover:bg-primary-900 dark:bg-primary-500 dark:hover:bg-primary-400' : undefined}
          >
            {fix || `Remove "${issue.text}"`}
          </Button>
        ))}
      </div>
      <Button size="sm" variant="ghost" tabIndex={-1} onClick={onIgnore} className="self-start px-2">
        <Check size={16} aria-hidden />
        Not a mistake
      </Button>
    </div>
  );
};
