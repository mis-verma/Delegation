import { CheckCheck, CircleDashed, Clock3, TimerOff, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatPct } from '../../lib/percent';
import { FAIR_FROM } from '../../lib/scoreBands';
import { TONE_TEXT, toneOf } from '../dashboard/scoreTone';

interface ScorePctProps {
  value: number | null;
  strong?: boolean;
  /** For a supporting figure beside a main score: only a low one takes a colour. */
  quiet?: boolean;
  className?: string;
}

const pctColor = (value: number | null, quiet: boolean) => {
  if (value === null) return 'text-text-light';
  return quiet && value >= FAIR_FROM ? 'text-text-secondary' : TONE_TEXT[toneOf(value)];
};

export const ScorePct = ({ value, strong, quiet = false, className }: ScorePctProps) => (
  <span className={cn('tabular-nums', strong ? 'font-bold' : 'font-semibold', pctColor(value, quiet), className)}>
    {formatPct(value)}
  </span>
);

const COUNT = 'inline-flex items-center gap-1';

/** Counts as a plain line of words with small icons: only not done is red and late is amber, so they read as the problem. */
export const CountsLine = ({ due, done, late, notDone, open }: { due?: number; done: number; late: number; notDone: number; open?: number }) => (
  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 t-meta font-medium text-text-secondary tabular-nums">
    {due !== undefined && <span className={COUNT}><Clock3 size={14} aria-hidden="true" />{due.toLocaleString()} due</span>}
    <span className={COUNT}><CheckCheck size={14} className="text-success" aria-hidden="true" />{done.toLocaleString()} done</span>
    {late > 0 && <span className={cn(COUNT, 'text-late')}><TimerOff size={14} aria-hidden="true" />{late.toLocaleString()} late</span>}
    {notDone > 0 && <span className={cn(COUNT, 'text-danger')}><XCircle size={14} aria-hidden="true" />{notDone.toLocaleString()} not done</span>}
    {open ? <span className={cn(COUNT, 'text-text-muted')} title="Not counted yet: these count once their deadline passes"><CircleDashed size={14} aria-hidden="true" />{open.toLocaleString()} open</span> : null}
  </p>
);
