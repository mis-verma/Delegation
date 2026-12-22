import type { ReactNode } from 'react';
import { Building2, CircleAlert, Trophy, type LucideIcon } from 'lucide-react';
import { EmptyState, Skeleton } from '../../../components';
import { cn } from '@/lib/utils';
import { GOOD_FROM } from '../../../lib/scoreBands';
import { BiCard, BiState } from './BiCard';
import { BiPill, ScorePill } from './BiPill';
import { ScoreRing } from './BiRing';
import { scoreColor, splitRank, type RankRow } from './biDashboardData';

const ROW = 'flex min-w-0 items-center gap-3';
const ROW_PICK =
  '-mx-2 w-[calc(100%+1rem)] cursor-pointer rounded-xl px-2 py-1.5 text-left outline-none transition-colors duration-150 ease-out hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500 pointer-coarse:min-h-11 motion-reduce:transition-none';
const ROW_PICKED = 'bg-primary-500/10 hover:bg-primary-500/15 dark:bg-primary-500/15';
const ROW_MINE = '-mx-2 rounded-xl px-2 py-1.5 bg-primary-500/10 dark:bg-primary-500/15';

interface RankItemProps {
  row: RankRow;
  place: number;
  picked: boolean;
  onPick?: (id: string) => void;
}

const RankItem = ({ row, place, picked, onPick }: RankItemProps) => {
  const body = (
    <>
      {/* The ring is the score; the number inside is the place, so rank and score read at one glance. */}
      <ScoreRing score={row.score} color={scoreColor(row.score)} size={40} thickness={4} label={`Place ${place}, ${Math.round(row.score * 10) / 10}%`}>
        <span className="t-meta font-display font-bold tabular-nums text-text-secondary">{place}</span>
      </ScoreRing>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span title={row.name} className="t-card line-clamp-2 font-display font-semibold leading-snug text-text">{row.name}</span>
        {row.meta && (
          <span className="flex min-w-0 items-center gap-1 t-meta text-text-muted">
            <Building2 className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{row.meta}</span>
          </span>
        )}
      </div>
      <ScorePill score={row.score} />
    </>
  );
  if (!onPick) return <li className={cn(ROW, picked && ROW_MINE)} aria-current={picked || undefined}>{body}</li>;
  return (
    <li className="flex min-w-0">
      <button type="button" onClick={() => onPick(row.id)} aria-pressed={picked} className={cn(ROW, ROW_PICK, picked && ROW_PICKED)}>
        {body}
      </button>
    </li>
  );
};

interface RankListProps {
  heading?: ReactNode;
  rows: RankRow[];
  startAt: (i: number) => number;
  pickedId?: string;
  onPick?: (id: string) => void;
}

const RankList = ({ heading, rows, startAt, pickedId, onPick }: RankListProps) => (
  <div className="flex min-w-0 flex-col gap-3">
    {heading && <div>{heading}</div>}
    <ol className={cn('flex flex-col', onPick ? 'gap-0.5' : 'gap-2.5')}>
      {rows.map((row, i) => <RankItem key={row.id} row={row} place={startAt(i)} picked={row.id === pickedId} onPick={onPick} />)}
    </ol>
  </div>
);

interface BiRankCardProps {
  icon: LucideIcon;
  title: string;
  hint: string;
  noun: string;
  rows: RankRow[];
  size?: number;
  /** The row the page is filtered to, shown as picked. */
  pickedId?: string;
  /** Rows become buttons that filter the whole page to that row. */
  onPick?: (id: string) => void;
  loading: boolean;
  updating?: boolean;
  error: boolean;
  onRetry: () => void;
}

export const BiRankCard = ({ icon, title, hint, noun, rows, size = 5, pickedId, onPick, loading, updating, error, onRetry }: BiRankCardProps) => {
  const { top, bottom } = splitRank(rows, size);
  // Rows come weakest first, so the first one says whether any of them is really behind.
  const bottomHeading = bottom.length > 0 && bottom[0].score < GOOD_FROM
    ? <BiPill tone="bad" icon={CircleAlert}>Needs attention</BiPill>
    : <BiPill tone="neutral">Lowest scores</BiPill>;
  const skeleton = (
    <div className="flex flex-col gap-3" role="status" aria-label={`Loading ${noun}`}>
      {Array.from({ length: size }).map((_, i) => <Skeleton key={i} className="h-10 rounded-xl" />)}
    </div>
  );
  return (
    <BiCard icon={icon} title={title} hint={hint} updating={updating} action={rows.length > 0 ? <BiPill tone="neutral">{rows.length} ranked</BiPill> : undefined}>
      <BiState loading={loading} error={error} onRetry={onRetry} skeleton={skeleton}>
        {rows.length === 0 ? (
          <EmptyState icon={icon} title={`No ${noun} to rank`} description="Rankings show once work falls due in this period." size="compact" />
        ) : (
          <div className={cn('grid gap-6', bottom.length > 0 && 'sm:grid-cols-2')}>
            {/* A short list shows every row once, best first, so it needs no "Leading" heading over its weakest rows. */}
            <RankList heading={bottom.length > 0 && <BiPill tone="good" icon={Trophy}>Leading</BiPill>} rows={top} startAt={(i) => i + 1} pickedId={pickedId} onPick={onPick} />
            {bottom.length > 0 && <RankList heading={bottomHeading} rows={bottom} startAt={(i) => rows.length - i} pickedId={pickedId} onPick={onPick} />}
          </div>
        )}
      </BiState>
    </BiCard>
  );
};
