import { memo, useCallback, useId, useState } from 'react';
import { AlertCircle, ChevronDown, Trash2 } from 'lucide-react';
import { Button, DatePicker, Input } from '../../../../components';
import { UserMultiSelect } from '../../../../components/userMultiSelect';
import { SelectDropdown } from '../../../../components/dropdown/SelectDropdown';
import { PANEL_CLASS } from '../../../../components/entityCard';
import { cn } from '@/lib/utils';
import { RECURRENCE_LABEL } from '../../recurrenceRegistry';
import type { AnswerMode } from '../../../../api/checklistCreateImport';
import type { ChecklistRecurrence } from '../../../../api/checklistDefinitions';
import { AnswerTypeSelect, ItemOptionsField, ProofSelect } from './AnswerTypeControls';
import { TimeFields } from './TimeFields';
import { NEEDS_OPTIONS } from './answerTypes';
import { DEFAULT_EARLY_DAYS, DEFAULT_LATE_DAYS, MAX_EARLY_LATE_DAYS, clampDays } from '../builder/dueWindow';
import {
  SUPPORTED_RECURRENCES, dueDayLabel, groupProblem, hasOwnTimes, isDated, isTimed, plural, timeWindowLabel, toDayKey,
  type AnswerScope, type EditableGroup, type EditableItem,
} from './createImportModel';

export interface ReviewActions {
  updateGroup: (key: string, patch: Partial<EditableGroup>) => void;
  setAnswer: (answer: AnswerMode, scope: AnswerScope) => void;
  setProof: (on: boolean, scope: AnswerScope) => void;
  setOptions: (key: string, id: string, text: string) => void;
  removeItem: (key: string, id: string) => void;
  toggle: (ids: readonly string[], on: boolean) => void;
}

interface ReviewStepProps {
  groups: EditableGroup[];
  rowCount: number;
  warnings: string[];
  selected: ReadonlySet<string>;
  stores: readonly { id: string; name: string }[];
  actions: ReviewActions;
}

const RECURRENCE_OPTIONS = [
  { value: '' as const, label: 'How often?' },
  ...SUPPORTED_RECURRENCES.map((r) => ({ value: r, label: RECURRENCE_LABEL[r] })),
];

const FIELD_LABEL = 't-label';

// One question: tick, label, type and delete on a fixed grid so every row lines up.
// Phones put the type picker under the label; options always sit under both.
const QuestionRow = ({ item, groupKey, picked, disabled, actions }: {
  item: EditableItem; groupKey: string; picked: boolean; disabled: boolean; actions: ReviewActions;
}) => (
  <li className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-x-1 gap-y-1.5 py-2 pr-1 sm:grid-cols-[2.25rem_minmax(0,1fr)_9rem_2.25rem] sm:gap-x-2">
    <label className="col-start-1 row-start-1 flex size-11 cursor-pointer items-center justify-center sm:size-9">
      <input
        type="checkbox"
        checked={picked}
        onChange={() => actions.toggle([item.id], !picked)}
        disabled={disabled}
        aria-label={`Select: ${item.label}`}
        className="size-4 cursor-pointer accent-primary-600 disabled:cursor-not-allowed"
      />
    </label>
    <div className="col-start-2 row-start-1 flex min-w-0 flex-col">
      <span className="text-sm leading-snug text-text">{item.label}</span>
      {item.conflict && <span className="t-meta text-warning">Rows differ, first one used</span>}
    </div>
    <AnswerTypeSelect
      value={item.answer}
      onChange={(next) => actions.setAnswer(next, { itemIds: new Set([item.id]) })}
      label={`Type for ${item.label}`}
      disabled={disabled}
      className="col-span-2 col-start-2 row-start-2 sm:col-span-1 sm:col-start-3 sm:row-start-1"
    />
    <button
      type="button"
      onClick={() => actions.removeItem(groupKey, item.id)}
      aria-label={`Remove: ${item.label}`}
      disabled={disabled}
      className="col-start-3 row-start-1 flex size-11 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:bg-danger/10 hover:text-danger focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-40 sm:col-start-4 sm:size-9"
    >
      <Trash2 size={14} aria-hidden />
    </button>
    {NEEDS_OPTIONS.has(item.answer) && (
      <ItemOptionsField
        value={item.optionsText}
        onChange={(text) => actions.setOptions(groupKey, item.id, text)}
        label={`Options for ${item.label}`}
        disabled={disabled}
        className="col-span-2 col-start-2 row-start-3 sm:row-start-2"
      />
    )}
  </li>
);

const StoreChips = ({ group, stores, onChange }: {
  group: EditableGroup; stores: readonly { id: string; name: string }[]; onChange: (ids: string[]) => void;
}) => (
  <div className="flex flex-wrap gap-1.5">
    {stores.map((s) => {
      const active = group.storeIds.includes(s.id);
      return (
        <button
          key={s.id}
          type="button"
          disabled={group.excluded}
          aria-pressed={active}
          onClick={() => onChange(active ? group.storeIds.filter((id) => id !== s.id) : [...group.storeIds, s.id])}
          className={cn(
            'inline-flex h-8 cursor-pointer items-center rounded-full border px-3 t-meta font-display font-semibold outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11',
            active ? 'border-primary-500/60 bg-primary-500/10 text-primary-700 dark:text-primary-300' : 'border-border bg-surface text-text-secondary hover:border-border-hover',
          )}
        >
          {s.name}
        </button>
      );
    })}
  </div>
);

const DAY_INPUT = 'tabular-nums';

// The due date, and for weekly and longer the early and late days, as the sheet gave them. One-time checklists have only the date.
const DueFields = ({ group, update }: { group: EditableGroup; update: (patch: Partial<EditableGroup>) => void }) => (
  <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(0,13rem)_10rem_10rem]">
    <div className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
      <span className={FIELD_LABEL}>{isTimed(group) ? 'Due date' : 'First due'}</span>
      <DatePicker
        value={group.dueDate ? new Date(`${group.dueDate}T00:00`) : null}
        onChange={(d) => update({ dueDate: toDayKey(d) || null })}
        placeholder="Start date"
        disabled={group.excluded}
      />
    </div>
    {!isTimed(group) && (
      <>
        <Input
          id={`${group.key}-early`}
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_EARLY_LATE_DAYS}
          label="Shows early (days)"
          className={DAY_INPUT}
          value={group.earlyDays ?? DEFAULT_EARLY_DAYS}
          disabled={group.excluded}
          onChange={(e) => update({ earlyDays: clampDays(e.target.value) })}
        />
        <Input
          id={`${group.key}-late`}
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_EARLY_LATE_DAYS}
          label="Can finish late (days)"
          className={DAY_INPUT}
          value={group.lateDays ?? DEFAULT_LATE_DAYS}
          disabled={group.excluded}
          onChange={(e) => update({ lateDays: clampDays(e.target.value) })}
        />
      </>
    )}
  </div>
);

const CHIP = 'inline-flex items-center rounded-full px-2 py-0.5 t-meta font-display font-semibold';

const peopleText = (n: number) => (n === 0 ? 'No one yet' : n === 1 ? '1 person' : `${n} people`);

// What a collapsed checklist shows: how often, how much, when, where and who, one chip each.
const summaryChips = (group: EditableGroup, stores: readonly { id: string; name: string }[], problem: string | null) => {
  const storeNames = group.storeIds.map((id) => stores.find((s) => s.id === id)?.name).filter(Boolean) as string[];
  const windowed = isDated(group) && !isTimed(group);
  return [
    { key: 'skip', show: group.excluded, text: 'Skipped', tone: 'bg-surface-hover text-text-muted' },
    { key: 'problem', show: !!problem, text: problem ?? '', tone: 'bg-alert text-white' },
    { key: 'rec', show: true, text: group.recurrence ? RECURRENCE_LABEL[group.recurrence] : 'How often?', tone: 'bg-primary-500/10 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300' },
    { key: 'items', show: true, text: plural(group.items.length, 'question'), tone: 'bg-surface-hover text-text-secondary' },
    { key: 'time', show: isTimed(group), text: timeWindowLabel(group), tone: 'bg-surface-hover text-text-secondary' },
    { key: 'due', show: isDated(group), text: group.dueDate ? `Due ${dueDayLabel(group.dueDate)}` : 'Due from start date', tone: 'bg-surface-hover text-text-secondary' },
    { key: 'tat', show: windowed, text: `${group.earlyDays ?? DEFAULT_EARLY_DAYS}d early · ${group.lateDays ?? DEFAULT_LATE_DAYS}d late`, tone: 'bg-surface-hover text-text-secondary' },
    { key: 'store', show: storeNames.length > 0, text: storeNames.length > 2 ? `${storeNames.slice(0, 2).join(', ')} +${storeNames.length - 2}` : storeNames.join(', '), tone: 'bg-surface-hover text-text-secondary' },
    { key: 'people', show: true, text: peopleText(group.personIds.length), tone: group.personIds.length ? 'bg-surface-hover text-text-secondary' : 'bg-warning/10 text-warning' },
  ].filter((c) => c.show);
};

const GroupCard = memo(({ group, selected, stores, actions, open, onToggle }: {
  group: EditableGroup; selected: ReadonlySet<string>; stores: readonly { id: string; name: string }[]; actions: ReviewActions;
  open: boolean; onToggle: (key: string) => void;
}) => {
  const problem = group.excluded ? null : groupProblem(group);
  const ids = group.items.map((i) => i.id);
  const allPicked = ids.length > 0 && ids.every((id) => selected.has(id));
  const update = (patch: Partial<EditableGroup>) => actions.updateGroup(group.key, patch);
  const bodyId = useId();
  const notes = [
    { show: group.timeConflict, text: 'Its rows give different times or dates. The first one is used.' },
    { show: group.notFound.length > 0, text: `Not found, so left out: ${group.notFound.join(', ')}` },
  ].filter((n) => n.show).map((n) => n.text);
  const setSchedule = (patch: Partial<EditableGroup>) => update({ ...patch, unread: [], timeConflict: false });

  return (
    <article className={cn(PANEL_CLASS, 'flex flex-col gap-3 p-2 sm:p-3', problem && 'border-warning/40')}>
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={() => onToggle(group.key)}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-2 rounded-lg p-1 text-left outline-none transition-colors duration-150 hover:bg-surface-hover/60 focus-visible:ring-2 focus-visible:ring-primary-500/40"
        >
          <ChevronDown size={16} aria-hidden className={cn('mt-0.5 shrink-0 text-text-muted transition-transform duration-150 ease-out', !open && '-rotate-90')} />
          <span className={cn('flex min-w-0 flex-col gap-1.5', group.excluded && 'opacity-60')}>
            <span className="t-card font-display font-bold leading-snug text-text line-clamp-2">{group.name || 'Untitled checklist'}</span>
            <span className="flex flex-wrap items-center gap-1.5">
              {summaryChips(group, stores, problem).map((c) => <span key={c.key} className={cn(CHIP, c.tone)}>{c.text}</span>)}
            </span>
          </span>
        </button>
        <Button variant="ghost" size="sm" className="h-10 shrink-0 pointer-coarse:h-11" onClick={() => update({ excluded: !group.excluded })}>
          {group.excluded ? 'Include' : 'Skip'}
        </Button>
      </div>

      {open && (
        <div id={bodyId} className={cn('flex flex-col gap-3 border-t border-border/60 px-1 pt-3', group.excluded && 'opacity-50')}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
            <input
              value={group.name}
              onChange={(e) => update({ name: e.target.value })}
              disabled={group.excluded}
              placeholder="Checklist name"
              aria-label="Checklist name"
              className="field-box min-w-0 font-semibold"
            />
            <div>
              <SelectDropdown<ChecklistRecurrence | ''>
                value={group.recurrence}
                onChange={(v) => update({ recurrence: v })}
                disabled={group.excluded}
                aria-label={`How often ${group.name || 'this checklist'} runs`}
                options={RECURRENCE_OPTIONS}
                contentClassName="min-w-40"
              />
            </div>
          </div>

          {notes.length > 0 && (
            <ul className="flex flex-col gap-1 t-meta font-semibold text-warning">
              {notes.map((n) => <li key={n}>{n}</li>)}
            </ul>
          )}

          {group.unread.length > 0 && (
            <div className="flex flex-col gap-2 rounded-lg border border-warning/40 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-1.5 text-sm font-medium text-warning">
                <span className="flex h-lh shrink-0 items-center"><AlertCircle size={16} aria-hidden /></span>
                <span className="min-w-0">Couldn't read {group.unread.join(', ')}. Set it below, or leave it out.</span>
              </p>
              <Button variant="outline" size="sm" className="shrink-0 pointer-coarse:h-11" disabled={group.excluded} onClick={() => update({ unread: [] })}>Leave it out</Button>
            </div>
          )}

          {isTimed(group) && <TimeFields times={group} onChange={setSchedule} emptyOpens={hasOwnTimes(group) ? undefined : 'Set next'} emptyCloses={hasOwnTimes(group) ? undefined : 'Set next'} disabled={group.excluded} />}
          {isDated(group) && <DueFields group={group} update={setSchedule} />}

          <section className="flex flex-col gap-1.5" aria-label={`Questions in ${group.name || 'this checklist'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={FIELD_LABEL}>Questions · {group.items.length}</span>
              <div className="grid w-full grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 sm:flex sm:w-auto">
                <Button variant="ghost" size="sm" disabled={group.excluded || ids.length === 0} onClick={() => actions.toggle(ids, !allPicked)} className="pointer-coarse:h-11">
                  {allPicked ? 'Clear' : 'Select all'}
                </Button>
                <AnswerTypeSelect
                  onChange={(next) => actions.setAnswer(next, { groupKey: group.key })}
                  label={`Type for every question in ${group.name || 'this checklist'}`}
                  placeholder="Type…"
                  disabled={group.excluded}
                  className="sm:w-32"
                />
                <ProofSelect
                  onChange={(on) => actions.setProof(on, { groupKey: group.key })}
                  label={`Photo and remark for every question in ${group.name || 'this checklist'}`}
                  disabled={group.excluded}
                  className="sm:w-32"
                />
              </div>
            </div>
            <ul className="flex flex-col divide-y divide-border/60 rounded-lg border border-border/60">
              {group.items.map((item) => (
                <QuestionRow key={item.id} item={item} groupKey={group.key} picked={selected.has(item.id)} disabled={group.excluded} actions={actions} />
              ))}
            </ul>
          </section>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className={FIELD_LABEL}>Stores</span>
              <StoreChips group={group} stores={stores} onChange={(storeIds) => update({ storeIds })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className={FIELD_LABEL}>People</span>
              <UserMultiSelect
                storeIds={group.storeIds}
                selected={group.personIds}
                onChange={(personIds) => update({ personIds })}
                all={group.storeIds.length === 0}
                emptyHint="Pick a store first."
              />
            </div>
          </div>
        </div>
      )}
    </article>
  );
});
GroupCard.displayName = 'GroupCard';

// Type and Proof, each for every question or only the ticked ones, on one aligned grid.
const BulkGrid = ({ selected, actions }: { selected: ReadonlySet<string>; actions: ReviewActions }) => {
  const selectedCount = selected.size;
  const scopes = [
    { key: 'all', head: 'All', scope: {}, disabled: false },
    { key: 'picked', head: `Selected (${selectedCount})`, scope: { itemIds: selected }, disabled: selectedCount === 0 },
  ] as const;
  return (
    <div className="grid grid-cols-[3.25rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 sm:grid-cols-[3.25rem_9rem_9rem]">
      <span />
      {scopes.map((s) => <span key={s.key} className={cn(FIELD_LABEL, 'truncate')}>{s.head}</span>)}
      <span className={FIELD_LABEL}>Type</span>
      {scopes.map((s) => (
        <AnswerTypeSelect key={s.key} onChange={(next) => actions.setAnswer(next, s.scope)} label={`Type for ${s.head.toLowerCase()} questions`} placeholder="Set…" disabled={s.disabled} />
      ))}
      <span className={FIELD_LABEL}>Proof</span>
      {scopes.map((s) => (
        <ProofSelect key={s.key} onChange={(on) => actions.setProof(on, s.scope)} label={`Photo and remark for ${s.head.toLowerCase()} questions`} placeholder="Set…" disabled={s.disabled} />
      ))}
    </div>
  );
};

// A few checklists open in full; a long import starts folded so it reads as a list, with the ones that need a fix open.
const FOLD_FROM = 4;

export const CreateImportReviewStep = ({ groups, rowCount, warnings, selected, stores, actions }: ReviewStepProps) => {
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(
    () => new Set(groups.filter((g) => groups.length < FOLD_FROM || groupProblem(g)).map((g) => g.key)),
  );
  const allOpen = groups.length > 0 && groups.every((g) => openKeys.has(g.key));
  const needsLook = groups.filter((g) => !g.excluded && groupProblem(g)).length;
  const toggle = useCallback((key: string) => setOpenKeys((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  }), []);
  const setAll = (open: boolean) => setOpenKeys(open ? new Set(groups.map((g) => g.key)) : new Set());

  return (
    <div className="flex flex-col gap-3">
      {warnings.length > 0 && (
        <ul className="flex flex-col gap-0.5 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 t-meta text-warning">
          {warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col items-start gap-1.5">
          <p className="t-meta text-text-secondary">
            {plural(rowCount, 'row')} → <span className="font-semibold text-text">{plural(groups.length, 'checklist')}</span>
            {needsLook > 0 && <span className="font-semibold text-warning"> · {needsLook} to fix</span>}
          </p>
          <Button variant="outline" size="sm" className="pointer-coarse:h-11" onClick={() => setAll(!allOpen)}>
            <ChevronDown size={16} aria-hidden className={cn('transition-transform duration-150 ease-out', allOpen && 'rotate-180')} />
            {allOpen ? 'Collapse all' : 'Expand all'}
          </Button>
        </div>
        <BulkGrid selected={selected} actions={actions} />
      </div>

      <div className="flex flex-col gap-2">
        {groups.map((g) => (
          <GroupCard key={g.key} group={g} selected={selected} stores={stores} actions={actions} open={openKeys.has(g.key)} onToggle={toggle} />
        ))}
      </div>
    </div>
  );
};
