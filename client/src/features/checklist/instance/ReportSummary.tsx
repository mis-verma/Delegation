import { FillFigures, type FillFigure } from './FillFigures';
import { COMPLETION_TONE, COMPLIANCE_TONE, ON_TIME_TONE } from './fillFigureTones';
import { COMPLIANCE_HELP, formatCount } from './fillCount';
import type { FillSummary } from './fillSummary';

type SummaryKey = 'completion' | 'onTime' | 'compliance' | 'missed';

const EMPTY: FillSummary = { due: 0, completed: 0, onTime: 0, late: 0, missed: 0, open: 0, completion: null, metDeadlinePct: null, onTimeOfFinishedPct: null, compliance: null };

export const ReportSummary = ({ summary = EMPTY, isLoading = false }: { summary?: FillSummary; isLoading?: boolean }) => {
  const open = summary.open ?? 0;
  const figures: FillFigure<SummaryKey>[] = [
    { key: 'completion', kind: 'total', tone: COMPLETION_TONE, label: 'Completion', help: `${formatCount(summary.completed)} of the ${formatCount(summary.due)} checklists that came due were filled, on time or late`, count: summary.completed, pct: summary.completion },
    { key: 'onTime', kind: 'total', tone: ON_TIME_TONE, label: 'On time', help: `Out of the filled ones: ${formatCount(summary.onTime)} on time, ${formatCount(summary.late)} late`, count: summary.onTime, pct: summary.onTimeOfFinishedPct },
    { key: 'compliance', kind: 'total', tone: COMPLIANCE_TONE, label: 'Compliance', help: COMPLIANCE_HELP, count: 0, pct: summary.compliance },
    { key: 'missed', kind: 'late', label: 'Missed', help: 'Checklists that came due and were not filled', count: summary.missed },
  ];
  return (
    <div className="flex flex-col gap-2">
      <FillFigures label="Checklist summary" figures={figures} isLoading={isLoading} />
      {open > 0 && <p className="t-meta text-text-muted">{formatCount(open)} still open, not counted yet.</p>}
    </div>
  );
};
