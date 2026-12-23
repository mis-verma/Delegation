import { memo } from 'react';
import { cn } from '@/lib/utils';
import type { DayCell } from '../../api/exceptions';
import { dayLookOf, dayMonthOf } from './attentionDisplay';
import { DAY_CELL_ATTR } from './dayPopup/dayCell';

interface FillDayCellProps {
  userId: string;
  personName: string;
  cell: DayCell;
  /** A day after today: nothing can be filled yet. */
  future?: boolean;
  /** Its popup is open. */
  selected?: boolean;
  onOpen: (userId: string, date: string, el: HTMLElement) => void;
}

const BOX = 'mx-auto flex size-11 items-center justify-center sm:size-9';

/** One day of one person. Only the press lives here: the grid owns a single popup, so a month of people stays light. */
export const FillDayCell = memo(({ userId, personName, cell, future = false, selected = false, onOpen }: FillDayCellProps) => {
  const look = dayLookOf(cell);
  const Glyph = look.glyph;
  const label = future ? `${dayMonthOf(cell.date)}: not yet` : `${dayMonthOf(cell.date)}: ${look.label}${cell.total ? ` (${cell.done} of ${cell.total} done)` : ''}`;

  // Nothing was due, so there is nothing to open: a faint dot, never a ring that could read as "still open".
  if (future || cell.total === 0) {
    return (
      <span role="img" aria-label={label} title={label} className={BOX}>
        {!future && Glyph ? <Glyph size={14} strokeWidth={3} className="text-text-light" aria-hidden="true" /> : <span aria-hidden="true" className="size-1.5 rounded-full bg-border" />}
      </span>
    );
  }

  const half = cell.state === 'open' && (!!cell.started || cell.done > 0);
  return (
    <button
      type="button"
      {...{ [DAY_CELL_ATTR]: `${userId}|${cell.date}` }}
      aria-haspopup="dialog"
      aria-expanded={selected}
      aria-label={`${personName}, ${label}. Show the answers`}
      title={label}
      onClick={(e) => onOpen(userId, cell.date, e.currentTarget)}
      className={cn(BOX, 'cursor-pointer rounded-lg outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40', selected && 'bg-primary-500/15 ring-2 ring-inset ring-primary-500/50')}
    >
      <span aria-hidden="true" className={cn('flex size-6 items-center justify-center sm:size-7', look.disc)}>
        {Glyph ? <Glyph size={14} strokeWidth={3} /> : half && <span className="size-2 rounded-full bg-primary-500" />}
      </span>
    </button>
  );
});
FillDayCell.displayName = 'FillDayCell';
