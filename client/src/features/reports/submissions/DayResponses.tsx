import { useId, useMemo } from 'react';
import { CARD_CLASS } from '@/components/card';
import { cn } from '@/lib/utils';
import type { DayReportRun } from '../../../api/checklistInstances';
import { dayFromKey, longDayText } from '../../../lib/dayText';
import { complianceToneClass } from '../../checklist/checklistDisplay';
import { AuditRunContext } from '../../checklist/instance/itemNumber';
import { isPointsScored } from '../../checklist/pointsScore';
import { filledByText } from '../../checklist/standIn';
import { Answers, MarksCut } from './ReportAnswers';
import { ScoreRing } from './ScoreRing';
import { SubmissionStatusTag } from './SubmissionsTable';
import { pctText } from './reportClasses';
import { formatDateTime, formatRunDay, formatRunPeriod } from './submissionFormat';
import { buildReport, type ReportSection } from './submissionReport';

const TH = 'border-b border-border px-3 py-2 max-sm:px-2 text-left t-meta font-semibold text-text-secondary';
const TD = 'border-b border-border/50 px-3 py-2 max-sm:px-2 text-sm text-text-secondary';

interface Response {
  run: DayReportRun;
  person: string;
  audit: boolean;
  sections: ReportSection[];
  pct: number | null;
  answered: number;
}

const responseOf = (run: DayReportRun): Response => {
  const audit = isPointsScored(run);
  const { total, sections } = buildReport(run.items, audit);
  return { run, person: filledByText(run, run.assigneeNames), audit, sections, pct: audit ? total.points.pct : total.scores.compliance, answered: total.answered };
};

const StatusTag = ({ run, answered }: Pick<Response, 'run' | 'answered'>) => (
  <SubmissionStatusTag row={{ verificationStatus: run.verificationStatus, sentBackAt: run.sentBackAt ?? null, submittedAt: run.submittedAt, answered, scoringMode: run.scoringMode, verifiedAt: run.verifiedAt }} />
);

/** Who answered that day, at a glance, before their answers. */
const WhoAnswered = ({ responses }: { responses: readonly Response[] }) => (
  <div className="overflow-x-auto rounded-xl border border-border/60 print:overflow-visible">
    <table className="w-full border-collapse">
      <thead className="bg-surface-hover/60">
        <tr>
          <th scope="col" className={TH}>Person</th>
          <th scope="col" className={TH}>Sent in</th>
          <th scope="col" className={cn(TH, 'text-right max-sm:hidden')}>Answered</th>
          <th scope="col" className={cn(TH, 'text-right')}>Score</th>
          <th scope="col" className={TH}>Status</th>
        </tr>
      </thead>
      <tbody>
        {responses.map(({ run, person, pct, answered }) => (
          <tr key={run.id} className="break-inside-avoid last:[&>*]:border-b-0">
            <th scope="row" className={cn(TD, 'text-left font-display font-semibold text-text')}>{person}</th>
            <td className={cn(TD, 'sm:whitespace-nowrap')}>{formatDateTime(run.submittedAt ?? run.completedFirstAt)}</td>
            <td className={cn(TD, 'text-right tabular-nums max-sm:hidden')}>{answered} / {run.items.length}</td>
            <td className={cn(TD, 'text-right font-display font-bold tabular-nums', pct === null ? 'text-text-muted' : complianceToneClass(pct))}>{pctText(pct)}</td>
            <td className={TD}><StatusTag run={run} answered={answered} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const PersonResponse = ({ response: { run, person, audit, sections, pct, answered } }: { response: Response }) => {
  const headingId = useId();
  const period = formatRunPeriod(run.periodStart, run.periodEnd);
  const facts = [
    period !== formatRunDay(`${run.day}T00:00:00Z`) && `For ${period}`,
    (run.submittedAt ?? run.completedFirstAt) && `Sent in ${formatDateTime(run.submittedAt ?? run.completedFirstAt)}`,
    run.verifiedByName && `Checked by ${run.verifiedByName}, ${formatDateTime(run.verifiedAt)}`,
  ].filter(Boolean);
  return (
    <article aria-labelledby={headingId} className={cn(CARD_CLASS, 'flex flex-col gap-4 px-4 py-4 sm:px-6 print:overflow-visible print:rounded-none print:border-0 print:px-0 print:shadow-none')}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3 break-inside-avoid break-after-avoid">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 id={headingId} className="t-section font-display font-bold text-text">{person}</h3>
            <StatusTag run={run} answered={answered} />
          </div>
          <p className="t-meta text-text-secondary">{facts.join(' · ')}</p>
          {run.verificationNote && <p className="t-meta text-text-secondary"><span className="font-semibold">Review comment: </span>{run.verificationNote}</p>}
        </div>
        {pct !== null && <ScoreRing pct={pct} label={audit ? 'Audit score' : 'Compliance'} />}
      </div>
      <AuditRunContext.Provider value={audit}>
        {audit && <MarksCut sections={sections} />}
        <Answers sections={sections} points={audit} untitled />
      </AuditRunContext.Provider>
    </article>
  );
};

/** One day of a checklist or audit: who answered, then each person's answers with their photos. Each day starts on a new page. */
export const DayResponses = ({ day, runs }: { day: string; runs: readonly DayReportRun[] }) => {
  const headingId = useId();
  const responses = useMemo(() => runs.map(responseOf), [runs]);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 print:not-first-of-type:break-before-page">
      <div className={cn(CARD_CLASS, 'flex flex-col gap-3 px-4 py-4 sm:px-6 print:rounded-none print:border-0 print:px-0 print:shadow-none')}>
        <h2 id={headingId} className="t-section font-display font-bold text-text">{longDayText(dayFromKey(day))}</h2>
        <WhoAnswered responses={responses} />
      </div>
      {responses.map((response) => <PersonResponse key={response.run.id} response={response} />)}
    </section>
  );
};
