import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Task } from '../../api/task';

export const TaskDetailRow = ({ label, icon: Icon, tone, children }: { label: string; icon: LucideIcon; tone: string; children: ReactNode }) => (
  <div className="flex min-h-14 min-w-0 items-center gap-3 py-2.5">
    <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg text-white', tone)} aria-hidden="true">
      <Icon className="size-4" strokeWidth={2.25} />
    </span>
    <dt className="w-20 shrink-0 t-card font-display font-semibold text-text-secondary lg:sr-only">{label}</dt>
    <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</dd>
  </div>
);

const PRIORITIES: readonly Task['priority'][] = ['low', 'medium', 'high'];

const PRIORITY_SEGMENT: Record<Task['priority'], { label: string; on: string }> = {
  low: { label: 'Low', on: 'bg-surface text-text ring-1 ring-border/60' },
  medium: { label: 'Medium', on: 'bg-priority-medium/10 text-priority-medium-ink ring-1 ring-priority-medium/30' },
  high: { label: 'High', on: 'bg-priority-high/10 text-priority-high-ink ring-1 ring-priority-high/30' },
};

export const TaskPrioritySegment = ({ value, onChange, disabled }: { value: Task['priority']; onChange: (next: Task['priority']) => void; disabled: boolean }) => (
  <div role="radiogroup" aria-label="Priority" className="grid w-full grid-cols-3 gap-1 rounded-xl border border-border/60 bg-surface-hover/40 p-1">
    {PRIORITIES.map((p) => {
      const on = p === value;
      return (
        <button
          key={p}
          type="button"
          role="radio"
          aria-checked={on}
          disabled={disabled}
          onClick={() => onChange(p)}
          className={cn(
            'flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 t-meta font-display font-bold outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed sm:min-h-9',
            on ? PRIORITY_SEGMENT[p].on : 'text-text-muted hover:text-text',
          )}
        >
          {on && p === 'high' && <ArrowUp className="size-4" strokeWidth={2.75} aria-hidden="true" />}
          {PRIORITY_SEGMENT[p].label}
        </button>
      );
    })}
  </div>
);
