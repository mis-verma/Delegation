import { useEffect, useMemo, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { ArrowLeft, FileDown, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, EmptyState, InlineError, Skeleton, ThumbImage } from '../../../components';
import { useGoBack } from '../../../lib/historyBack';
import { UPLOADS_BASE } from '../../../lib/uploadsBase';
import { useChecklistInstanceQuery } from '../../checklist/hook';
import { answerTextFor } from '../../checklist/questionTypes/model';
import { complianceToneClass } from '../../checklist/checklistDisplay';
import { isPointsScored } from '../../checklist/pointsScore';
import type { ChecklistInstance, ChecklistInstanceItem } from '../../../api/checklistInstances';
import { SubmissionStatusTag } from './SubmissionsTable';
import { formatDateTime, formatPeriod, shortSubmissionId } from './submissionFormat';
import { OUTCOME_LABEL, buildReport, itemOutcome, startedAtOf, type ItemOutcome, type ReportSection, type ReportTally } from './submissionReport';

type RunLabels = { storeName?: string | null; assigneeNames?: string[] };

const OUTCOME_CLASS: Record<ItemOutcome, string> = {
  compliant: 'border-success/45 bg-success/10 text-success-strong dark:text-success',
  not_compliant: 'border-danger/40 bg-danger/10 text-danger',
  na: 'border-text-muted/40 bg-text-muted/10 text-text-secondary',
  waived: 'border-vivid-blue/40 bg-vivid-blue/10 text-vivid-blue-text',
  answered: 'border-border bg-surface-hover text-text-secondary',
  open: 'border-text-muted/40 bg-transparent text-text-muted',
};

const SECTION_TITLE = 't-section font-display font-bold text-text break-after-avoid';
const BLOCK = 'flex flex-col gap-3 break-inside-avoid-page';

/** Dark surfaces waste ink and turn unreadable on paper, so printing always uses the light theme. */
const usePrintInLightTheme = () => {
  useEffect(() => {
    const root = document.documentElement;
    let previous: string | null = null;
    const before = () => {
      previous = root.getAttribute('data-theme');
      if (previous === 'dark') root.setAttribute('data-theme', 'light');
    };
    const after = () => {
      if (previous === 'dark') root.setAttribute('data-theme', 'dark');
      previous = null;
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
};

const Detail = ({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) => (
  <div className={cn('flex flex-col gap-0.5', wide && 'sm:col-span-2 lg:col-span-3 print:col-span-3')}>
    <dt className="t-meta font-display font-semibold text-text-muted">{label}</dt>
    <dd className="text-sm font-medium text-text">{children}</dd>
  </div>
);

const Figure = ({ label, value, tone }: { label: string; value: string; tone?: string }) => (
  <div className="flex flex-col gap-1 rounded-xl border border-border/60 bg-surface p-3">
    <span className="t-meta font-display font-semibold text-text-muted">{label}</span>
    <span className={cn('t-stat font-figure font-extrabold tabular-nums leading-none text-text', tone)}>{value}</span>
  </div>
);

const pctText = (value: number | null) => (value === null ? '-' : `${value}%`);

const Summary = ({ tally, points }: { tally: ReportTally; points: boolean }) => {
  const compliance = points ? tally.points.pct : tally.scores.compliance;
  return (
    <section aria-labelledby="report-summary" className={BLOCK}>
      <h2 id="report-summary" className={SECTION_TITLE}>Summary</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 print:grid-cols-6">
        <Figure label={points ? 'Score' : 'Compliance'} value={pctText(compliance)} tone={compliance === null ? undefined : complianceToneClass(compliance)} />
        <Figure
          label={points ? 'Points' : 'Right answers'}
          value={points ? `${tally.points.earned} / ${tally.points.max}` : `${tally.scores.good} / ${tally.scores.scored}`}
        />
        <Figure label="Compliant" value={String(tally.compliant)} />
        <Figure label="Not compliant" value={String(tally.notCompliant)} tone={tally.notCompliant ? 'text-danger' : undefined} />
        <Figure label="N/A" value={String(tally.notApplicable)} />
        <Figure label="Answered" value={`${tally.answered} / ${tally.questions}`} />
      </div>
      {tally.scores.criticalFailed > 0 && (
        <p className="flex items-center gap-1.5 t-meta font-semibold text-danger">
          <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
          {tally.scores.criticalFailed} critical {tally.scores.criticalFailed === 1 ? 'question' : 'questions'} failed. Critical questions count twice.
        </p>
      )}
    </section>
  );
};

const TH = 'border-b border-border px-3 py-2 text-left t-meta font-display font-semibold text-text-secondary whitespace-nowrap';
const TD = 'border-b border-border/50 px-3 py-2 t-meta text-text-secondary tabular-nums';

const SectionSummary = ({ sections, points }: { sections: ReportSection[]; points: boolean }) => (
  <section aria-labelledby="report-sections" className={BLOCK}>
    <h2 id="report-sections" className={SECTION_TITLE}>Section summary</h2>
    <div className="overflow-x-auto rounded-xl border border-border/60 print:overflow-visible">
      <table className="w-full min-w-[36rem] border-collapse print:min-w-0">
        <thead className="bg-surface-hover/60">
          <tr>
            <th scope="col" className={TH}>Section</th>
            <th scope="col" className={cn(TH, 'text-right')}>Questions</th>
            <th scope="col" className={cn(TH, 'text-right')}>Compliant</th>
            <th scope="col" className={cn(TH, 'text-right')}>Not compliant</th>
            <th scope="col" className={cn(TH, 'text-right')}>N/A</th>
            <th scope="col" className={cn(TH, 'text-right')}>{points ? 'Points' : 'Right answers'}</th>
            <th scope="col" className={cn(TH, 'text-right')}>{points ? 'Score' : 'Compliance'}</th>
          </tr>
        </thead>
        <tbody>
          {sections.map((s) => {
            const pct = points ? s.points.pct : s.scores.compliance;
            return (
              <tr key={s.key} className="break-inside-avoid last:[&>*]:border-b-0">
                <th scope="row" className={cn(TD, 'text-left font-display font-semibold text-text')}>{s.label}</th>
                <td className={cn(TD, 'text-right')}>{s.questions}</td>
                <td className={cn(TD, 'text-right')}>{s.compliant}</td>
                <td className={cn(TD, 'text-right', s.notCompliant > 0 && 'font-semibold text-danger')}>{s.notCompliant}</td>
                <td className={cn(TD, 'text-right')}>{s.notApplicable}</td>
                <td className={cn(TD, 'text-right')}>{points ? `${s.points.earned} / ${s.points.max}` : `${s.scores.good} / ${s.scores.scored}`}</td>
                <td className={cn(TD, 'text-right font-display font-bold', pct !== null && complianceToneClass(pct))}>{pctText(pct)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </section>
);

const Note = ({ label, children, tone = 'text-text-secondary' }: { label: string; children: ReactNode; tone?: string }) => (
  <p className={cn('t-meta', tone)}>
    <span className="font-semibold">{label}: </span>
    {children}
  </p>
);

const photosOf = (item: ChecklistInstanceItem) => [
  ...item.images,
  ...item.submissions.flatMap((s) => s.images),
].filter((img) => !img.mimeType.startsWith('video/'));

const QuestionRow = ({ item, number }: { item: ChecklistInstanceItem; number: number }) => {
  const outcome = itemOutcome(item);
  const answer = item.isNotApplicable ? null : answerTextFor(item);
  const photos = photosOf(item);
  return (
    <li className="flex flex-col gap-2 border-b border-border/50 py-3 last:border-b-0 break-inside-avoid">
      <div className="flex items-start gap-3">
        <span className="w-7 shrink-0 t-meta font-display font-bold tabular-nums text-text-muted">{number}.</span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
            <p className="min-w-0 flex-1 basis-64 t-card font-display font-semibold leading-snug text-text">
              {item.label}
              {item.isCritical && <span className="t-meta font-bold text-danger"> · Critical</span>}
            </p>
            <span className={cn('inline-flex h-6 shrink-0 items-center rounded-full border px-2 t-meta font-display font-bold whitespace-nowrap', OUTCOME_CLASS[outcome])}>
              {OUTCOME_LABEL[outcome]}
            </span>
          </div>
          {answer && <p className="text-sm font-medium text-text">{answer}</p>}
          {item.remarks && <Note label={item.isNotApplicable ? 'N/A reason' : 'Remarks'}>{item.remarks}</Note>}
          {item.waivedAt && <Note label="Waived" tone="text-vivid-blue-text">{item.waiveReason || 'By a reviewer'}</Note>}
          {item.sendBackNote && <Note label={`Sent back${item.sendBackCount > 1 ? ` ${item.sendBackCount} times` : ''}`} tone="text-danger">{item.sendBackNote}</Note>}
          {item.reviewRemark && <Note label="Reviewer">{item.reviewRemark}</Note>}
          {(item.completedByName || item.completedAt) && (
            <p className="t-meta text-text-muted">
              {[item.completedByName, item.completedAt && formatDateTime(item.completedAt)].filter(Boolean).join(', ')}
            </p>
          )}
          {photos.length > 0 && (
            <ul aria-label="Photos" className="flex flex-wrap gap-2">
              {photos.map((img) => (
                <li key={img.id}>
                  <a href={`${UPLOADS_BASE}${img.url}`} target="_blank" rel="noreferrer" className="block rounded-lg outline-none transition-opacity duration-150 hover:opacity-85 focus-visible:ring-2 focus-visible:ring-primary-500/40">
                    <ThumbImage
                      src={`${UPLOADS_BASE}${img.url}`}
                      alt={`Photo for: ${item.label}`}
                      width={320}
                      loading="eager"
                      className="size-24 rounded-lg border border-border/60 object-cover print:size-28"
                    />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </li>
  );
};

const Answers = ({ sections }: { sections: ReportSection[] }) => {
  const firstNumber = sections.reduce<number[]>((starts, _s, i) => [...starts, i === 0 ? 1 : starts[i - 1] + sections[i - 1].items.length], []);
  return (
    <section aria-labelledby="report-answers" className="flex flex-col gap-4">
      <h2 id="report-answers" className={SECTION_TITLE}>Answers</h2>
      {sections.map((s, si) => (
        <div key={s.key} className="flex flex-col rounded-xl border border-border/60 px-3 print:border-0 print:px-0">
          {sections.length > 1 && (
            <h3 className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border py-2.5 t-card font-display font-bold text-text break-after-avoid">
              {s.label}
              <span className="t-meta font-semibold text-text-muted">{s.compliant} compliant, {s.notCompliant} not, {s.notApplicable} N/A</span>
            </h3>
          )}
          <ol className="flex flex-col">
            {s.items.map((item, i) => <QuestionRow key={item.id} item={item} number={firstNumber[si] + i} />)}
          </ol>
        </div>
      ))}
    </section>
  );
};

const Report = ({ run }: { run: ChecklistInstance & RunLabels }) => {
  const report = useMemo(() => buildReport(run.items), [run.items]);
  const points = isPointsScored(run);
  const answered = run.items.filter((i) => i.isDone || i.isNotApplicable).length;
  return (
    <article className="flex w-full max-w-5xl flex-col gap-6 rounded-2xl border border-border/60 bg-surface p-4 sm:p-6 print:max-w-none print:rounded-none print:border-0 print:p-0">
      <header className="flex flex-col gap-3 border-b border-border pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
            <p className="t-meta font-display font-semibold text-text-muted">Checklist report · {shortSubmissionId(run.id)}</p>
            <h1 className="t-title font-display font-bold tracking-tight text-text">{run.title}</h1>
            <p className="t-meta text-text-secondary">{[run.storeName, formatPeriod(run.periodStart, run.periodEnd)].filter(Boolean).join(' · ')}</p>
          </div>
          <SubmissionStatusTag row={{ verificationStatus: run.verificationStatus, sentBackAt: run.sentBackAt ?? null, submittedAt: run.submittedAt, answered }} />
        </div>
      </header>

      <section aria-labelledby="report-details" className={BLOCK}>
        <h2 id="report-details" className={SECTION_TITLE}>Details</h2>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3">
          <Detail label="Submission ID"><span className="font-mono">{shortSubmissionId(run.id)}</span></Detail>
          <Detail label="Store">{run.storeName ?? '-'}</Detail>
          <Detail label="Submitted for">{formatPeriod(run.periodStart, run.periodEnd)}</Detail>
          <Detail label="Submitted by">{run.submittedByName ?? '-'}</Detail>
          <Detail label="Started">{formatDateTime(startedAtOf(run.items))}</Detail>
          <Detail label="Completed">{formatDateTime(run.submittedAt ?? run.completedFirstAt)}</Detail>
          <Detail label="Reviewed by">{run.verifiedByName ?? '-'}</Detail>
          <Detail label="Reviewed at">{formatDateTime(run.verifiedAt)}</Detail>
          <Detail label="Sent back">{run.rejectionCount ? `${run.rejectionCount} ${run.rejectionCount === 1 ? 'time' : 'times'}` : 'Never'}</Detail>
          {!!run.assigneeNames?.length && <Detail label="Assigned to" wide>{run.assigneeNames.join(', ')}</Detail>}
          {run.verificationNote && <Detail label="Review comment" wide>{run.verificationNote}</Detail>}
        </dl>
      </section>

      <Summary tally={report.total} points={points} />
      {report.sections.length > 1 && <SectionSummary sections={report.sections} points={points} />}
      <Answers sections={report.sections} />

      <footer className="border-t border-border pt-3 t-meta text-text-muted">
        Printed {formatDateTime(new Date().toISOString())} · Submission {run.id}
      </footer>
    </article>
  );
};

const ReportSkeleton = () => (
  <div role="status" aria-label="Loading the report" className="flex w-full max-w-5xl flex-col gap-4 rounded-2xl border border-border/60 bg-surface p-4 sm:p-6">
    <Skeleton className="h-4 w-40 rounded-md" />
    <Skeleton className="h-7 w-2/3 rounded-md" />
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
    </div>
    {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
  </div>
);

export const SubmissionReportPage = () => {
  const { instanceId = '' } = useParams();
  const query = useChecklistInstanceQuery(instanceId);
  const goBack = useGoBack('/admin/reports/checklists');
  usePrintInLightTheme();

  const run = query.data as (ChecklistInstance & RunLabels) | undefined;
  useEffect(() => {
    if (!run) return;
    const previous = document.title;
    document.title = `${run.title} ${shortSubmissionId(run.id)}`;
    return () => { document.title = previous; };
  }, [run]);

  return (
    <div className="flex min-h-svh w-full flex-col items-center gap-4 bg-background px-4 py-4 text-text sm:py-6 print:min-h-0 print:bg-white print:p-0">
      <nav aria-label="Report actions" className="flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 print:hidden">
        <Button variant="outline" onClick={goBack} className="h-11 gap-1.5 font-display">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Submissions
        </Button>
        <Button variant="primary" onClick={() => window.print()} disabled={!run} className="h-11 gap-1.5 font-display">
          <FileDown className="size-4" aria-hidden="true" />
          Download PDF
        </Button>
      </nav>
      {query.isPending ? (
        <ReportSkeleton />
      ) : query.isError && !run ? (
        <div className="w-full max-w-5xl"><InlineError message="Couldn't load this report." onRetry={() => query.refetch()} /></div>
      ) : !run ? (
        <EmptyState icon={FileDown} title="Report not found" description="It may have been deleted. Go back to the submissions list." />
      ) : (
        <Report run={run} />
      )}
    </div>
  );
};
