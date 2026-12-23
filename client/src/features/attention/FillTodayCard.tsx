import { BellRing, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, useConfirm } from '../../components';
import { useIsReadOnlyViewer } from '../owner/useReadOnlyViewer';
import type { TodayGroup, TodaySummary } from './fillToday';
import { useRemindMutation } from './useAttention';

// The server takes this many people in one reminder.
const MAX_REMIND = 300;

const PARTS: readonly { key: TodayGroup; word: string; bar: string }[] = [
  { key: 'filled', word: 'filled', bar: 'bg-vivid-green' },
  { key: 'started', word: 'started', bar: 'bg-primary-500' },
  { key: 'missed', word: 'past the deadline', bar: 'bg-vivid-red' },
  { key: 'notStarted', word: 'not started', bar: 'bg-border-hover' },
  { key: 'opensLater', word: 'open later', bar: 'bg-border' },
];

interface FillTodayCardProps {
  summary: TodaySummary;
  /** The list below shows only the people who still have something to fill. */
  showingWaiting: boolean;
  onToggleWaiting: () => void;
}

/** Where today stands, who is left, and one press to remind them. */
export const FillTodayCard = ({ summary, showingWaiting, onToggleWaiting }: FillTodayCardProps) => {
  const readOnly = useIsReadOnlyViewer();
  const confirm = useConfirm();
  const remind = useRemindMutation();
  const waiting = summary.waitingIds.length;
  const rest = PARTS.filter((p) => p.key !== 'filled' && summary[p.key] > 0).map((p) => `${summary[p.key]} ${p.word}`).join(', ');

  const remindAll = async () => {
    const ids = summary.waitingIds.slice(0, MAX_REMIND);
    const ok = await confirm({
      title: ids.length === 1 ? 'Remind 1 person?' : `Remind ${ids.length} people?`,
      description: 'Everyone who still has a checklist to fill today gets one notification. Anyone reminded in the last 30 minutes is left out.',
      confirmLabel: 'Send reminder',
    });
    if (ok) remind.mutate(ids);
  };

  return (
    <section aria-label="Today" className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-36 flex-1 flex-col">
          <p className="t-card font-display font-bold leading-snug text-text">
            <span className="tabular-nums">{summary.filled} of {summary.people}</span> filled today
          </p>
          <p className="t-meta font-medium leading-snug text-text-muted">{rest || 'Everyone is done'}</p>
        </div>
        {waiting > 0 && (
          <div className="flex shrink-0 items-center gap-2 max-[360px]:w-full max-[360px]:[&>button]:flex-1">
            <Button type="button" variant="outline" size="sm" className="h-11 sm:h-9" aria-pressed={showingWaiting} onClick={onToggleWaiting}>
              {showingWaiting ? 'Show all' : <><span className="max-sm:hidden">See who is left</span><span className="sm:hidden">See {waiting}</span></>}
              {!showingWaiting && <ChevronRight className="max-sm:hidden" aria-hidden="true" />}
            </Button>
            {!readOnly && (
              <Button type="button" size="sm" className="h-11 sm:h-9" isLoading={remind.isPending} onClick={() => void remindAll()} aria-label={`Remind ${waiting} ${waiting === 1 ? 'person' : 'people'}`}>
                <BellRing aria-hidden="true" />
                Remind<span className="max-sm:hidden"> {waiting}</span>
              </Button>
            )}
          </div>
        )}
      </div>
      <span className="flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {PARTS.filter((p) => summary[p.key] > 0).map((p) => (
          <span key={p.key} className={cn('h-full rounded-full transition-[width] duration-200 ease-out motion-reduce:transition-none', p.bar)} style={{ width: `${(summary[p.key] / summary.people) * 100}%` }} />
        ))}
      </span>
    </section>
  );
};
