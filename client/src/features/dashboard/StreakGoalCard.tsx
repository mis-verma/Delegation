import { useMemo, useState, type ReactNode } from 'react';
import { Check, Flame, Minus, Plus, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { InlineError, PeriodStepper, Skeleton, SlidingTabs } from '../../components';
import { PANEL_CLASS } from '../../components/entityCard';
import { useAuth } from '../../context/AuthContext';
import { formatPct } from '../../lib/percent';
import { shiftDay } from '../admin/analytics/analyticsDisplay';
import { useOrgToday } from '../checklist/useOrgToday';
import { windowLabel } from '../scores/useScoreWindow';
import { DashCardHeader } from './DashCardHeader';
import { StreakDaySheet } from './StreakDaySheet';
import { boxScore, dayState, type DayState } from './streakDay';
import {
  GOAL_MAX, GOAL_MIN, GOAL_STEP, STREAK_BLOCK_DAYS, STREAK_KINDS, STREAK_LABEL, STREAK_TITLE,
  daysFor, summariseStreak, useStreakDays, useStreakGoal, useStreakKind, type StreakKind,
} from './useStreak';

// Phones use short tab words so all four tabs fit on a 320px screen.
const STREAK_SHORT: Partial<Record<StreakKind, string>> = { checklist: 'Chk', ticket: 'Tkt', delegation: 'Del' };

/** About a year of four-week steps. */
const MAX_BLOCKS_BACK = 12;

const HISTORY_ROLES = new Set(['ADMIN', 'PC', 'MANAGER', 'SENIOR', 'OWNER']);

const dayIndex = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayNumber = (date: string) => Number(date.slice(8, 10));

// Met and missed days are solid fills with white text and a white tick or cross, not a tinted overlay.
const MET_LOOK = 'bg-success text-white shadow-sm';
const MISSED_LOOK = 'bg-danger text-white shadow-sm';
// Today gets its own solid colour so it never blends in with a met or missed day; its icon still says which.
const TODAY_LOOK = 'bg-primary-600 text-white shadow-sm';

const CELL_LOOK: Record<DayState, string> = {
  met: MET_LOOK,
  missed: MISSED_LOOK,
  open: 'bg-primary-500/10 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300',
  none: 'bg-surface-hover/60 text-text-light',
};

const STATE_WORD: Record<DayState, string> = { met: 'goal met', missed: 'goal missed', open: 'still going', none: 'nothing due' };

const StepButton = ({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled: boolean; children: ReactNode }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    className="flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary outline-none transition-colors duration-150 ease-out cursor-pointer hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/50 disabled:cursor-not-allowed disabled:opacity-40 pointer-fine:size-8"
  >
    {children}
  </button>
);

const LegendSwatch = ({ className, children, label, short }: { className: string; children?: ReactNode; label: string; short: string }) => (
  <span className="inline-flex items-center gap-1" title={label}>
    <span className={cn('flex size-3.5 items-center justify-center rounded-sm', className)} aria-hidden="true">{children}</span>
    <span className="sm:hidden" aria-hidden="true">{short}</span>
    <span className="max-sm:sr-only">{label}</span>
  </span>
);

const DayGridSkeleton = () => (
  <div className="grid grid-cols-7 gap-1 sm:gap-1.5" role="status" aria-label="Loading these weeks">
    {Array.from({ length: STREAK_BLOCK_DAYS }, (_, i) => <Skeleton key={i} className="aspect-square w-full rounded-lg sm:aspect-auto sm:h-12" />)}
  </div>
);

const StreakSkeleton = () => (
  <div className="flex flex-col gap-3 p-3 sm:p-5" role="status" aria-label="Loading your streak">
    <div className="flex items-center gap-3">
      <Skeleton className="size-12 shrink-0 rounded-xl sm:size-14 sm:rounded-2xl" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-4 w-44" />
      </div>
    </div>
    <DayGridSkeleton />
  </div>
);

export const StreakGoalCard = () => {
  const { user } = useAuth();
  const today = useOrgToday();
  const [blocksBack, setBlocksBack] = useState(0);
  const { days: allDays, pending, failed, retry } = useStreakDays();
  const shown = useStreakDays(blocksBack);
  const { goal, setGoal } = useStreakGoal();
  const { kind, setKind } = useStreakKind();
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const available = useMemo(
    () => STREAK_KINDS.filter((k) => allDays.some((d) => d.values[k] !== null)),
    [allDays],
  );
  const activeKind = available.includes(kind) ? kind : (available[0] ?? 'checklist');
  const latestDays = useMemo(() => daysFor(allDays, activeKind), [allDays, activeKind]);
  const current = useMemo(() => summariseStreak(latestDays, goal).current, [latestDays, goal]);
  const days = useMemo(() => daysFor(shown.days, activeKind), [shown.days, activeKind]);
  const best = useMemo(() => summariseStreak(days, goal).best, [days, goal]);
  const hasData = latestDays.some((d) => d.value !== null);

  const blockEnd = shiftDay(today, -blocksBack * STREAK_BLOCK_DAYS);
  const blockLabel = blocksBack === 0 ? 'Last 4 weeks' : windowLabel(shiftDay(blockEnd, 1 - STREAK_BLOCK_DAYS), blockEnd);
  const step = (by: number) => {
    setOpenIndex(null);
    setBlocksBack((n) => Math.min(MAX_BLOCKS_BACK, Math.max(0, n + by)));
  };

  const header = <DashCardHeader id="streak-heading" title={STREAK_TITLE[activeKind]} />;
  const shell = (body: ReactNode) => (
    <section aria-labelledby="streak-heading" className={cn(PANEL_CLASS, 'flex h-full flex-col overflow-hidden')}>
      {header}
      {body}
    </section>
  );

  if (pending && allDays.length === 0) return shell(<StreakSkeleton />);
  if (failed) {
    return shell(
      <div className="p-3 sm:p-5">
        <InlineError message="Couldn't load your streak." onRetry={retry} />
      </div>,
    );
  }
  if (!hasData) {
    return shell(<p className="px-4 py-6 text-center t-card font-medium text-text-muted sm:px-5">Nothing has come due yet. Your streak starts with your first task.</p>);
  }

  const hot = current >= 3;
  const met = days.filter((d) => d.value !== null && d.value >= goal).length;
  const counted = days.filter((d) => d.value !== null).length;
  const weekdays = latestDays.slice(0, 7).map((d) => dayIndex(d.date));

  return shell(
    <div className="flex flex-col gap-3 p-3 pt-1 sm:p-5 sm:pt-2">
      {available.length > 1 && (
        <SlidingTabs
          label="Streak type"
          value={activeKind}
          onChange={setKind}
          options={available.map((k) => ({ value: k, label: STREAK_LABEL[k], shortLabel: STREAK_SHORT[k] }))}
          size="sm"
          fill="phone"
          className="max-sm:w-full sm:self-start"
        />
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-8">
        <div className="flex flex-wrap items-center justify-between gap-3 lg:w-64 lg:shrink-0 lg:flex-col lg:items-stretch lg:gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-xl sm:size-14 sm:rounded-2xl',
                current > 0 ? 'stat-navy text-white [--stat-accent:var(--stat-accent-due)]' : 'bg-surface-hover text-text-light',
              )}
              aria-hidden="true"
            >
              <Flame size={24} strokeWidth={2} className={cn(hot && 'live-dot')} />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              {current > 0 ? (
                <span className="flex items-baseline gap-1.5">
                  <span className="t-figure font-figure font-extrabold leading-none tabular-nums text-text">{current}</span>
                  <span className="t-card font-display font-semibold text-text-secondary">{current === 1 ? 'day' : 'days'} in a row</span>
                </span>
              ) : (
                <span className="t-card font-display font-bold text-text">No streak yet</span>
              )}
              <span className="t-meta font-medium text-text-muted">
                {current > 0
                  ? (hot ? 'Keep it going!' : 'Nice start. Keep going.')
                  : 'Meet your goal on your next working day.'}
              </span>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-2 max-lg:hidden">
            <div className="flex flex-col gap-0.5 rounded-xl bg-surface-hover/60 px-3 py-2">
              <dt className="t-meta font-medium text-text-muted">Best run</dt>
              <dd className="t-card font-display font-bold tabular-nums text-text">{best} {best === 1 ? 'day' : 'days'}</dd>
            </div>
            <div className="flex flex-col gap-0.5 rounded-xl bg-surface-hover/60 px-3 py-2">
              <dt className="t-meta font-medium text-text-muted">Goal met</dt>
              <dd className="t-card font-display font-bold tabular-nums text-text">{met} of {counted} days</dd>
            </div>
          </dl>

          <div className="flex items-center gap-2 lg:justify-between">
            <span className="t-meta font-display font-semibold text-text-secondary max-sm:hidden" aria-hidden="true">Daily goal</span>
            <div className="flex items-center gap-0.5 rounded-full border border-border/60 p-0.5" role="group" aria-label="Daily goal">
              <StepButton label={`Lower the goal to ${goal - GOAL_STEP} percent`} onClick={() => setGoal(goal - GOAL_STEP)} disabled={goal <= GOAL_MIN}>
                <Minus size={14} aria-hidden="true" />
              </StepButton>
              <span className="min-w-12 text-center t-card font-display font-bold tabular-nums text-text" aria-live="polite">{goal}%</span>
              <StepButton label={`Raise the goal to ${goal + GOAL_STEP} percent`} onClick={() => setGoal(goal + GOAL_STEP)} disabled={goal >= GOAL_MAX}>
                <Plus size={14} aria-hidden="true" />
              </StepButton>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5 lg:max-w-2xl lg:flex-1">
          <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <h3 className="sr-only">Day by day</h3>
            <PeriodStepper
              label={blockLabel}
              onPrev={() => step(1)}
              onNext={() => step(-1)}
              prevDisabled={blocksBack >= MAX_BLOCKS_BACK}
              nextDisabled={blocksBack === 0}
              prevLabel="Earlier 4 weeks"
              nextLabel="Later 4 weeks"
              todayLabel={blocksBack > 0 ? 'Latest' : undefined}
              onToday={blocksBack > 0 ? () => step(-blocksBack) : undefined}
            />
            <span className="t-meta text-text-muted lg:hidden">Met {met} of {counted}, best run {best}</span>
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5" aria-hidden="true">
            {weekdays.map((w, i) => (
              <span key={i} className="text-center t-meta font-display font-semibold text-text-light">
                <span className="sm:hidden">{DAY_LETTER[w]}</span>
                <span className="max-sm:hidden">{DAY_ABBR[w]}</span>
              </span>
            ))}
          </div>

          {shown.failed && <InlineError message="Couldn't load these weeks." onRetry={shown.retry} />}
          {shown.pending && !shown.failed && <DayGridSkeleton />}
          {!shown.pending && !shown.failed && (
          <ol className="grid grid-cols-7 gap-1 sm:gap-1.5" aria-label={`${blockLabel}, each day's score against your ${goal} percent goal`}>
            {days.map((d, i) => {
              const isToday = d.date === today;
              const state = dayState(d.value, goal, isToday);
              return (
                <li key={d.date} className="flex">
                  <button
                    type="button"
                    onClick={() => setOpenIndex(i)}
                    aria-haspopup="dialog"
                    aria-label={`${d.label} ${dayNumber(d.date)}${isToday ? ', today' : ''}: ${d.value === null ? 'nothing due' : `${formatPct(d.value)}, ${STATE_WORD[state]}`}. Open details`}
                    title={d.value === null ? 'Nothing due' : formatPct(d.value)}
                    className={cn(
                      'flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg t-meta font-display tabular-nums leading-none sm:aspect-auto sm:h-12',
                      'transition-[transform,box-shadow,filter] duration-150 ease-out hover:brightness-105 hover:ring-2 hover:ring-primary-500/40 active:scale-95',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/60',
                      isToday ? TODAY_LOOK : CELL_LOOK[state],
                      openIndex === i && 'ring-2 ring-primary-500/70',
                    )}
                  >
                    <span className="flex items-center gap-0.5 font-medium opacity-85">
                      {dayNumber(d.date)}
                      {state === 'met' && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                      {state === 'missed' && <X size={12} strokeWidth={3} aria-hidden="true" />}
                    </span>
                    {d.value !== null && <span className="t-card font-extrabold leading-none">{boxScore(d.value, goal)}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 t-meta font-medium text-text-muted">
            <LegendSwatch className={MET_LOOK} label="Goal met" short="Met">
              <Check size={10} strokeWidth={3} />
            </LegendSwatch>
            <LegendSwatch className={MISSED_LOOK} label="Goal missed" short="Missed">
              <X size={10} strokeWidth={3} />
            </LegendSwatch>
            <LegendSwatch className="bg-surface-hover/60" label="Nothing due" short="Free" />
            <LegendSwatch className={TODAY_LOOK} label="Today" short="Today" />
          </div>
          <p className="t-meta text-text-muted max-sm:hidden">The big number is that day&apos;s score out of 100. Tap a day to see what was done. A day with nothing due won&apos;t break your streak.</p>
        </div>
      </div>

      {openIndex !== null && user && (
        <StreakDaySheet
          days={days}
          index={openIndex}
          goal={goal}
          kind={activeKind}
          userId={user.id}
          today={today}
          canSeeHistory={HISTORY_ROLES.has(user.role)}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
        />
      )}
    </div>,
  );
};
