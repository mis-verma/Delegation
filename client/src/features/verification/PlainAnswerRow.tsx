import { memo } from 'react';
import { ChevronDown, Flag } from 'lucide-react';
import { shortAnswer } from './shortAnswer';
import type { ChecklistInstanceItem } from '../../api/checklistInstances';

/** A good answer in one line. Opening it brings up the full question, to change it or send it back. */
export const PlainAnswerRow = memo(function PlainAnswerRow({ item, onOpen }: { item: ChecklistInstanceItem; onOpen: (id: string) => void }) {
  return (
    <button
      type="button"
      id={`item-${item.id}`}
      onClick={() => onOpen(item.id)}
      className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-3 py-2 text-left outline-none transition-colors duration-150 ease-out hover:bg-surface-hover/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 sm:px-4 [-webkit-tap-highlight-color:transparent]"
    >
      <span className="min-w-0 flex-1 t-card text-text">
        {item.label}
        {item.isCritical && <Flag size={12} className="ml-1.5 inline align-baseline text-text-muted" aria-label="Critical question" />}
      </span>
      <span className="max-w-[50%] shrink-0 break-words text-right t-card font-display font-semibold text-success">{shortAnswer(item)}</span>
      <ChevronDown size={16} aria-hidden className="shrink-0 text-text-light" />
    </button>
  );
});
