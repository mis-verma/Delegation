import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Avatar, Button, SelectMark } from '../../../components';
import type { CleanupPerson } from '../../../api/checklistInstances';
import { plural } from '../checklistDisplay';

const SHOWN_FIRST = 12;

interface PeopleTicksProps {
  people: readonly CleanupPerson[];
  excluded: ReadonlySet<string>;
  onChange: (excluded: ReadonlySet<string>) => void;
}

/** Everyone whose runs would go. Unticking a person keeps theirs. */
export const PeopleTicks = ({ people, excluded, onChange }: PeopleTicksProps) => {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? people : people.slice(0, SHOWN_FIRST);
  const picked = people.filter((p) => !excluded.has(p.id)).length;
  const allPicked = picked === people.length;

  const toggle = (id: string) => {
    const next = new Set(excluded);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <h2 className="t-card font-display font-bold text-text">Whose runs <span className="font-medium tabular-nums text-text-muted">{picked} of {people.length}</span></h2>
          <p className="t-meta text-text-muted">Untick anyone whose runs should stay.</p>
        </div>
        <Button type="button" variant="ghost" size="sm" className="shrink-0 pointer-coarse:h-11" onClick={() => onChange(allPicked ? new Set(people.map((p) => p.id)) : new Set())}>
          {allPicked ? 'Untick all' : 'Tick all'}
        </Button>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 min-[112rem]:grid-cols-4" aria-label="People">
        {shown.map((p) => {
          const on = !excluded.has(p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(p.id)}
                className={cn(
                  'flex min-h-12 w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-1.5 text-left outline-none transition-[background-color,border-color,scale] duration-150 ease-out active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40',
                  on ? 'border-primary-500/40 bg-primary-500/5' : 'border-border bg-surface hover:border-border-hover',
                )}
              >
                <SelectMark selected={on} />
                <Avatar name={p.name} size="sm" />
                <span className="line-clamp-2 min-w-0 flex-1 text-sm font-medium leading-snug text-text">{p.name}{p.isActive ? '' : ' (left)'}</span>
                <span className="shrink-0 t-meta tabular-nums text-text-muted">{plural(p.runs, 'run')}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {people.length > SHOWN_FIRST && (
        <Button type="button" variant="ghost" size="sm" className="self-center pointer-coarse:h-11" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer' : `Show all ${people.length}`}
        </Button>
      )}
    </div>
  );
};
