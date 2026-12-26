import { useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { ArrowLeft, CalendarDays, CheckCircle2, CircleDashed, CircleDot, FileDown, Hash, MinusCircle, ShieldAlert, ShieldCheck, Store as StoreIcon, UserRound, XCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BrandLogo, Button, EmptyState, InlineError, Skeleton, ThumbImage } from '../../../components';
import { useGoBack } from '../../../lib/historyBack';
import { UPLOADS_BASE } from '../../../lib/uploadsBase';
import { useChecklistInstanceQuery } from '../../checklist/hook';
import { answerTextFor } from '../../checklist/questionTypes/model';
import { complianceToneClass } from '../../checklist/checklistDisplay';
import { answerVerdict } from '../../checklist/checklistCompliance';
import { isPointsScored, markStateOf, marksText, scoresOf } from '../../checklist/pointsScore';
import { AuditRunContext } from '../../checklist/instance/itemNumber';
import { photoTimeText } from '../../checklist/instance/answerTimes';
import { ItemMark } from '../../checklist/instance/ItemMark';
import type { ChecklistInstance, ChecklistInstanceItem } from '../../../api/checklistInstances';
import { SubmissionStatusTag } from './SubmissionsTable';
import { ComplianceBar, ReportBadge, type BadgeTone } from './ReportBadge';
import { formatDateTime, formatRunPeriod, shortSubmissionId } from './submissionFormat';
import { usePrintInLightTheme } from './usePrintInLightTheme';
import { outcomeLabel, buildReport, itemOutcome, startedAtOf, type ItemOutcome, type ReportSection, type ReportTally } from './submissionReport';

type RunLabels = { storeName?: string | null; assigneeNames?: string[] };

const OUTCOME_LOOK: Record<ItemOutcome, { tone: BadgeTone; icon: LucideIcon }> = {
  compliant: { tone: 'good', icon: CheckCircle2 },
  not_compliant: { tone: 'bad', icon: XCircle },
  na: { tone: 'muted', icon: MinusCircle },
  waived: { tone: 'info', icon: ShieldCheck },
  answered: { tone: 'plain', icon: CircleDot },
  open: { tone: 'plain', icon: CircleDashed },
};

const SECTION_TITLE = 't-card font-display font-bold uppercase tracking-wide text-text-secondary break-after-avoid';
const BLOCK = 'flex flex-col gap-2 break-inside-avoid-page';

const pctText = (value: number | null) => (value === null ? '-' : `${value}%`);
const ringTone = (pct: number) => (pct >= 90 ? 'text-success' : pct >= 70 ? 'text-warning' : 'text-danger');

/** A static ring, so a print never catches it mid-animation. */
const ScoreRing = ({ pct, label }: { pct: number | null; label: string }) => {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 72 72" className="size-14 shrink-0 -rotate-90 sm:size-18 print:size-18" role="img" aria-label={`${label} ${pctText(pct)}`}>
        <circle cx="36" cy="36" r={r} fill="none" strokeWidth="7" className="stroke-border" />
        {pct !== null && (
          <circle cx="36" cy="36" r={r} fill="none" strokeWidth="7" strokeLinecap="round" stroke="currentColor"
            strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(100, pct)) / 100)} className={ringTone(pct)} />
        )}
      </svg>
      <div className="flex flex-col gap-0.5">
        <span className={cn('t-stat font-figure font-extrabold tabular-nums leading-none', pct === null ? 'text-text-muted' : complianceToneClass(pct))}>{pctText(pct)}</span>
        <span className="t-meta font-display font-semibold text-text-muted">{label}</span>
      </div>
    </div>
  );
};

const Detail = ({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) => (
  <div className={cn('flex min-w-0 flex-col gap-0.5', wide && 'col-span-full')}>
    <dt className="t-meta font-semibold text-text-muted">{label}</dt>
    <dd className="text-sm font-medium text-text">{children}</dd>
  </div>
);

const Figure = ({ label, value, dot }: { label: string; value: string; dot: string }) => (
  <div className="flex flex-col gap-1 rounded-xl border border-border/60 bg-surface px-3 py-2.5">
    <span className="flex items-center gap-1.5 t-meta font-semibold text-text-muted">
      <span className={cn('size-2 shrink-0 rounded-full', dot)} aria-hidden="true" />
      {label}
    </span>
    <span className="t-stat font-figure font-extrabold tabular-nums leading-none text-text">{value}</span>
  </div>
);

const marksOf = ({ points }: ReportTally) => `${marksText(points.earned)} / ${marksText(points.max)}`;

const Summary = ({ tally, points, weighted }: { tally: ReportTally; points: boolean; weighted: boolean }) => (
  <section aria-labelledby="report-summary" className={BLOCK}>
    <h2 id="report-summary" className={SECTION_TITLE}>Summary</h2>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 print:grid-cols-5 max-sm:[&>*:last-child]:col-span-2">
      <Figure dot="bg-primary-500" label={points ? 'Marks' : 'Right answers'} value={points ? marksOf(tally) : `${tally.scores.good} / ${tally.scores.scored}`} />
      <Figure dot="bg-success" label={outcomeLabel('compliant', points)} value={String(tally.compliant)} />
      <Figure dot="bg-danger" label={outcomeLabel('not_compliant', points)} value={String(tally.notCompliant)} />
      <Figure dot="bg-text-muted/50" label="N/A" value={String(tally.notApplicable)} />
      <Figure dot="bg-vivid-blue" label="Answered" value={`${tally.answered} / ${tally.questions}`} />
    </div>
    {weighted && <p className="t-meta text-text-muted max-sm:hidden">Critical questions count twice in compliance, so the percentage can differ from right answers.</p>}
  </section>
);

const TH = 'border-b border-border px-3 py-2 text-left t-meta font-semibold text-text-secondary whitespace-nowrap';
const TD = 'border-b border-border/50 px-3 py-1.5 t-meta text-text-secondary tabular-nums';

const SectionSummary = ({ sections, points }: { sections: ReportSection[]; points: boolean }) => (
  <section aria-labelledby="report-sections" className={BLOCK}>
    <h2 id="report-sections" className={SECTION_TITLE}>By section</h2>
    <ul className="flex flex-col rounded-xl border border-border/60 px-3 sm:hidden print:hidden">
      {sections.map((s) => {
        const pct = points ? s.points.pct : s.scores.compliance;
        return (
          <li key={s.key} className="flex flex-col gap-1.5 border-b border-border/50 py-2.5 last:border-b-0">
            <span className="flex items-center justify-between gap-3">
              <span className="min-w-0 t-card font-display font-semibold text-text">{s.label}</span>
              <span className={cn('shrink-0 t-meta font-display font-bold tabular-nums', pct === null ? 'text-text-muted' : complianceToneClass(pct))}>
                {pct === null ? 'No rules' : pctText(pct)}
              </span>
            </span>
            {pct !== null && <ComplianceBar pct={pct} />}
            <span className="flex flex-wrap gap-x-3 gap-y-0.5 t-meta tabular-nums text-text-secondary">
              {pct !== null && (
                <>
                  <span>{points ? `${marksOf(s)} marks` : `${s.scores.good} / ${s.scores.scored} right`}</span>
                  <span className={cn(s.notCompliant > 0 && 'font-semibold text-danger')}>{points ? `${s.notCompliant} cut` : `${s.notCompliant} not compliant`}</span>
                </>
              )}
              {s.notApplicable > 0 && <span>{s.notApplicable} N/A</span>}
              <span className="text-text-muted">{s.questions} {s.questions === 1 ? 'question' : 'questions'}</span>
            </span>
          </li>
        );
      })}
    </ul>
    <div className="hidden overflow-x-auto rounded-xl border border-border/60 sm:block print:block print:overflow-visible">
      <table className="w-full min-w-[36rem] border-collapse print:min-w-0">
        <thead className="bg-surface-hover/60">
          <tr>
            <th scope="col" className={TH}>Section</th>
            <th scope="col" className={cn(TH, 'text-right')}>Questions</th>
            <th scope="col" className={cn(TH, 'text-right')}>{outcomeLabel('compliant', points)}</th>
            <th scope="col" className={cn(TH, 'text-right')}>{outcomeLabel('not_compliant', points)}</th>
            <th scope="col" className={cn(TH, 'text-right')}>N/A</th>
            <th scope="col" className={cn(TH, 'text-right')}>{points ? 'Marks' : 'Right'}</th>
            <th scope="col" className={cn(TH, 'w-40')}>Compliance</th>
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
                <td className={cn(TD, 'text-right')}>{points ? marksOf(s) : `${s.scores.good} / ${s.scores.scored}`}</td>
                <td className={TD}>
                  {pct === null ? (
                    <span className="text-text-muted">No rules</span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <ComplianceBar pct={pct} className="min-w-12 flex-1" />
                      <span className={cn('w-10 text-right font-display font-bold', complianceToneClass(pct))}>{pctText(pct)}</span>
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </section>
);

const NOTE_TONE = {
  plain: 'border-border bg-surface-hover/50 text-text-secondary',
  bad: 'border-danger/50 bg-danger/5 text-danger',
  info: 'border-vivid-blue/50 bg-vivid-blue/5 text-vivid-blue-text',
};

const Note = ({ label, children, tone = 'plain' }: { label: string; children: ReactNode; tone?: keyof typeof NOTE_TONE }) => (
  <p className={cn('rounded-r-md border-l-2 px-2 py-1 t-meta', NOTE_TONE[tone])}>
    <span className="font-semibold">{label}: </span>
    {children}
  </p>
);

const photosOf = (item: ChecklistInstanceItem) => [
  ...item.images,
  ...item.submissions.flatMap((s) => s.images),
].filter((img) => !img.mimeType.startsWith('video/'));

const QuestionRow = ({ item, number }: { item: ChecklistInstanceItem; number: number }) => {
  const audit = useContext(AuditRunContext);
  const outcome = itemOutcome(item, audit);
  const look = OUTCOME_LOOK[outcome];
  const answer = item.isNotApplicable ? null : answerTextFor(item);
  const photos = photosOf(item);
  return (
    <li className="flex items-start gap-2 border-b border-border/50 py-2.5 last:border-b-0 break-inside-avoid">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-hover t-meta font-display font-bold tabular-nums text-text-secondary">{number}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:justify-between sm:gap-3">
          <p className="min-w-0 t-card font-display font-semibold leading-snug text-pretty! text-text sm:flex-1">{item.label}</p>
          <span className="flex shrink-0 flex-wrap items-center gap-1.5">
            {item.isCritical && <ReportBadge tone="plain" icon={ShieldAlert} label="Critical" className="text-danger ring-danger/50" />}
            <ReportBadge tone={look.tone} icon={look.icon} label={outcomeLabel(outcome, audit)} />
            <ItemMark item={item} />
          </span>
        </div>
        {answer && <p className="text-sm font-medium text-text">{answer}</p>}
        {(item.remarks || item.waivedAt || item.sendBackNote || item.reviewRemark) && (
          <div className="flex flex-col gap-1">
            {item.remarks && <Note label={item.isNotApplicable ? 'N/A reason' : 'Remarks'}>{item.remarks}</Note>}
            {item.waivedAt && <Note label="Waived" tone="info">{item.waiveReason || 'By a reviewer'}</Note>}
            {item.sendBackNote && <Note label={`Sent back${item.sendBackCount > 1 ? ` ${item.sendBackCount} times` : ''}`} tone="bad">{item.sendBackNote}</Note>}
            {item.reviewRemark && <Note label="Reviewer">{item.reviewRemark}</Note>}
          </div>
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
                    className="size-20 rounded-lg border border-border/60 object-cover print:size-24"
                  />
                </a>
              </li>
            ))}
          </ul>
        )}
        {(item.completedByName || item.completedAt) && (
          <p className="flex items-start gap-1.5 t-meta text-text-muted">
            <span className="flex h-lh shrink-0 items-center"><UserRound className="size-3.5" aria-hidden="true" /></span>
            {[item.completedByName, item.completedAt && formatDateTime(item.completedAt), photoTimeText(item)].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>
    </li>
  );
};

/** The questions that lost marks, by the number they carry under Answers. */
const MarksCut = ({ sections }: { sections: ReportSection[] }) => {
  const cut = sections.flatMap((s) => s.items).map((item, i) => ({ item, number: i + 1 })).filter(({ item }) => markStateOf(item) === 'cut');
  if (cut.length === 0) return null;
  return (
    <section aria-labelledby="report-cut" className={BLOCK}>
      <h2 id="report-cut" className={SECTION_TITLE}>Marks cut</h2>
      <ol className="flex flex-col divide-y divide-border/50 rounded-xl border border-border/60 px-3">
        {cut.map(({ item, number }) => (
          <li key={item.id} className="flex items-center gap-2 py-2 break-inside-avoid">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-danger t-meta font-display font-bold tabular-nums text-white">{number}</span>
            <span className="min-w-0 flex-1 t-card text-text">{item.label}</span>
            <ItemMark item={item} detailed />
          </li>
        ))}
      </ol>
    </section>
  );
};

const Answers = ({ sections, points }: { sections: ReportSection[]; points: boolean }) => {
  const firstNumber = sections.reduce<number[]>((starts, _s, i) => [...starts, i === 0 ? 1 : starts[i - 1] + sections[i - 1].items.length], []);
  return (
    <section aria-labelledby="report-answers" className="flex flex-col gap-3">
      <h2 id="report-answers" className={SECTION_TITLE}>Answers</h2>
      {sections.map((s, si) => (
        <div key={s.key} className="flex flex-col overflow-hidden rounded-xl border border-border/60 print:overflow-visible">
          {sections.length > 1 && (
            <h3 className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-surface-hover/60 px-3 py-2 break-after-avoid">
              <span className="t-card font-display font-bold text-text">{s.label}</span>
              <span className="flex flex-wrap items-center gap-1.5">
                {s.compliant > 0 && <ReportBadge tone="good" label={points ? `${s.compliant} got marks` : `${s.compliant} compliant`} />}
                {s.notCompliant > 0 && <ReportBadge tone="bad" label={points ? `${s.notCompliant} cut` : `${s.notCompliant} not`} />}
                {s.notApplicable > 0 && <ReportBadge tone="muted" label={`${s.notApplicable} N/A`} />}
              </span>
            </h3>
          )}
          <ol className="flex flex-col px-3">
            {s.items.map((item, i) => <QuestionRow key={item.id} item={item} number={firstNumber[si] + i} />)}
          </ol>
        </div>
      ))}
    </section>
  );
};

const Report = ({ run }: { run: ChecklistInstance & RunLabels }) => {
  const points = isPointsScored(run);
  const report = useMemo(() => buildReport(run.items, points), [run.items, points]);
  const answered = run.items.filter((i) => i.isDone || i.isNotApplicable).length;
  const score = points ? report.total.points.pct : report.total.scores.compliance;
  const critical = scoresOf(run).criticalFailed;
  return (
    <article className="flex w-full max-w-5xl flex-col gap-5 overflow-hidden rounded-2xl border border-border/60 bg-surface print:max-w-none print:overflow-visible print:rounded-none print:border-0">
      <header className="flex flex-col gap-3 border-b border-border/60 bg-primary-500/5 px-4 py-4 sm:px-6 dark:bg-primary-500/10 print:bg-transparent print:px-0 print:pt-0">
        <div className="flex items-center justify-between gap-3">
          <BrandLogo className="size-5" textClassName="t-meta" />
          <span className="t-meta font-semibold uppercase tracking-wide text-text-muted">{points ? 'Audit report' : 'Checklist report'}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 basis-72 flex-col gap-2">
            <h1 className="t-title font-display font-bold tracking-tight text-text">{run.title}</h1>
            <div className="flex flex-wrap items-center gap-1.5">
              <SubmissionStatusTag row={{ verificationStatus: run.verificationStatus, sentBackAt: run.sentBackAt ?? null, submittedAt: run.submittedAt, answered, scoringMode: run.scoringMode, verifiedAt: run.verifiedAt }} />
              <ReportBadge tone="plain" icon={Hash} label={shortSubmissionId(run.id)} className="font-mono" />
              {run.storeName && <ReportBadge tone="plain" icon={StoreIcon} label={run.storeName} />}
              <ReportBadge tone="plain" icon={CalendarDays} label={formatRunPeriod(run.periodStart, run.periodEnd)} />
              {critical > 0 && <ReportBadge tone="bad" icon={ShieldAlert} label={`${critical} critical failed`} />}
            </div>
          </div>
          <ScoreRing pct={score} label="Compliance" />
        </div>
      </header>

      <div className="flex flex-col gap-5 px-4 pb-5 sm:px-6 sm:pb-6 print:px-0">
        <section aria-labelledby="report-details" className={BLOCK}>
          <h2 id="report-details" className={SECTION_TITLE}>Details</h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-xl border border-border/60 p-3 sm:grid-cols-4 print:grid-cols-4">
            <Detail label="Submitted by">{run.submittedByName ?? '-'}</Detail>
            <Detail label="Started">{formatDateTime(startedAtOf(run.items))}</Detail>
            <Detail label="Completed">{formatDateTime(run.submittedAt ?? run.completedFirstAt)}</Detail>
            <Detail label="Sent back">{run.rejectionCount ? `${run.rejectionCount} ${run.rejectionCount === 1 ? 'time' : 'times'}` : 'Never'}</Detail>
            <Detail label="Reviewed by">{run.verifiedByName ?? '-'}</Detail>
            <Detail label="Reviewed at">{formatDateTime(run.verifiedAt)}</Detail>
            {!!run.assigneeNames?.length && <Detail label="Assigned to" wide>{run.assigneeNames.join(', ')}</Detail>}
            {run.verificationNote && <Detail label="Review comment" wide>{run.verificationNote}</Detail>}
          </dl>
        </section>

        <Summary tally={report.total} points={points} weighted={!points && run.items.some((i) => i.isCritical && answerVerdict(i) !== null)} />
        {report.sections.length > 1 && <SectionSummary sections={report.sections} points={points} />}
        <AuditRunContext.Provider value={points}>
          {points && <MarksCut sections={report.sections} />}
          <Answers sections={report.sections} points={points} />
        </AuditRunContext.Provider>

        <footer className="flex flex-wrap justify-between gap-2 border-t border-border/60 pt-3 t-meta text-text-muted">
          <span>Printed {formatDateTime(new Date().toISOString())}</span>
          <span className="font-mono">{run.id}</span>
        </footer>
      </div>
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
        <Button variant="outline" onClick={goBack} className="h-10 gap-1.5 font-display pointer-coarse:h-11">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Submissions
        </Button>
        <Button variant="primary" onClick={() => window.print()} disabled={!run} className="h-10 gap-1.5 font-display pointer-coarse:h-11">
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
