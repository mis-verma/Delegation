import { useContext, useId, type ReactNode } from 'react';
import { CheckCircle2, CircleDashed, CircleDot, MinusCircle, ShieldAlert, ShieldCheck, UserRound, XCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import { AuditRunContext } from '../../checklist/instance/itemNumber';
import { photoTimeText } from '../../checklist/instance/answerTimes';
import { ItemMark } from '../../checklist/instance/ItemMark';
import { markStateOf } from '../../checklist/pointsScore';
import { answerTextFor } from '../../checklist/questionTypes/model';
import { PeopleChecked } from './PeopleChecked';
import { PhotoStrip } from './PhotoStrip';
import { isPhoto } from './reportPhotos';
import { ReportBadge, type BadgeTone } from './ReportBadge';
import { BLOCK, SECTION_TITLE } from './reportClasses';
import { formatDateTime } from './submissionFormat';
import { itemOutcome, outcomeLabel, type ItemOutcome, type ReportSection } from './submissionReport';

const OUTCOME_LOOK: Record<ItemOutcome, { tone: BadgeTone; icon: LucideIcon }> = {
  compliant: { tone: 'good', icon: CheckCircle2 },
  not_compliant: { tone: 'bad', icon: XCircle },
  na: { tone: 'muted', icon: MinusCircle },
  waived: { tone: 'info', icon: ShieldCheck },
  answered: { tone: 'plain', icon: CircleDot },
  open: { tone: 'plain', icon: CircleDashed },
};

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

const QuestionRow = ({ item, number }: { item: ChecklistInstanceItem; number: number }) => {
  const audit = useContext(AuditRunContext);
  const outcome = itemOutcome(item, audit);
  const look = OUTCOME_LOOK[outcome];
  const answer = item.isNotApplicable ? null : answerTextFor(item);
  const people = item.submissions.filter((s) => s.isDone || s.images.length > 0);
  const photos = item.images.filter(isPhoto);
  return (
    <li className={cn('flex items-start gap-2 border-b border-border/50 py-2.5 last:border-b-0', people.length === 0 && 'break-inside-avoid')}>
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
        {people.length > 0 && <PeopleChecked people={people} />}
        <PhotoStrip photos={photos} about={item.label} />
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
export const MarksCut = ({ sections }: { sections: ReportSection[] }) => {
  const cut = sections.flatMap((s) => s.items).map((item, i) => ({ item, number: i + 1 })).filter(({ item }) => markStateOf(item) === 'cut');
  const headingId = useId();
  if (cut.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className={BLOCK}>
      <h2 id={headingId} className={SECTION_TITLE}>Marks cut</h2>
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

/** `untitled` leaves the heading out, where the answers sit right under the person who gave them. */
export const Answers = ({ sections, points, untitled = false }: { sections: ReportSection[]; points: boolean; untitled?: boolean }) => {
  const firstNumber = sections.reduce<number[]>((starts, _s, i) => [...starts, i === 0 ? 1 : starts[i - 1] + sections[i - 1].items.length], []);
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className={untitled ? 'sr-only' : SECTION_TITLE}>Answers</h2>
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
