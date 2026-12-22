import { DatePicker, InlineError, TimePicker } from '../../../../components';
import { cn } from '@/lib/utils';
import type { CreateImportSummary } from '../../../../api/checklistCreateImport';
import { plural, toDayKey, type ResponseMode, type ScheduleState } from './createImportModel';

const RESPONSE_MODE_OPTIONS: { value: ResponseMode; label: string; hint: string }[] = [
  { value: 'SHARED', label: 'One run, shared', hint: 'Everyone fills the same list together.' },
  { value: 'PER_USER', label: 'One run per person', hint: 'Each person gets their own copy.' },
  { value: 'PER_DEPARTMENT', label: 'One run per department', hint: 'Each department gets its own copy.' },
];

const TIME_FIELDS: { key: 'opensTime' | 'cutoffTime' | 'lateUntilTime'; label: string; placeholder: string }[] = [
  { key: 'opensTime', label: 'Opens', placeholder: 'Open all day' },
  { key: 'cutoffTime', label: 'Closes', placeholder: 'Open all day' },
  { key: 'lateUntilTime', label: 'Late until', placeholder: 'No late window' },
];

const FIELD_LABEL = 't-label';

interface ScheduleStepProps {
  count: number;
  // Checklists with no due date of their own; the rest keep the date picked in the review.
  startDateCount: number;
  schedule: ScheduleState;
  onChange: (patch: Partial<ScheduleState>) => void;
  error: string | null;
}

export const CreateImportScheduleStep = ({ count, startDateCount, schedule, onChange, error }: ScheduleStepProps) => (
  <div className="flex flex-col gap-4">
    {error && <InlineError message={error} />}

    <p className="t-meta text-text-muted">
      For all {plural(count, 'checklist')}. Sheet times win, and only daily and one-time checklists use times.
    </p>

    {startDateCount > 0 ? (
      <div className="flex flex-col gap-1.5">
        <span className={FIELD_LABEL}>Start date</span>
        <DatePicker
          value={schedule.startDate ? new Date(`${schedule.startDate}T00:00`) : null}
          onChange={(d) => onChange({ startDate: toDayKey(d) })}
          placeholder="Today"
        />
        {startDateCount < count && (
          <span className="t-meta text-text-muted">
            Only for {plural(startDateCount, 'checklist')} with no due date. The other {count - startDateCount} keep the due date from the sheet.
          </span>
        )}
      </div>
    ) : (
      <p className="t-meta text-text-secondary">Every checklist starts on its own due date from the sheet.</p>
    )}

    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {TIME_FIELDS.map((f) => (
        <div key={f.key} className="flex flex-col gap-1.5">
          <span className={FIELD_LABEL}>{f.label}</span>
          <TimePicker label={f.label} value={schedule[f.key]} onChange={(v: string) => onChange({ [f.key]: v })} placeholder={f.placeholder} />
        </div>
      ))}
    </div>

    <div role="radiogroup" aria-label="How it's filled" className="flex flex-col gap-1.5">
      <span className={FIELD_LABEL}>How it's filled</span>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {RESPONSE_MODE_OPTIONS.map((opt) => {
          const active = schedule.responseMode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange({ responseMode: opt.value })}
              className={cn(
                'flex cursor-pointer flex-col gap-0.5 rounded-lg border p-3 text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary-500/40',
                active ? 'border-primary-500/60 bg-primary-500/8' : 'border-border bg-surface hover:border-primary-300',
              )}
            >
              <span className={cn('t-meta font-display font-bold', active ? 'text-primary-700 dark:text-primary-300' : 'text-text')}>{opt.label}</span>
              <span className="t-meta text-text-muted">{opt.hint}</span>
            </button>
          );
        })}
      </div>
    </div>
  </div>
);

const outcomeOf = (s: CreateImportSummary) => {
  if (s.created === 0 && s.failed.length > 0) return { title: 'Nothing was created', tone: 'text-danger' };
  if (s.failed.length > 0) return { title: 'Done, with some failures', tone: 'text-warning' };
  return { title: 'All set', tone: 'text-success' };
};

export const CreateImportDoneStep = ({ summary }: { summary: CreateImportSummary }) => {
  const outcome = outcomeOf(summary);
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
      <p className={cn('t-section font-display font-bold', outcome.tone)}>{outcome.title}</p>
      <p className="t-meta text-text-muted">Created {plural(summary.created, 'checklist')}.</p>
      {summary.failed.length > 0 && (
        <div className="flex w-full max-w-sm flex-col gap-1.5 text-left">
          <p className="t-meta font-display font-semibold text-danger">{plural(summary.failed.length, 'checklist')} failed</p>
          <ul className="flex max-h-32 flex-col gap-1 overflow-y-auto t-meta text-text-muted">
            {summary.failed.map((f, i) => (
              <li key={`${f.name}-${i}`}><span className="font-semibold text-text">{f.name}</span>: {f.message}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
