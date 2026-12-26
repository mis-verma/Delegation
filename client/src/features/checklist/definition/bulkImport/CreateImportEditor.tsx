import { memo, useState, type ReactNode } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import { Button, Collapse, DatePicker, PeoplePicker, SmoothRows, SmoothShow, ToggleChip } from '../../../../components';
import { ImportCheck, ImportIssue } from '../../../../components/importDialog';
import { SelectDropdown } from '../../../../components/dropdown/SelectDropdown';
import { cn } from '@/lib/utils';
import type { ChecklistRecurrence } from '../../../../api/checklistDefinitions';
import { useDepartmentsQuery } from '../../hook';
import { RECURRENCE_LABEL } from '../../recurrenceRegistry';
import { SelectedPeopleChips } from '../form/SelectedPeopleChips';
import { AuditFields } from '../builder/AuditFields';
import { listIdsOf, listItems } from '../builder/auditLists';
import { peopleCount, splitByVisible } from '../builder/peopleSplit';
import { useStorePeople } from '../builder/useStorePeople';
import { staysOpenHint } from '../builder/dueWindow';
import { SettingSwitch } from '../builder/SettingRow';
import { DayWindowFields } from '../builder/DayWindowFields';
import { AnswerTypeSelect, ItemOptionsField, ProofSelect } from './AnswerTypeControls';
import { TimeFields } from './TimeFields';
import { NEEDS_OPTIONS } from './answerTypes';
import {
  SUPPORTED_RECURRENCES, dayWindowOf, groupChecks, groupProblems, hasOwnTimes, isDated, isTimed, offersStaysOpen, plural, toDayKey, toggleIds,
  type EditableGroup, type EditableItem,
} from './createImportModel';
import type { ReviewActions } from './reviewActions';

type Named = { id: string; name: string };

const RECURRENCE_OPTIONS = SUPPORTED_RECURRENCES.map((r) => ({ value: r, label: RECURRENCE_LABEL[r] }));
type Kind = 'CHECKLIST' | 'AUDIT';
const KIND_OPTIONS: { value: Kind; label: string }[] = [{ value: 'CHECKLIST', label: 'Checklist' }, { value: 'AUDIT', label: 'Audit' }];
const UNPICKED_RECURRENCE = { value: '' as const, label: 'Pick one' };

export const ISSUES_ID = 'import-issues';

const Field = ({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) => (
  <div role="group" aria-label={label} className={cn('flex min-w-0 flex-col gap-1.5', className)}>
    <span className="flex flex-wrap items-baseline justify-between gap-x-2">
      <span className="t-label">{label}</span>
      {hint && <span className="t-meta text-text-muted">{hint}</span>}
    </span>
    {children}
  </div>
);

/** What must be fixed, then what is worth a look, with the one button that settles each. */
const Issues = ({ group, actions }: { group: EditableGroup; actions: ReviewActions }) => {
  const problems = groupProblems(group);
  const checks = groupChecks(group);
  return (
    <SmoothShow show={!group.excluded && problems.length + checks.length > 0} className="-mb-4">
      <div
        id={ISSUES_ID}
        tabIndex={-1}
        className={cn('mb-4 flex flex-col gap-2 rounded-lg border p-3 outline-none transition-colors duration-200 sm:flex-row sm:items-center sm:justify-between', problems.length ? 'border-danger/40' : 'border-late/40')}
      >
        <ul className="flex min-w-0 flex-col gap-1">
          {problems.map((p) => <li key={p}><ImportIssue tone="fix">{p}</ImportIssue></li>)}
          {checks.map((c) => <li key={c}><ImportIssue tone="check">{c}</ImportIssue></li>)}
        </ul>
        <div className="flex shrink-0 flex-wrap gap-2 empty:hidden">
          {group.unread.length > 0 && <Button variant="outline" size="sm" className="pointer-coarse:h-11" onClick={() => actions.updateGroup(group.key, { unread: [] })}>Leave it empty</Button>}
          {/* A failed try has nothing to agree with; any edit clears it. */}
          {checks.length > (group.failure ? 1 : 0) && <Button variant="outline" size="sm" className="pointer-coarse:h-11" onClick={() => actions.acceptChecks(group.key)}>Looks right</Button>}
        </div>
      </div>
    </SmoothShow>
  );
};

const StoreChips = ({ picked, stores, onChange }: { picked: readonly string[]; stores: readonly Named[]; onChange: (ids: string[]) => void }) => (
  <div className="flex flex-wrap gap-2">
    {stores.map((s) => {
      const active = picked.includes(s.id);
      return (
        <ToggleChip key={s.id} on={active} onClick={() => onChange(active ? picked.filter((id) => id !== s.id) : [...picked, s.id])}>
          {s.name}
        </ToggleChip>
      );
    })}
  </div>
);

const Schedule = ({ group, update }: { group: EditableGroup; update: (patch: Partial<EditableGroup>) => void }) => {
  // Setting any of these settles what the sheet's own cells got wrong.
  const set = (patch: Partial<EditableGroup>) => update({ ...patch, unread: [], timeConflict: false });
  const emptyTime = hasOwnTimes(group) ? undefined : 'Set later';
  return (
    <>
      <SmoothShow show={offersStaysOpen(group)} className="-my-3">
        <SettingSwitch
          id={`${group.key}-stays-open`}
          label="Stays open until done"
          hint={staysOpenHint(group.recurrence || 'WEEKLY', group.staysOpen)}
          checked={group.staysOpen}
          onChange={(staysOpen) => set({ staysOpen })}
        />
      </SmoothShow>
      <SmoothShow show={isDated(group)} className="-mt-4">
        <div className="grid grid-cols-2 items-end gap-3 pt-4 sm:grid-cols-3">
          <Field label={isTimed(group) ? 'Due date' : 'First due'} className="col-span-2 sm:col-span-1">
            <DatePicker
              value={group.dueDate ? new Date(`${group.dueDate}T00:00`) : null}
              onChange={(d) => set({ dueDate: toDayKey(d) || null })}
              placeholder="Set later"
            />
          </Field>
          {!isTimed(group) && (
            <DayWindowFields
              idPrefix={group.key}
              {...dayWindowOf(group)}
              onEarlyDaysChange={(earlyDays) => set({ earlyDays })}
              onLateDaysChange={(lateDays) => set({ lateDays })}
            />
          )}
        </div>
      </SmoothShow>
      {isTimed(group) && <TimeFields times={group} onChange={set} emptyOpens={emptyTime} emptyCloses={emptyTime} />}
    </>
  );
};

/** A team check's setup, closed to one line so a long sheet stays short. Opens by itself while something is missing. */
const AuditPanel = ({ item, groupKey, storeIds, actions }: { item: EditableItem; groupKey: string; storeIds: string[]; actions: ReviewActions }) => {
  const { audit } = item;
  const { storePersonIds } = useStorePeople(storeIds);
  const elsewhere = splitByVisible(audit.auditUserIds, storePersonIds).hidden.length;
  const count = new Set(listIdsOf(audit).flatMap((id) => listItems(audit, id))).size;
  const [open, setOpen] = useState(() => audit.auditUserIds.length === 0 || count === 0);
  const bodyId = `audit-${item.id}`;
  return (
    <div className="flex min-w-0 flex-col px-3 sm:pl-12">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex min-h-9 cursor-pointer items-center gap-1.5 self-start rounded-lg text-left max-sm:ml-10 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11"
      >
        {peopleCount(audit.auditUserIds.length)} to check, {plural(count, 'item')} to tick
        {elsewhere > 0 && <span className="text-warning">· {elsewhere} not in these stores</span>}
        <ChevronDown className={cn('size-4 shrink-0 transition-transform duration-150', open && 'rotate-180')} aria-hidden />
      </button>
      <Collapse id={bodyId} open={open}>
        <div className="pb-2 pt-1">
          <AuditFields id={item.id} setup={audit} onChange={(patch) => actions.setAudit(groupKey, item.id, patch)} storeIds={storeIds} validPersonIds={storePersonIds} />
        </div>
      </Collapse>
    </div>
  );
};

/** One question: tick, text, answer type and delete on a fixed grid. Phones put the type under the text. */
const QuestionRow = memo(({ item, groupKey, storeIds, picked, actions, onPick }: {
  item: EditableItem; groupKey: string; storeIds: string[]; picked: boolean; actions: ReviewActions; onPick: (id: string, on: boolean) => void;
}) => (
  <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-start py-1.5 sm:grid-cols-[2.5rem_minmax(0,1fr)_12rem_2.5rem] sm:gap-x-1">
    <label className="flex h-11 cursor-pointer items-center justify-center sm:h-10">
      <ImportCheck checked={picked} onChange={(on) => onPick(item.id, on)} label={`Select: ${item.label}`} />
    </label>
    <div className="flex min-w-0 flex-col gap-1">
      <textarea
        value={item.label}
        onChange={(e) => actions.setLabel(groupKey, item.id, e.target.value.replace(/\n/g, ' '))}
        rows={item.label.length > 34 ? 2 : 1}
        aria-label="Question"
        aria-invalid={!item.label.trim() || undefined}
        className="field-sizing-content min-h-11 w-full resize-none rounded-lg bg-transparent px-2 py-2.5 text-base font-display font-semibold leading-snug text-text outline-none transition-colors duration-150 hover:bg-surface-hover/60 focus-visible:bg-surface-hover/60 aria-invalid:bg-danger/8 sm:min-h-10 sm:py-2 sm:text-sm"
      />
      {item.conflict && <ImportIssue tone="check">Rows differ, first one used</ImportIssue>}
    </div>
    <AnswerTypeSelect
      value={item.answer}
      onChange={(next) => actions.setAnswer(next, { itemIds: new Set([item.id]) })}
      label={`Answer type for ${item.label}`}
      className="max-sm:col-start-2 max-sm:row-start-2"
    />
    <button
      type="button"
      onClick={() => actions.removeItem(groupKey, item.id)}
      aria-label={`Remove: ${item.label}`}
      className="flex size-11 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:bg-danger/10 hover:text-danger focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed max-sm:col-start-3 max-sm:row-start-1 sm:size-10"
    >
      <Trash2 size={16} aria-hidden />
    </button>
    <SmoothShow show={NEEDS_OPTIONS.has(item.answer)} className="col-start-2 px-2 sm:col-span-2">
      <ItemOptionsField
        value={item.optionsText}
        onChange={(text) => actions.setOptions(groupKey, item.id, text)}
        label={`Options for ${item.label}`}
        className="pt-2"
      />
    </SmoothShow>
    <SmoothShow show={item.answer === 'AUDIT'} className="col-span-full">
      <AuditPanel item={item} groupKey={groupKey} storeIds={storeIds} actions={actions} />
    </SmoothShow>
  </div>
));
QuestionRow.displayName = 'QuestionRow';

const Questions = ({ group, actions }: { group: EditableGroup; actions: ReviewActions }) => {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const [pick] = useState(() => (id: string, on: boolean) => setPicked((prev) => toggleIds(prev, [id], on)));
  const ids = group.items.map((i) => i.id);
  const chosen = ids.filter((id) => picked.has(id));
  const allPicked = ids.length > 0 && chosen.length === ids.length;
  // With nothing ticked the two pickers change every question here.
  const scope = chosen.length ? { itemIds: new Set(chosen) } : { groupKey: group.key };
  const target = chosen.length ? `${chosen.length} ticked` : `all ${ids.length}`;

  return (
    <section aria-label="Questions" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="t-label">Questions · {ids.length}</span>
        <Button variant="ghost" size="sm" disabled={!ids.length} onClick={() => setPicked(new Set(allPicked ? [] : ids))} className="pointer-coarse:h-11">
          {allPicked ? 'Untick all' : 'Tick all'}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <AnswerTypeSelect onChange={(next) => actions.setAnswer(next, scope)} label={`Answer type for ${target}`} placeholder={`Type · ${target}`} disabled={!ids.length} />
        <ProofSelect onChange={(on) => actions.setProof(on, scope)} label={`Photo and remark for ${target}`} placeholder={`Photo · ${target}`} disabled={!ids.length} />
      </div>
      <SmoothRows items={group.items} rowKey={(item) => item.id} className="flex flex-col divide-y divide-border/60 rounded-xl border border-border">
        {(item) => (
          <QuestionRow item={item} groupKey={group.key} storeIds={group.storeIds} picked={picked.has(item.id)} actions={actions} onPick={pick} />
        )}
      </SmoothRows>
    </section>
  );
};

interface CreateImportEditorProps {
  group: EditableGroup;
  stores: readonly Named[];
  actions: ReviewActions;
}

/** One checklist from the sheet, with everything about it that can be changed before it is created. */
export const CreateImportEditor = ({ group, stores, actions }: CreateImportEditorProps) => {
  const update = (patch: Partial<EditableGroup>) => actions.updateGroup(group.key, patch);
  const { data: departments = [] } = useDepartmentsQuery();

  return (
    <fieldset disabled={group.excluded} aria-label={group.name || 'Untitled checklist'} className={cn('flex min-w-0 flex-col gap-4 transition-opacity duration-150', group.excluded && 'opacity-50')}>
      <Issues group={group} actions={actions} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
        <Field label="Checklist name" className="max-sm:col-span-2">
          <input
            value={group.name}
            onChange={(e) => update({ name: e.target.value })}
            aria-label="Checklist name"
            aria-invalid={!group.name.trim() || undefined}
            className="field-box min-w-0"
          />
        </Field>
        <Field label="Kind">
          <SelectDropdown<Kind>
            value={group.isAudit ? 'AUDIT' : 'CHECKLIST'}
            onChange={(kind) => update({ isAudit: kind === 'AUDIT' })}
            aria-label="Checklist or audit"
            options={KIND_OPTIONS}
          />
        </Field>
        <Field label="How often">
          <SelectDropdown<ChecklistRecurrence | ''>
            value={group.recurrence}
            onChange={(recurrence) => update({ recurrence })}
            aria-label="How often it runs"
            options={group.recurrence ? RECURRENCE_OPTIONS : [UNPICKED_RECURRENCE, ...RECURRENCE_OPTIONS]}
          />
        </Field>
      </div>

      <Schedule group={group} update={update} />

      <Field label="Stores">
        <StoreChips picked={group.storeIds} stores={stores} onChange={(storeIds) => update({ storeIds })} />
      </Field>

      <Field label="People">
        <PeoplePicker title="People" storeIds={group.storeIds} departments={departments} selected={group.personIds} onChange={(personIds) => update({ personIds })} />
        <SelectedPeopleChips ids={group.personIds} label="People" onRemove={(id) => update({ personIds: group.personIds.filter((x) => x !== id) })} />
      </Field>

      <Questions group={group} actions={actions} />
    </fieldset>
  );
};
