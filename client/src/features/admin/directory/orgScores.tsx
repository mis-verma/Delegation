import { useContext } from 'react';
import { Link } from 'react-router';
import { Trophy, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { COMPACT_CARD_ACTION, CountUp, IconChip, Skeleton } from '../../../components';
import type { ExplorerRow } from '../../../api/scores';
import { OrgScoresContext, scoresHref, type ScoreKind } from './orgScoreData';
import { rateTone } from '../../dashboard/dashboardDisplay';

export const ScorePill = ({ kind, id, name }: { kind: ScoreKind; id: string; name: string }) => {
  const ctx = useContext(OrgScoresContext);
  if (!ctx) return null;
  const map = ctx[kind];
  const row = map?.get(id);
  const overall = row?.overall ?? null;
  const tone = overall === null ? 'neutral' : rateTone(overall, row?.totalDue ?? 0);
  return (
    <Link
      viewTransition
      to={scoresHref(kind, id, name, ctx.from, ctx.to)}
      onClick={(e) => e.stopPropagation()}
      draggable={false}
      aria-label={overall === null ? `Open ${name}'s scores` : `${name} scores ${Math.round(overall)}% this month. Open scores`}
      title="Score this month"
      className="relative z-10 inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-border bg-surface px-1.5 t-meta font-display font-bold tabular-nums transition-colors duration-150 hover:border-primary-300 hover:bg-primary-500/5 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:h-9"
    >
      <Trophy className="size-3 shrink-0 text-text-light" strokeWidth={2.5} aria-hidden="true" />
      {map === undefined ? (
        <span className="text-text-light">...</span>
      ) : (
        <span className={overall === null ? 'text-text-light' : TONE_TEXT[tone]}>{overall === null ? '-' : `${Math.round(overall)}%`}</span>
      )}
    </Link>
  );
};

const CHIP_TONE = {
  neutral: 'bg-solid-muted',
  primary: 'bg-primary-600',
  coral: 'bg-coral-500',
  success: 'bg-success-strong',
  warning: 'bg-gold-deep',
  danger: 'bg-alert',
} as const;

export const CardChip = ({ icon, label, tone = 'neutral', title }: { icon?: LucideIcon | false; label: string; tone?: keyof typeof CHIP_TONE; title?: string }) => (
  <IconChip icon={icon} label={label} tone={CHIP_TONE[tone]} title={title ?? label} />
);

const TONE_TEXT = { success: 'text-success', warning: 'text-warning', danger: 'text-danger', neutral: 'text-text' } as const;
type ScoreTone = keyof typeof TONE_TEXT;

/** A percent inside its own ring, which fills as the card appears. */
const ScoreRing = ({ value, tone }: { value: number | null; tone: ScoreTone }) => (
  <span className={cn('relative flex shrink-0 items-center size-11 justify-center t-meta font-display font-bold tabular-nums', value === null ? 'text-text-light' : TONE_TEXT[tone])}>
    <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90 fill-none stroke-current" strokeWidth="3.25" aria-hidden="true">
      <circle cx="18" cy="18" r="16" className="opacity-15" />
      {value !== null && value > 0 && (
        <circle cx="18" cy="18" r="16" pathLength={100} strokeDasharray={`${Math.min(100, value)} 100`} strokeLinecap="round" className="ring-fill" />
      )}
    </svg>
    {value === null ? '-' : <CountUp value={Math.round(value)} fromZero format={(n) => `${n}%`} />}
  </span>
);

export const ScoreCell = ({ kind, id, name, row, from, to, failed }: ScoreProps) => {
  if (row === undefined && !failed) return <Skeleton className="h-4 w-10 ml-auto" />;
  const overall = row?.overall ?? null;
  const tone = overall === null ? 'neutral' : rateTone(overall, row?.totalDue ?? 0);
  return (
    <Link
      viewTransition
      to={scoresHref(kind, id, name, from, to)}
      onClick={(e) => e.stopPropagation()}
      aria-label={overall === null ? `Open ${name}'s scores` : `${name} scores ${Math.round(overall)}% this month. Open scores`}
      className="inline-flex min-h-8 pointer-coarse:min-h-11 items-center justify-end rounded-md px-1.5 t-card font-display font-bold tabular-nums transition-colors duration-150 ease-out hover:bg-primary-500/10 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
    >
      <span className={overall === null ? 'text-text-light' : TONE_TEXT[tone]}>{overall === null ? '-' : `${Math.round(overall)}%`}</span>
    </Link>
  );
};

/** The score as a small ring, for cards that lead with it. */
export const ScoreDial = ({ kind, id, name, row, from, to, failed }: ScoreProps) => {
  if (row === undefined && !failed) return <Skeleton className="size-11 rounded-full" />;
  const overall = row?.overall ?? null;
  return (
    <Link
      viewTransition
      to={scoresHref(kind, id, name, from, to)}
      aria-label={overall === null ? `Open ${name}'s scores` : `${name} scores ${Math.round(overall)}% this month. Open scores`}
      title="Score this month"
      className="rounded-full outline-none transition-transform duration-150 ease-out hover:scale-105 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/40 motion-reduce:transform-none"
    >
      <ScoreRing value={overall} tone={overall === null ? 'neutral' : rateTone(overall, row?.totalDue ?? 0)} />
    </Link>
  );
};

interface ScoreProps {
  kind: ScoreKind;
  id: string;
  name: string;
  row: ExplorerRow | null | undefined;
  from: string;
  to: string;
  failed?: boolean;
}

/** The score as the first item of a small card's bottom row. */
export const ScoreAction = ({ kind, id, name, row, from, to, failed, className }: ScoreProps & { className?: string }) => {
  const overall = row?.overall ?? null;
  return (
    <Link
      viewTransition
      to={scoresHref(kind, id, name, from, to)}
      aria-label={overall === null ? `Open ${name}'s scores` : `${name} scores ${Math.round(overall)}% this month. Open scores`}
      title={failed ? 'Score not loaded' : overall === null ? 'No score yet this month' : 'Score this month'}
      className={cn(COMPACT_CARD_ACTION, 'px-3 tabular-nums', className)}
    >
      <Trophy aria-hidden />
      {row === undefined && !failed ? <Skeleton className="h-4 w-8" /> : (
        <span className={overall === null ? 'text-text-light' : TONE_TEXT[rateTone(overall, row?.totalDue ?? 0)]}>{overall === null ? '-' : `${Math.round(overall)}%`}</span>
      )}
    </Link>
  );
};
