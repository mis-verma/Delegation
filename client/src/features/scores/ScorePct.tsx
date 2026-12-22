import { CheckCheck, CircleDashed, Clock3, TimerOff, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatPct } from '../../lib/percent';
import { TONE_TEXT, toneOf } from '../dashboard/scoreTone';

export const ScorePct = ({ value, strong, className }: { value: number | null; strong?: boolean; className?: string }) => (
  <span className={cn('tabular-nums', strong ? 'font-bold' : 'font-semibold', value === null ? 'text-text-light' : TONE_TEXT[toneOf(value)], className)}>
    {formatPct(value)}
  </span>
);

const COUNT = 'inline-flex items-center gap-1';

/** Counts as a plain line of words with small icons: only late and not done take a colour, so they read as the problem. */
export const CountsLine = ({ due, done, late, notDone, open }: { due?: number; done: number; late: number; notDone: number; open?: number }) => (
  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 t-meta font-medium text-text-secondary tabular-nums">
    {due !== undefined && <span className={COUNT}><Clock3 size={14} aria-hidden="true" />{due} due</span>}
    <span className={COUNT}><CheckCheck size={14} className="text-success" aria-hidden="true" />{done} done</span>
    {late > 0 && <span className={cn(COUNT, 'text-danger')}><TimerOff size={14} aria-hidden="true" />{late} late</span>}
    {notDone > 0 && <span className={cn(COUNT, 'text-danger')}><XCircle size={14} aria-hidden="true" />{notDone} not done</span>}
    {open ? <span className={cn(COUNT, 'text-text-muted')} title="Still open: these count once their deadline passes"><CircleDashed size={14} aria-hidden="true" />{open} open, not counted yet</span> : null}
  </p>
);
