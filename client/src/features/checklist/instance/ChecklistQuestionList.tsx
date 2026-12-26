import { useMemo } from 'react';
import { Link } from 'react-router';
import { Ban, CheckCircle2, ChevronRight, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconChip, PANEL_CLASS } from '../../../components';
import type { ChecklistInstance } from '../../../api/checklistInstances';
import { formatDateTime, instanceDeadline } from '../checklistDisplay';
import { groupQuestions, questionHref, type QuestionRow } from './questionView';

// The questions-only view of My Checklists: questions grouped Daily / Weekly / Monthly / Quarterly / Yearly, with no checklist
// names. Tapping one opens its run at that question.

const QuestionLine = ({ row }: { row: QuestionRow }) => {
  const Icon = row.notApplicable ? Ban : row.answered ? CheckCircle2 : Circle;
  const state = row.notApplicable ? 'Not applicable' : row.answered ? 'Answered' : 'To answer';
  return (
    <li>
      <Link
        to={questionHref(row)}
        viewTransition
        aria-label={`${row.label}. ${state}.`}
        className="flex min-h-11 items-center gap-3 px-3.5 py-2.5 outline-none transition-colors duration-150 ease-out hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40 active:bg-surface-hover"
      >
        <Icon
          size={18}
          aria-hidden
          className={cn('shrink-0', row.answered ? (row.notApplicable ? 'text-text-muted' : 'text-success') : 'text-text-light')}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cn('t-card font-display font-medium leading-snug line-clamp-2', row.answered ? 'text-text-muted' : 'text-text')}>{row.label}</span>
          {!row.answered && <span className="t-meta tabular-nums text-text-muted">Due {formatDateTime(new Date(row.deadline).toISOString())}</span>}
        </span>
        <ChevronRight size={16} aria-hidden className="shrink-0 text-text-light" />
      </Link>
    </li>
  );
};

export const ChecklistQuestionList = ({ instances }: { instances: readonly ChecklistInstance[] }) => {
  const groups = useMemo(() => groupQuestions(instances, instanceDeadline), [instances]);

  return (
    <div className="flex flex-col gap-6">
      {groups.map((group) => (
        <section key={group.key} aria-label={`${group.label} questions`} className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <h2 className="t-card font-display font-bold text-text">{group.label} questions</h2>
            <IconChip label={group.open > 0 ? `${group.open} to answer` : 'All answered'} />
            <span className="h-px flex-1 bg-border/60" aria-hidden="true" />
          </div>
          <ul className={cn(PANEL_CLASS, 'flex flex-col divide-y divide-border/60 overflow-hidden')}>
            {group.rows.map((row) => <QuestionLine key={row.key} row={row} />)}
          </ul>
        </section>
      ))}
    </div>
  );
};
