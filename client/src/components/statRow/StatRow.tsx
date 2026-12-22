import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type StatTone = 'plain' | 'good' | 'bad' | 'quiet';

/** The boxes stay plain; only the figure takes the tone. */
const VALUE: Record<StatTone, string> = {
  plain: 'text-text',
  good: 'text-success-strong dark:text-success',
  bad: 'text-alert dark:text-danger',
  quiet: 'text-text-muted',
};

/** Figures side by side in one row, phones included. */
export const StatRow = ({ count, children }: { count: number; children: ReactNode }) => (
  <dl className={cn('grid gap-2', count >= 3 ? 'grid-cols-3' : 'grid-cols-2')}>{children}</dl>
);

interface StatBoxProps {
  label: string;
  icon: LucideIcon;
  /** Fill of the icon tile, one colour per label. */
  iconTone: string;
  value: string;
  note?: string;
  hint?: string;
  tone?: StatTone;
  live?: boolean;
}

export const StatBox = ({ label, icon: Icon, iconTone, value, note, hint, tone = 'plain', live = false }: StatBoxProps) => (
  <div title={hint} className="@container min-w-0 rounded-xl border border-border/60 bg-surface p-2.5">
    <div className="flex flex-col gap-1.5 @min-[9rem]:flex-row @min-[9rem]:gap-2.5">
      <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg text-white', iconTone)} aria-hidden="true">
        <Icon className="size-4" />
      </span>
      <div className="flex min-w-0 flex-col">
        <dt className="flex items-center gap-1.5 t-meta text-text-muted">
          <span className="truncate">{label}</span>
          {live && <span className="live-dot size-1.5 shrink-0 rounded-full bg-info" title="Still counting" aria-hidden="true" />}
        </dt>
        <dd className={cn('truncate text-base max-sm:text-lg leading-snug font-figure font-bold tabular-nums', VALUE[tone])}>{value}</dd>
        {note && <dd className={cn('truncate t-meta', tone === 'bad' ? 'font-semibold text-alert dark:text-danger' : 'text-text-muted')} title={note}>{note}</dd>}
      </div>
    </div>
  </div>
);
