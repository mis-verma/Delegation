import { useContext, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronRight, ClipboardCheck, ClipboardList, TicketCheck, Trophy, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CountUp, IconChip, Skeleton } from '../../../components';
import type { ExplorerBlock, ExplorerRow } from '../../../api/scores';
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
  neutral: { dot: 'bg-text-muted', text: undefined },
  primary: { dot: 'bg-primary-600 dark:bg-primary-400', text: undefined },
  coral: { dot: 'bg-coral-500', text: undefined },
  success: { dot: 'bg-success', text: 'text-success' },
  warning: { dot: 'bg-warning', text: 'text-warning' },
  danger: { dot: 'bg-danger', text: 'text-danger' },
} as const;

export const CardChip = ({ icon, label, tone = 'neutral', title }: { icon?: LucideIcon | false; label: string; tone?: keyof typeof CHIP_TONE; title?: string }) => (
  <IconChip icon={icon} label={label} tone={CHIP_TONE[tone].dot} labelClassName={CHIP_TONE[tone].text} title={title ?? label} soft={tone !== 'neutral'} />
);

const BLOCK_TEXT = {
  primary: 'text-text',
  coral: 'text-text',
  success: 'text-success-strong dark:text-success',
  warning: 'text-warning',
  neutral: 'text-text',
} as const;

interface StatBlockProps {
  label: string;
  value: ReactNode;
  caption?: string | null;
  tone?: keyof typeof BLOCK_TEXT;
  loading?: boolean;
}

export const StatBlock = ({ label, value, caption, tone = 'primary', loading = false }: StatBlockProps) => (
  <div className="flex min-w-0 flex-col items-center gap-0.5 px-2">
    {loading ? (
      <Skeleton className="h-5 w-10" />
    ) : (
      <span className={cn('max-w-full truncate t-card font-display font-bold tabular-nums', BLOCK_TEXT[tone])}>{value}</span>
    )}
    <span className="max-w-full truncate t-meta font-display text-text-muted">{caption ? `${label}, ${caption}` : label}</span>
  </div>
);

export const STAT_STRIP = 'grid grid-cols-2 divide-x divide-border/60 rounded-xl bg-surface-hover/50 py-2';

const TONE_TEXT = { success: 'text-success', warning: 'text-warning', danger: 'text-danger', neutral: 'text-text' } as const;
const TONE_BAR = { success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', neutral: 'bg-primary-500' } as const;
const TONE_TRACK = { success: 'bg-success/15', warning: 'bg-warning/15', danger: 'bg-danger/15', neutral: 'bg-primary-500/15' } as const;
type ScoreTone = keyof typeof TONE_TEXT;

const MODULES: { key: 'checklist' | 'ticket' | 'delegation'; label: string; icon: LucideIcon }[] = [
  { key: 'checklist', label: 'Checklists', icon: ClipboardCheck },
  { key: 'ticket', label: 'Tickets', icon: TicketCheck },
  { key: 'delegation', label: 'Delegations', icon: ClipboardList },
];

const ScoreBar = ({ value, tone, delay }: { value: number; tone: ScoreTone; delay: number }) => (
  <span className={cn('relative block h-1.5 w-full overflow-hidden rounded-full', TONE_TRACK[tone])} style={{ '--stat-delay': `${delay}ms` } as CSSProperties} aria-hidden="true">
    <span className={cn('bar-grow absolute inset-y-0 left-0 rounded-full', TONE_BAR[tone])} style={{ width: `${Math.max(3, Math.min(100, value))}%` }} />
  </span>
);

const RING_SIZE = { sm: 'size-11 t-meta', lg: 'size-16 text-lg' } as const;

/** A percent inside its own ring, which fills as the card appears. */
const ScoreRing = ({ value, tone, size }: { value: number | null; tone: ScoreTone; size: keyof typeof RING_SIZE }) => (
  <span className={cn('relative flex shrink-0 items-center justify-center font-display font-bold tabular-nums', RING_SIZE[size], value === null ? 'text-text-light' : TONE_TEXT[tone])}>
    <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90 fill-none stroke-current" strokeWidth="3.25" aria-hidden="true">
      <circle cx="18" cy="18" r="16" className="opacity-15" />
      {value !== null && value > 0 && (
        <circle cx="18" cy="18" r="16" pathLength={100} strokeDasharray={`${Math.min(100, value)} 100`} strokeLinecap="round" className="ring-fill" />
      )}
    </svg>
    {value === null ? '-' : <CountUp value={Math.round(value)} fromZero format={(n) => `${n}%`} />}
  </span>
);

export const ScoreCell = ({ kind, id, name, row, from, to, failed }: ScoreStripProps) => {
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
export const ScoreDial = ({ kind, id, name, row, from, to, failed }: ScoreStripProps) => {
  if (row === undefined && !failed) return <Skeleton className="size-11 rounded-full" />;
  const overall = row?.overall ?? null;
  return (
    <Link
      viewTransition
      to={scoresHref(kind, id, name, from, to)}
      aria-label={overall === null ? `Open ${name}'s scores` : `${name} scores ${Math.round(overall)}% this month. Open scores`}
      title="Score this month"
      className="rounded-full outline-none transition-transform duration-150 ease-out hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-primary-500/40 motion-reduce:transform-none"
    >
      <ScoreRing value={overall} tone={overall === null ? 'neutral' : rateTone(overall, row?.totalDue ?? 0)} size="sm" />
    </Link>
  );
};

/** Checklists, tickets and delegations as three small meters. One with nothing due is left out. */
const ModuleMeters = ({ row }: { row: ExplorerRow }) => (
  <span className="grid grid-cols-3 gap-2">
    {MODULES.map((m, i) => {
      const block: ExplorerBlock = row[m.key];
      if (block.due === 0 || block.score === null) return null;
      const tone = rateTone(block.score, Number.MAX_SAFE_INTEGER);
      const percent = Math.round(block.score);
      return (
        <span key={m.key} className="flex min-w-0 flex-col gap-1" title={`${m.label}: ${percent}%`}>
          <span className="flex min-w-0 items-center gap-1">
            <m.icon className="size-3.5 shrink-0 text-text-muted" aria-label={m.label} />
            <span className={cn('t-meta font-display font-bold tabular-nums', TONE_TEXT[tone])}>{percent}%</span>
          </span>
          <ScoreBar value={block.score} tone={tone} delay={120 + i * 70} />
        </span>
      );
    })}
  </span>
);

interface ScoreStripProps {
  kind: ScoreKind;
  id: string;
  name: string;
  row: ExplorerRow | null | undefined;
  from: string;
  to: string;
  failed?: boolean;
}

export const ScoreStrip = ({ kind, id, name, row, from, to, failed }: ScoreStripProps) => {
  const overall = row?.overall ?? null;
  const due = row?.totalDue ?? 0;
  const tone = overall === null ? 'neutral' : rateTone(overall, due);
  const loading = row === undefined && !failed;

  // No score yet: one quiet line instead of a boxed strip that says nothing.
  if (!loading && overall === null) {
    return (
      <Link
        viewTransition
        to={scoresHref(kind, id, name, from, to)}
        aria-label={`Open ${name}'s scores`}
        className="relative z-10 flex items-center gap-2 self-start rounded-md t-meta font-display font-medium text-text-light outline-none transition-colors duration-150 hover:text-primary-700 dark:hover:text-primary-300 focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11"
      >
        <Trophy className="size-3.5 shrink-0" aria-hidden="true" />
        {failed ? 'Score not loaded' : 'No score yet this month'}
      </Link>
    );
  }

  return (
    <Link
      viewTransition
      to={scoresHref(kind, id, name, from, to)}
      aria-label={overall === null ? `Open ${name}'s scores` : `${name} scores ${Math.round(overall)}% this month. Open scores`}
      className="group/score relative z-10 flex items-center gap-4 rounded-xl border border-border/60 bg-surface-hover/50 p-3 transition-colors duration-150 hover:border-primary-300 hover:bg-primary-500/5 active:scale-[0.985] outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:bg-surface-hover/30"
    >
      {loading ? <Skeleton className="size-16 shrink-0 rounded-full" /> : <ScoreRing value={overall} tone={tone} size="lg" />}
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex items-center gap-1 t-meta font-display font-semibold text-text-secondary">
          <span className="min-w-0 flex-1 truncate">Score this month</span>
          <ChevronRight className="size-4 shrink-0 text-text-light transition-transform duration-150 group-hover/score:translate-x-0.5" aria-hidden="true" />
        </span>
        {row ? <ModuleMeters row={row} /> : <Skeleton className="h-8 w-full" />}
      </span>
    </Link>
  );
};

/** The month's score on one line, without a box of its own: the ring, then the three meters. */
export const ScoreLine = ({ kind, id, name, row, from, to, failed }: ScoreStripProps) => {
  if (row === undefined && !failed) return <Skeleton className="h-11 w-full" />;
  const overall = row?.overall ?? null;
  return (
    <Link
      viewTransition
      to={scoresHref(kind, id, name, from, to)}
      aria-label={overall === null ? `Open ${name}'s scores` : `${name} scores ${Math.round(overall)}% this month. Open scores`}
      title="Score this month"
      className="relative z-10 flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg outline-none transition-[opacity,scale] duration-150 ease-out hover:opacity-80 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/50"
    >
      {row && overall !== null ? (
        <>
          <ScoreRing value={overall} tone={rateTone(overall, row.totalDue)} size="sm" />
          <span className="min-w-0 flex-1"><ModuleMeters row={row} /></span>
        </>
      ) : (
        <span className="flex items-center gap-1.5 t-meta font-display font-medium text-text-light">
          <Trophy className="size-4 shrink-0" aria-hidden="true" />
          {failed ? 'Score not loaded' : 'No score yet this month'}
        </span>
      )}
    </Link>
  );
};
