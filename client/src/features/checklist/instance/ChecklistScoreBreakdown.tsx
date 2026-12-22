import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../../components/ui/dialog';
import { useAuth } from '../../../context/AuthContext';
import { SCORE_LABEL } from '../../../lib/scoreLabels';
import { windowFor, type ScorePeriod } from '../../dashboard/scorePeriods';
import { HowCalculated } from '../../scores/HowCalculated';
import { ModuleFigures } from '../../scores/ModuleFigures';
import { CountsLine, ScorePct } from '../../scores/ScorePct';
import { explorerParamsFor } from '../../scores/useExplorerScores';
import { useScoreExplorer } from '../../scores/useScoreExplorer';
import { useOrgToday } from '../useOrgToday';

type PeriodKey = 'day' | 'week' | 'month' | 'prev';

const PERIOD_TABS: { key: PeriodKey; label: string; period: ScorePeriod; offset: number }[] = [
  { key: 'day', label: 'Daily', period: 'day', offset: 0 },
  { key: 'week', label: 'Weekly', period: 'week', offset: 0 },
  { key: 'month', label: 'Monthly', period: 'month', offset: 0 },
  { key: 'prev', label: 'Previous month', period: 'month', offset: -1 },
];

const useChecklistRow = (definitionId: string, from: string, to: string, enabled: boolean) => {
  const explorer = useScoreExplorer({ from, to, view: 'checklist' }, enabled);
  const row = explorer.updating ? undefined : explorer.data?.rows.find((r) => r.id === definitionId);
  return { row, loading: explorer.isPending || explorer.updating, error: explorer.isError };
};

interface ChecklistScoreBreakdownProps {
  definitionId: string;
  title: string;
}

export const ChecklistScoreBreakdown = ({ definitionId, title }: ChecklistScoreBreakdownProps) => {
  const { user } = useAuth();
  const today = useOrgToday();
  const canSee = explorerParamsFor(user?.role, 'person', '', '') !== null;
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState<PeriodKey>('month');

  const tab = PERIOD_TABS.find((t) => t.key === key) ?? PERIOD_TABS[2];
  const monthWin = windowFor('month', 0, today);
  const selected = windowFor(tab.period, tab.offset, today);
  const headline = useChecklistRow(definitionId, monthWin.from, monthWin.to, canSee);
  const detail = useChecklistRow(definitionId, selected.from, selected.to, canSee && open);

  if (!canSee) return null;
  const row = detail.row;
  const figures = row?.checklist;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-full border border-border-hover px-3 transition-colors duration-150 outline-none hover:border-text-light hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:min-h-8 pointer-coarse:min-h-11 [-webkit-tap-highlight-color:transparent]"
      >
        <span className="t-meta font-medium text-text-secondary">{SCORE_LABEL.overall}</span>
        <span className="t-card font-display">
          <ScorePct value={headline.row?.overall ?? null} strong />
        </span>
        <ChevronRight className="size-4 text-text-muted" aria-hidden="true" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-4 p-5 sm:max-w-lg sm:p-6">
          <div className="flex items-start justify-between gap-3 pr-10">
            <div className="flex min-w-0 flex-col gap-0.5">
              <DialogTitle className="t-section font-display font-bold text-text break-words">{title}</DialogTitle>
              <DialogDescription className="t-meta text-text-muted">Score breakdown, {selected.label}</DialogDescription>
            </div>
            <div className="flex shrink-0 flex-col items-end">
              <span className="t-stat font-display"><ScorePct value={row?.overall ?? null} strong /></span>
              <span className="flex items-center gap-0.5 t-meta text-text-muted">{SCORE_LABEL.overall}<HowCalculated figure="overall" /></span>
            </div>
          </div>

          <div role="group" aria-label="Period" className="flex flex-wrap gap-1.5">
            {PERIOD_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={t.key === key}
                onClick={() => setKey(t.key)}
                className={cn(
                  'min-h-11 cursor-pointer rounded-full border px-3 t-meta font-display font-semibold transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:min-h-8 pointer-coarse:min-h-11',
                  t.key === key ? 'border-primary-500/40 bg-primary-500/10 text-primary-800 dark:text-primary-200' : 'border-border-hover text-text-muted hover:text-text',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {detail.loading && !row ? (
            <p className="t-meta text-text-muted">Loading this period…</p>
          ) : detail.error ? (
            <p className="t-meta text-danger">Could not load this score. Close and try again.</p>
          ) : !figures || figures.due === 0 ? (
            <p className="t-meta text-text-muted">Nothing due in this period</p>
          ) : (
            <div className="flex flex-col gap-3 rounded-lg border border-border/60 p-3">
              <ModuleFigures module="checklist" completion={figures.completion} compliance={figures.compliance} onTime={figures.onTimeOfFinishedPct} />
              <CountsLine due={figures.due} done={figures.done} late={figures.late} notDone={figures.notDone} open={figures.open} />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
