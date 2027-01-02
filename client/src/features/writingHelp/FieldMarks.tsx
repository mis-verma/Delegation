import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { WritingIssue } from './issues';
import { copyTextLayout, fieldBoxes, type TypingField } from './typingField';

/** Catches the box moving for a reason that fires no event, such as a row opening above it. */
const FOLLOW_MS = 200;

/** The line sits a little below the letters, which a box without space at the bottom would cut off. */
const UNDERLINE_ROOM = 4;

const MARK_CLASS: Record<WritingIssue['type'], string> = {
  spelling: 'decoration-danger',
  grammar: 'decoration-primary-500 dark:decoration-primary-300',
};

interface FieldMarksProps {
  field: TypingField;
  text: string;
  issues: readonly WritingIssue[];
}

/** The underlines: the same text laid out invisibly over the box, with a wavy line under each mistake. */
export const FieldMarks = ({ field, text, issues }: FieldMarksProps) => {
  const windowRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const place = () => {
      const view = windowRef.current;
      const copy = textRef.current;
      if (!view || !copy) return;
      const { inside, seen } = fieldBoxes(field);
      view.style.left = `${seen.left}px`;
      view.style.top = `${seen.top}px`;
      view.style.width = `${Math.max(0, seen.right - seen.left)}px`;
      view.style.height = `${Math.max(0, seen.bottom - seen.top + UNDERLINE_ROOM)}px`;
      copy.style.transform = `translate(${inside.left - seen.left - field.scrollLeft}px, ${inside.top - seen.top - field.scrollTop}px)`;
    };
    const layOut = () => {
      if (textRef.current) copyTextLayout(field, textRef.current);
      place();
    };
    layOut();
    const resized = new ResizeObserver(layOut);
    resized.observe(field);
    const follow = window.setInterval(place, FOLLOW_MS);
    window.addEventListener('scroll', place, { capture: true, passive: true });
    window.addEventListener('resize', layOut);
    return () => {
      resized.disconnect();
      window.clearInterval(follow);
      window.removeEventListener('scroll', place, { capture: true });
      window.removeEventListener('resize', layOut);
    };
  }, [field]);

  const parts: ReactNode[] = [];
  let from = 0;
  for (const issue of issues) {
    parts.push(text.slice(from, issue.start));
    parts.push(
      <span key={issue.start} data-writing-mark={issue.start} className={cn('underline decoration-wavy decoration-from-font underline-offset-3 [text-decoration-skip-ink:none]', MARK_CLASS[issue.type])}>
        {text.slice(issue.start, issue.end)}
      </span>,
    );
    from = issue.end;
  }
  parts.push(text.slice(from));

  return (
    <div ref={windowRef} aria-hidden className="pointer-events-none fixed z-[82] overflow-hidden">
      <div ref={textRef} className="absolute left-0 top-0 box-border text-transparent">{parts}</div>
    </div>
  );
};
