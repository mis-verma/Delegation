import { useState } from 'react';
import { Link } from 'react-router';
import { ChevronDown, CircleHelp, Target } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Collapse, IconChip, PANEL_CLASS } from '../../../components';
import { useChecklistScoringGapsQuery } from '../hook';
import { RECURRENCE_LABEL } from '../checklistDisplay';

export const ChecklistScoringGaps = () => {
  const { data: gaps } = useChecklistScoringGapsQuery();
  const [open, setOpen] = useState(false);
  if (!gaps?.length) return null;

  const questionCount = gaps.reduce((sum, g) => sum + g.unscored, 0);

  return (
    <section aria-label="Questions without a good answer" className={cn(PANEL_CLASS, 'flex flex-col')}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="scoring-gaps-list"
        className="flex items-center gap-3 p-4 sm:p-5 text-left rounded-xl cursor-pointer outline-none transition-colors duration-150 hover:bg-surface-hover/60 focus-visible:ring-2 focus-visible:ring-primary-500/40"
      >
        <span className="flex items-center justify-center size-9 rounded-xl bg-alert text-white shrink-0">
          <Target size={18} aria-hidden />
        </span>
        <span className="flex flex-col gap-0.5 min-w-0 flex-1">
          <span className="text-sm font-display font-bold leading-snug text-text">
            {questionCount} {questionCount === 1 ? 'question has' : 'questions have'} no good answer set
          </span>
          <span className="t-meta font-display text-text-muted leading-relaxed">
            In {gaps.length} {gaps.length === 1 ? 'checklist' : 'checklists'}. Tap to set them.
            <span className="max-sm:hidden"> Answer compliance cannot count them until you do.</span>
          </span>
        </span>
        <ChevronDown size={16} aria-hidden className={cn('shrink-0 text-text-muted transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]', open && 'rotate-180')} />
      </button>

      <Collapse id="scoring-gaps-list" open={open}>
        <ul className="flex flex-col divide-y divide-border/50 border-t border-border/60">
          {gaps.map((g) => (
            <li key={g.id}>
              <Link
                to={`/admin/scheduled-checklists/builder/${g.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-5 py-3 min-h-14 outline-none transition-colors duration-150 hover:bg-surface-hover/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40"
              >
                <span className="flex flex-col gap-1 min-w-0 flex-1">
                  <span className="text-sm font-display font-semibold text-text line-clamp-2 leading-snug">{g.name}</span>
                  <span className="t-meta font-display text-text-muted line-clamp-2 leading-relaxed">
                    {g.labels.join(', ')}{g.unscored > g.labels.length ? ` and ${g.unscored - g.labels.length} more` : ''}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className="t-meta font-display text-text-muted">{RECURRENCE_LABEL[g.recurrence]}</span>
                  <IconChip icon={CircleHelp} tone="bg-gold-deep" label={`${g.unscored} of ${g.scorable} unset`} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Collapse>
    </section>
  );
};
