import { useMemo, useState, type ReactNode } from 'react';
import { Check, Flame, Minus, Plus, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { InlineError, Skeleton, SlidingTabs } from '../../components';
import { PANEL_CLASS } from '../../components/entityCard';
import { useAuth } from '../../context/AuthContext';
import { formatPct } from '../../lib/percent';
import { useOrgToday } from '../checklist/useOrgToday';
import { DashCardHeader } from './DashCardHeader';
import { StreakDaySheet } from './StreakDaySheet';
import { dayState, type DayState } from './streakDay';
import {
  GOAL_MAX, GOAL_MIN, GOAL_STEP, STREAK_KINDS, STREAK_LABEL, STREAK_TITLE,
  daysFor, summariseStreak, useStreakDays, useStreakGoal, useStreakKind,
} from './useStreak';

const HISTORY_ROLES = new Set(['ADMIN', 'PC', 'MANAGER', 'SENIOR', 'OWNER']);

const dayIndex = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayNumber = (date: string) => Number(date.slice(8, 10));

const CELL_LOOK: Record<DayState, string> = {
  met: 'stat-navy text-white [--stat-accent:var(--stat-accent-completed)]',
  missed: 'bg-danger/10 text-danger ring-1 ring-inset ring-danger/25',
  open: 'bg-primary-500/10 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300',
  none: 'bg-surface-hover/60 text-text-light',
};

const STATE_WORD: Record<DayState, string> = { met: 'goal hit', missed: 'below goal', open: 'in progress', none: 'nothing due' };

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

const StreakSkeleton = () => (
  <div className="flex flex-col gap-3 p-3 sm:p-5" role="status" aria-label="Loading your streak">
    <div className="flex items-center gap-3">
      <Skeleton className="size-12 shrink-0 rounded-xl sm:size-14 sm:rounded-2xl" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-4 w-44" />
      </div>
    </div>
    <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
      {Array.from({ length: 28 }, (_, i) => <Skeleton key={i} className="aspect-square w-full rounded-lg sm:aspect-auto sm:h-10" />)}
    </div>
  </div>
);

export const StreakGoalCard = () => {
  const { user } = useAuth();
  const today = useOrgToday();
  const { days: allDays, pending, failed, retry } = useStreakDays();
  const { goal, setGoal } = useStreakGoal();
  const { kind, setKind } = useStreakKind();
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const available = useMemo(
    () => STREAK_KINDS.filter((k) => allDays.some((d) => d.values[k] !== null)),
    [allDays],
  );
  const activeKind = available.includes(kind) ? kind : (available[0] ?? 'checklist');
  const days = useMemo(() => daysFor(allDays, activeKind), [allDays, activeKind]);
  const summary = useMemo(() => summariseStreak(days, goal), [days, goal]);
  const hasData = days.some((d) => d.value !== null);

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
    return shell(<p className="px-4 py-6 text-center t-card font-medium text-text-muted sm:px-5">Your streak starts once work comes due.</p>);
  }

  const current = summary.current;
  const hot = current >= 3;
  const met = days.filter((d) => d.value !== null && d.value >= goal).length;
  const counted = days.filter((d) => d.value !== null).length;
  const weekdays = days.slice(0, 7).map((d) => dayIndex(d.date));

  return shell(
    <div className="flex flex-col gap-3 p-3 pt-1 sm:p-5 sm:pt-2">
      {available.length > 1 && (
        <SlidingTabs
          label="Streak type"
          value={activeKind}
          onChange={setKind}
          options={available.map((k) => ({ value: k, label: STREAK_LABEL[k] }))}
          size="sm"
          fill="phone"
          className="max-sm:w-full sm:self-start"
        />
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-8">
        <div className="flex flex-wrap items-center justify-between gap-3 lg:w-72 lg:shrink-0 lg:flex-col lg:items-stretch lg:gap-4">
          <div className="flex min-w-0 items-center gap-2.5">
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
              <span className="flex items-baseline gap-1.5">
                <span className="t-figure font-figure font-extrabold leading-none tabular-nums text-text">{current}</span>
                <span className="t-card font-display font-semibold text-text-secondary">
                  <span className="sm:hidden">{current === 1 ? 'day' : 'days'} streak</span>
                  <span className="max-sm:hidden">{current === 1 ? 'day' : 'days'} in a row</span>
                </span>
              </span>
              <span className="t-meta font-medium text-text-muted">
                {current > 0 ? (
                  <>
                    <span title={`Best streak ${summary.best} days. Goal hit on ${met} of ${counted} days.`}>Best {summary.best} · Hit {met}/{counted}</span>
                  </>
                ) : (
                  <>
                    <span className="sm:hidden">Hit your goal to start one.</span>
                    <span className="max-sm:hidden">Hit your goal on your next working day to start one.</span>
                  </>
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-0.5 rounded-full border border-border/60 p-0.5 lg:self-start" role="group" aria-label="Daily goal">
            <StepButton label={`Lower the goal to ${goal - GOAL_STEP} percent`} onClick={() => setGoal(goal - GOAL_STEP)} disabled={goal <= GOAL_MIN}>
              <Minus size={14} aria-hidden="true" />
            </StepButton>
            <span className="flex min-w-12 flex-col items-center leading-none" aria-live="polite">
              <span className="t-card font-display font-bold tabular-nums text-text">{goal}%</span>
              <span className="t-meta text-text-muted">goal</span>
            </span>
            <StepButton label={`Raise the goal to ${goal + GOAL_STEP} percent`} onClick={() => setGoal(goal + GOAL_STEP)} disabled={goal >= GOAL_MAX}>
              <Plus size={14} aria-hidden="true" />
            </StepButton>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5 lg:max-w-2xl lg:flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="t-meta font-display font-semibold text-text-secondary">
              <span className="sm:hidden">{days.length} days</span>
              <span className="max-sm:hidden">Last {days.length} days</span>
            </h3>
            <span className="t-meta text-text-muted">
              <span className="sm:hidden">Tap a day</span>
              <span className="max-sm:hidden">Tap a day for details</span>
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5" aria-hidden="true">
            {weekdays.map((w, i) => (
              <span key={i} className="text-center t-meta font-display font-semibold text-text-light">
                <span className="sm:hidden">{DAY_LETTER[w]}</span>
                <span className="max-sm:hidden">{DAY_ABBR[w]}</span>
              </span>
            ))}
          </div>

          <ol className="grid grid-cols-7 gap-1 sm:gap-1.5" aria-label={`Last ${days.length} days against your ${goal} percent goal`}>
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
                      'flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg t-meta font-display font-bold tabular-nums leading-none sm:aspect-auto sm:h-10 sm:flex-row sm:gap-1',
                      'transition-[transform,box-shadow,filter] duration-150 ease-out hover:brightness-105 hover:ring-2 hover:ring-primary-500/40 active:scale-95',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/60',
                      CELL_LOOK[state],
                      isToday && 'outline-2 outline-offset-1 outline-primary-500',
                      openIndex === i && 'ring-2 ring-primary-500/70',
                    )}
                  >
                    <span>{dayNumber(d.date)}</span>
                    {state === 'met' && <Check size={11} strokeWidth={3} aria-hidden="true" />}
                    {state === 'missed' && <X size={11} strokeWidth={3} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 t-meta font-medium text-text-muted">
            <LegendSwatch className="stat-navy text-white [--stat-accent:var(--stat-accent-completed)]" label="Goal hit" short="Hit">
              <Check size={9} strokeWidth={3} />
            </LegendSwatch>
            <LegendSwatch className="bg-danger/10 text-danger ring-1 ring-inset ring-danger/25" label="Below goal" short="Below">
              <X size={9} strokeWidth={3} />
            </LegendSwatch>
            <LegendSwatch className="bg-surface-hover/60" label="Nothing due" short="None" />
            <LegendSwatch className="outline-2 outline-offset-1 outline-primary-500" label="Today" short="Today" />
          </div>
          <p className="t-meta text-text-muted max-sm:hidden">Days with nothing due don&apos;t break the streak.</p>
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
