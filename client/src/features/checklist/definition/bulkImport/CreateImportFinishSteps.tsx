import type { ReactNode } from 'react';
import { DatePicker, InlineError } from '../../../../components';
import { ImportCard, ImportResult } from '../../../../components/importDialog';
import { RadioCards, type RadioCardOption } from '../../../../components/radioCards';
import type { CreateImportSummary } from '../../../../api/checklistCreateImport';
import { TimeFields } from './TimeFields';
import { STEP_SCROLL } from './sheetSteps';
import { describeGroup, plural, shortList, toDayKey, usesBatchTimes, usesStartDate, type EditableGroup, type ResponseMode, type ScheduleState } from './createImportModel';

const RESPONSE_MODES: readonly RadioCardOption<ResponseMode>[] = [
  { value: 'SHARED', label: 'Together', description: 'Everyone fills the same list' },
  { value: 'PER_USER', label: 'One per person', description: 'Each person gets a copy' },
  { value: 'PER_DEPARTMENT', label: 'One per department', description: 'Each department gets a copy' },
];

interface ScheduleStepProps {
  groups: readonly EditableGroup[];
  stores: readonly { id: string; name: string }[];
  schedule: ScheduleState;
  onChange: (patch: Partial<ScheduleState>) => void;
  error: string | null;
}

const Setting = ({ title, forGroups, total, children }: { title: string; forGroups?: readonly EditableGroup[]; total: number; children: ReactNode }) => (
  <div role="group" aria-label={title} className="flex flex-col gap-1.5">
    <span className="t-label">{title}</span>
    {forGroups && forGroups.length < total && <p className="t-meta text-text-muted">For {shortList(forGroups.map((g) => g.name))}</p>}
    {children}
  </div>
);

/** Asks only for what the sheet left empty, beside every checklist exactly as it will be created. */
export const CreateImportScheduleStep = ({ groups, stores, schedule, onChange, error }: ScheduleStepProps) => {
  const needStart = groups.filter(usesStartDate);
  const needTimes = groups.filter(usesBatchTimes);
  return (
    <div className={STEP_SCROLL}>
      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
        {error && <div className="lg:col-span-2"><InlineError message={error} /></div>}
        <ImportCard id="import-settings" title="Settings">
          <div className="flex flex-col gap-4">
            {needStart.length > 0 && (
              <Setting title="Start date" forGroups={needStart} total={groups.length}>
                <DatePicker
                  value={schedule.startDate ? new Date(`${schedule.startDate}T00:00`) : null}
                  onChange={(d) => onChange({ startDate: toDayKey(d) })}
                  placeholder="Today"
                />
              </Setting>
            )}
            {needTimes.length > 0 && (
              <Setting title="Opening times" forGroups={needTimes} total={groups.length}>
                <TimeFields times={schedule} onChange={onChange} />
              </Setting>
            )}
            <Setting title="How people fill it" total={groups.length}>
              <RadioCards label="How people fill it" options={RESPONSE_MODES} value={schedule.responseMode} onChange={(responseMode) => onChange({ responseMode })} className="grid-cols-1 @[34rem]:grid-cols-3" />
            </Setting>
          </div>
        </ImportCard>
        <ImportCard id="import-preview" title={`${plural(groups.length, 'checklist')} to create`}>
          <ul className="flex flex-col divide-y divide-border/60">
            {groups.map((g) => {
              const { when, where } = describeGroup(g, stores, schedule);
              return (
                <li key={g.key} className="flex flex-col gap-0.5 py-2 first:pt-0 last:pb-0">
                  <span className="t-card font-display font-semibold leading-snug text-text">{g.name}</span>
                  <span className="t-meta text-text-secondary">{when}</span>
                  <span className="t-meta text-text-muted">{where}</span>
                </li>
              );
            })}
          </ul>
        </ImportCard>
      </div>
    </div>
  );
};

export const CreateImportDoneStep = ({ summary }: { summary: CreateImportSummary }) => (
  <div className={STEP_SCROLL}>
    <ImportResult
      created={summary.created}
      title={summary.created ? `${plural(summary.created, 'checklist')} created` : 'Nothing was created'}
      detail={summary.created ? 'They are on the Recurring Checklists page now.' : undefined}
      failed={summary.failed.map((f) => ({ key: f.index, label: f.name, message: f.message }))}
    />
  </div>
);
