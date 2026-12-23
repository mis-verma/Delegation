import { useState } from 'react';
import { Link } from 'react-router';
import { Camera, Check, ChevronDown, ChevronRight, Clock3, Minus, UserCheck, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChecklistInstance, ChecklistInstanceItem } from '../../../api/checklistInstances';
import { runCadenceLabel } from '../../checklist/checklistDisplay';
import { RunStatusChips } from '../../checklist/instance/RunStatusChips';
import { answerText } from '../../checklist/instance/answerText';
import { useCanOpen } from '../../owner/useReadOnlyViewer';
import { itemsByNeed, markOf, runFactsOf, type AnswerMark, type RunFacts } from './dayRuns';

const FIRST_ANSWERS = 4;

const MARK: Record<AnswerMark, { icon: typeof Check; disc: string; bar: string; dot: string; word: string }> = {
  ok: { icon: Check, disc: 'bg-vivid-green/15 text-vivid-green-text dark:bg-vivid-green/20', bar: 'bg-vivid-green', dot: 'bg-vivid-green', word: 'OK' },
  bad: { icon: X, disc: 'bg-vivid-red/12 text-vivid-red-text dark:bg-vivid-red/20', bar: 'bg-vivid-red', dot: 'bg-vivid-red', word: 'not OK' },
  blank: { icon: Minus, disc: 'border border-border text-text-light', bar: 'bg-transparent', dot: 'bg-border-hover', word: 'blank' },
};
const MARKS: readonly AnswerMark[] = ['ok', 'bad', 'blank'];

const TIMING_TONE: Record<RunFacts['timingTone'], string> = {
  good: 'text-vivid-green-text', late: 'text-late', missed: 'text-vivid-red-text', plain: 'text-text-secondary',
};

/** How the questions went, as one bar with its key underneath. */
const AnswerBar = ({ counts }: { counts: Record<AnswerMark, number> }) => {
  const total = MARKS.reduce((n, m) => n + counts[m], 0);
  if (total === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-border/60" aria-hidden="true">
        {MARKS.filter((m) => counts[m] > 0).map((m) => (
          <span key={m} className={cn('h-full', MARK[m].bar)} style={{ width: `${(counts[m] / total) * 100}%` }} />
        ))}
      </span>
      <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 t-meta font-medium text-text-secondary" aria-label="Questions">
        {MARKS.filter((m) => counts[m] > 0).map((m) => (
          <li key={m} className="flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', MARK[m].dot)} aria-hidden="true" />
            <span><span className="font-display font-bold tabular-nums text-text">{counts[m]}</span> {MARK[m].word}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

const AnswerRow = ({ item }: { item: ChecklistInstanceItem }) => {
  const mark = markOf(item);
  const { icon: Icon, disc } = MARK[mark];
  const answer = item.isNotApplicable ? 'Not applicable' : answerText(item) ?? (item.isDone ? 'Done' : 'Not answered');
  return (
    <li className="flex items-start gap-2.5 py-2">
      <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full', disc)} aria-hidden="true"><Icon size={12} strokeWidth={3} /></span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-meta font-display font-semibold leading-snug text-text">{item.label}</span>
        <span className={cn('flex flex-wrap items-center gap-x-2 t-meta leading-snug', mark === 'bad' ? 'font-semibold text-vivid-red-text' : mark === 'blank' ? 'text-text-muted' : 'text-text-secondary')}>
          <span className="min-w-0 break-words">{answer}</span>
          {item.images.length > 0 && <span className="inline-flex items-center gap-1 font-medium text-text-muted"><Camera size={12} aria-hidden="true" />{item.images.length} {item.images.length === 1 ? 'photo' : 'photos'}</span>}
        </span>
        {item.remarks && <span className="line-clamp-2 t-meta italic leading-snug text-text-muted">{item.remarks}</span>}
      </span>
    </li>
  );
};

interface DayRunCardProps {
  run: ChecklistInstance;
  title: string;
  now: number;
  /** Shut cards show their result only. A day with one checklist has nothing to choose between, so it is always open. */
  collapsible: boolean;
  defaultOpen: boolean;
  /** Names who filled it when that was somebody else. */
  ownerId?: string;
}

export const DayRunCard = ({ run, title, now, collapsible, defaultOpen, ownerId }: DayRunCardProps) => {
  const [open, setOpen] = useState(defaultOpen);
  const [all, setAll] = useState(false);
  const canOpen = useCanOpen();
  const facts = runFactsOf(run, now);
  const items = itemsByNeed(run.items);
  const shown = all ? items : items.slice(0, FIRST_ANSWERS);
  const filledBy = run.submittedByName && ownerId && run.submittedBy !== ownerId ? run.submittedByName : null;
  const href = `/checklists/${run.id}`;
  const heading = (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="line-clamp-2 t-card font-display font-bold leading-snug text-text">{title}</span>
      <span className="t-meta font-medium text-text-muted">{runCadenceLabel(run)}</span>
    </span>
  );

  return (
    <section className={cn('flex flex-col gap-3', collapsible && 'rounded-xl border border-border/60 p-3')} aria-label={title}>
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:min-h-9"
        >
          {heading}
          <span className={cn('shrink-0 t-meta font-display font-bold tabular-nums', facts.filled ? 'text-vivid-green-text' : facts.timingTone === 'missed' ? 'text-vivid-red-text' : 'text-text-secondary')}>
            {run.items.length - facts.counts.blank} of {run.items.length}
          </span>
          <ChevronDown size={16} className={cn('shrink-0 text-text-muted transition-transform duration-150', open && 'rotate-180')} aria-hidden="true" />
        </button>
      ) : heading}

      {open && (
        <>
          <div className="flex flex-wrap items-center gap-1.5"><RunStatusChips instance={run} now={now} /></div>
          {!facts.untouched && <AnswerBar counts={facts.counts} />}
          <div className="flex flex-col gap-1.5">
            <p className={cn('flex items-start gap-2 t-meta font-semibold', TIMING_TONE[facts.timingTone])}>
              <Clock3 size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              {facts.timing}
            </p>
            {filledBy && (
              <p className="flex items-start gap-2 t-meta font-medium text-text-secondary">
                <UserCheck size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                Filled by {filledBy}
              </p>
            )}
          </div>
          {facts.untouched && <p className="t-meta font-medium text-text-secondary">None of the {run.items.length} questions were answered.</p>}
          {items.length > 0 && (
            <div className="flex flex-col">
              <ul className="flex flex-col divide-y divide-border/50 border-y border-border/50">
                {shown.map((item) => <AnswerRow key={item.id} item={item} />)}
              </ul>
              {items.length > FIRST_ANSWERS && (
                <button
                  type="button"
                  onClick={() => setAll((v) => !v)}
                  className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-1 rounded-lg t-meta font-display font-semibold text-primary-700 outline-none transition-colors duration-150 hover:text-primary-900 focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:min-h-9 dark:text-primary-300 dark:hover:text-primary-200"
                >
                  {all ? 'Show fewer' : `Show all ${items.length} questions`}
                  <ChevronDown size={16} className={cn('transition-transform duration-150', all && 'rotate-180')} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          {canOpen(href) && (
            <Link
              to={href}
              viewTransition
              className="flex h-11 items-center justify-center gap-1 rounded-lg border border-border bg-surface text-sm font-display font-semibold text-text outline-none transition-colors duration-150 hover:border-border-hover hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:h-9"
            >
              Open checklist
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          )}
        </>
      )}
    </section>
  );
};
