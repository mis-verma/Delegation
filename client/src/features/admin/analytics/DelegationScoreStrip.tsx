import { InlineError } from '../../../components';
import { useAuth } from '../../../context/AuthContext';
import { exportPct, exportTitle, type TableRows } from '../../../lib/exportTable';
import { formatPctFixed } from '../../../lib/percent';
import { SCORE_LABEL } from '../../../lib/scoreLabels';
import { FigureStrip } from '../../dashboard/FigureStrip';
import { delegationDrillHref, type DrillSubject } from '../../dashboard/scoreDrill';
import { figureToneOf } from '../../dashboard/scoreTone';
import { useCanOpen } from '../../owner/useReadOnlyViewer';
import { HowCalculated } from '../../scores/HowCalculated';
import { overTone } from './analyticsDisplay';
import { SectionExport } from './ExportRegistry';
import { useOverviewScores } from './useOverviewScores';

interface DelegationScoreStripProps {
  from?: string;
  to?: string;
  isOrgWideRole: boolean;
}

export const DelegationScoreStrip = ({ from, to, isOrgWideRole }: DelegationScoreStripProps) => {
  const { user } = useAuth();
  const canOpen = useCanOpen();
  const subject: DrillSubject | null = isOrgWideRole ? { kind: 'org' } : user?.departmentId ? { kind: 'department', id: user.departmentId } : null;
  const scores = useOverviewScores(from, to);
  const totals = scores.total?.delegation;
  const loading = scores.isPending && !totals;
  const completion = totals && totals.due > 0 ? totals.completion : null;
  const onTime = totals && totals.done > 0 ? totals.onTimeOfFinishedPct : null;
  const lateHref = scores.win && subject ? delegationDrillHref(subject, scores.win.from, scores.win.to, 'notDone') : undefined;

  const exportRows = (): TableRows => [
    ['Figure', 'Value'],
    [SCORE_LABEL.due, totals?.due ?? null],
    [SCORE_LABEL.done, totals?.done ?? null],
    [`${SCORE_LABEL.completion} %`, exportPct(totals?.completion)],
    [`${SCORE_LABEL.onTime} %`, exportPct(totals?.onTimeOfFinishedPct)],
    ['Past due and not done (not counting waiting for approval)', totals?.overdue ?? null],
  ];

  if (scores.isError && !totals) return <InlineError message="Couldn't load the delegation figures." onRetry={() => void scores.refetch()} />;
  return (
    <>
      <SectionExport
        disabled={!totals}
        aria-label="Export the delegation figures"
        filename="overview-delegations-due"
        sheetName="Delegations"
        title={exportTitle({ what: 'Overview, delegations due in the period', from, to })}
        getRows={exportRows}
      />
      <FigureStrip
        label="Delegations in this period"
        updating={scores.updating}
        figures={[
          { key: 'due', label: SCORE_LABEL.due, value: totals?.due ?? null, caption: 'Came due in the period', loading },
          {
            key: 'completion',
            label: SCORE_LABEL.completion,
            value: completion,
            format: formatPctFixed,
            tone: figureToneOf(completion),
            hint: <HowCalculated figure="completion" module="delegation" />,
            caption: totals && (totals.due === 0 ? 'Nothing was due' : `${totals.done} of ${totals.due} done`),
            loading,
          },
          {
            key: 'onTime',
            label: SCORE_LABEL.onTime,
            value: onTime,
            format: formatPctFixed,
            tone: figureToneOf(onTime),
            hint: <HowCalculated figure="onTime" module="delegation" />,
            caption: 'Of those done',
            loading,
          },
          {
            key: 'late',
            label: 'Past due',
            value: totals?.overdue ?? null,
            tone: overTone(totals?.overdue),
            caption: 'Not done, not waiting for approval',
            to: lateHref && canOpen(lateHref) ? lateHref : undefined,
            loading,
          },
        ]}
      />
    </>
  );
};
