import { useId, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { dayKey, keyToDate } from '../../lib/dayKey';
import { formatDayMonth } from '../../lib/dateFormat';
import { Collapse } from '../collapse';
import { Combobox } from '../combobox';
import { DatePicker } from '../datePicker';
import { CardMenu } from '../entityCard';
import { SmoothShow } from '../smoothRows';
import { ToggleChip } from '../toggleChip';
import { CountStepper } from '../../features/checklist/definition/builder/CountStepper';
import { PhotoSourceChips } from '../../features/checklist/definition/builder/PhotoRulesPanel';

export type ChecklistItemDraft = {
  id:                 string;
  label:              string;
  assigneeId:         string;
  dueAt:              string;
  requiredImageCount: string;
  maxImageCount:      string;
  requiresLivePhoto:  boolean;
};

// eslint-disable-next-line react-refresh/only-export-components
export const emptyChecklistItemDraft = (): ChecklistItemDraft => ({
  id: crypto.randomUUID(),
  label: '', assigneeId: '', dueAt: '', requiredImageCount: '0', maxImageCount: '', requiresLivePhoto: false,
});

// eslint-disable-next-line react-refresh/only-export-components
export function moveDraftItem<T>(items: T[], index: number, direction: 'up' | 'down'): T[] {
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

interface AssignableUserLike {
  id:        string;
  firstName: string;
  lastName?: string | null;
}

interface ChecklistItemDraftRowProps {
  index:                   number;
  draft:                   ChecklistItemDraft;
  assignableUsers?:        AssignableUserLike[];
  canRemove:               boolean;
  onChange:                (patch: Partial<ChecklistItemDraft>) => void;
  onRemove:                () => void;
  showDueDate?:            boolean;
  assigneeDisabledReason?: string;
  onMoveUp:                () => void;
  onMoveDown:              () => void;
  canMoveUp:               boolean;
  canMoveDown:             boolean;
  autoFocus?:              boolean;
  /** Enter in the name, for adding the next step without leaving the keyboard. */
  onEnter?:                () => void;
  /** A pasted list, a line for each step. */
  onPasteLines?:           (lines: string[]) => void;
  error?:                  string;
}

const PHOTO_ROW = 'flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3';
const PHOTO_LABEL = 't-meta font-display font-semibold text-text-secondary sm:w-24 sm:shrink-0';

const photoText = (min: number, max: number | undefined, live: boolean) => {
  if (min === 0 && max === undefined) return live ? 'Live photos only' : 'No photo needed';
  const count = max === undefined ? `${min}+ photos` : min === 0 ? `Up to ${max} ${max === 1 ? 'photo' : 'photos'}` : min === max ? `${min} ${min === 1 ? 'photo' : 'photos'}` : `${min} to ${max} photos`;
  return live ? `${count}, live only` : count;
};

/** One step being written: its name, and one line that opens to who does it, by when and with which photos. */
export const ChecklistItemDraftRow = ({
  index, draft, assignableUsers, canRemove, onChange, onRemove, showDueDate = true, assigneeDisabledReason,
  onMoveUp, onMoveDown, canMoveUp, canMoveDown, autoFocus = false, onEnter, onPasteLines, error,
}: ChecklistItemDraftRowProps) => {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const name = draft.label.trim() || `step ${index + 1}`;

  const people = (assignableUsers ?? []).map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName ?? ''}`.trim() }));
  // Someone who can no longer be picked still shows as set, so saving does not look like it dropped them.
  if (draft.assigneeId && !people.some((p) => p.value === draft.assigneeId)) people.push({ value: draft.assigneeId, label: 'Assigned person' });

  const minPhotos = Number(draft.requiredImageCount) || 0;
  const maxPhotos = draft.maxImageCount ? Number(draft.maxImageCount) : undefined;
  const summary = [
    people.find((p) => p.value === draft.assigneeId)?.label ?? 'Unassigned',
    showDueDate && (draft.dueAt ? `Due ${formatDayMonth(keyToDate(draft.dueAt))}` : 'No due date'),
    photoText(minPhotos, maxPhotos, draft.requiresLivePhoto),
  ].filter(Boolean).join(' · ');

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || !onEnter) return;
    e.preventDefault();
    onEnter();
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const lines = e.clipboardData.getData('text').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (lines.length < 2 || !onPasteLines) return;
    e.preventDefault();
    onPasteLines(lines);
  };

  return (
    <div className="flex flex-col py-1 pl-2 pr-1">
      <div className="flex items-center gap-2">
        <span
          className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-display font-bold leading-none tabular-nums transition-colors duration-200 ease-out', draft.label.trim() ? 'bg-primary-600 text-white' : 'bg-surface-hover text-text-muted')}
          aria-hidden
        >
          {index + 1}
        </span>
        <input
          value={draft.label}
          onChange={(e) => onChange({ label: e.target.value })}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          maxLength={191}
          autoFocus={autoFocus}
          aria-label={`Step ${index + 1}`}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          placeholder="What has to be done"
          className="h-11 min-w-0 flex-1 rounded-lg bg-transparent text-base font-display font-semibold text-text outline-none placeholder:font-normal placeholder:text-text-light sm:h-10 sm:text-sm"
        />
        <CardMenu
          name={name}
          items={[
            ...(canMoveUp ? [{ label: 'Move up', icon: ArrowUp, onClick: onMoveUp }] : []),
            ...(canMoveDown ? [{ label: 'Move down', icon: ArrowDown, onClick: onMoveDown }] : []),
            ...(canRemove ? [{ label: 'Remove step', icon: Trash2, variant: 'destructive' as const, separatorBefore: canMoveUp || canMoveDown, onClick: onRemove }] : []),
          ]}
          disabled={!canMoveUp && !canMoveDown && !canRemove}
        />
      </div>
      <SmoothShow show={!!error}><p id={`${id}-error`} role="alert" className="pl-8 text-sm font-medium text-danger">{error}</p></SmoothShow>

      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-controls={`${id}-details`}
        aria-label={`Settings of ${name}: ${summary}`}
        className="ml-8 flex min-h-7 cursor-pointer items-center gap-1.5 self-start rounded-lg text-left t-meta font-display font-medium text-text-muted outline-none transition-colors duration-150 hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11"
      >
        {summary}
        <ChevronDown className={cn('size-4 shrink-0 transition-transform duration-150', expanded && 'rotate-180')} aria-hidden />
      </button>

      <Collapse id={`${id}-details`} open={expanded} innerClassName="px-1">
        <div className="flex flex-col gap-3 pb-2">
          <div className={cn('grid gap-3 pt-1 sm:pl-7', showDueDate && 'sm:grid-cols-2')}>
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="t-label">Who does it</span>
              <Combobox
                value={draft.assigneeId}
                onChange={(assigneeId) => onChange({ assigneeId })}
                options={people}
                emptyOptionLabel={assigneeDisabledReason ?? 'Unassigned'}
                label="Who does it"
                searchPlaceholder="Search people…"
                disabled={!!assigneeDisabledReason}
              />
            </div>
            {showDueDate && (
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="t-label">Due date</span>
                <DatePicker value={draft.dueAt ? keyToDate(draft.dueAt) : null} onChange={(day) => onChange({ dueAt: day ? dayKey(day) : '' })} placeholder="Choose a day" />
              </div>
            )}
          </div>

          <div role="group" aria-label="Photos" className="flex flex-col gap-3 border-t border-border pb-1.5 pt-3 sm:ml-7">
            <div className={PHOTO_ROW}>
              <span className={PHOTO_LABEL}>Photos needed</span>
              <CountStepper
                value={minPhotos}
                min={0}
                max={20}
                label="Minimum photos"
                className="self-start"
                onChange={(next) => onChange({
                  requiredImageCount: String(next),
                  ...(maxPhotos !== undefined && maxPhotos < next ? { maxImageCount: String(next) } : {}),
                })}
              />
            </div>
            <div className={PHOTO_ROW}>
              <span className={PHOTO_LABEL}>At most</span>
              <div className="flex flex-wrap items-center gap-2">
                <ToggleChip on={maxPhotos === undefined} onClick={() => onChange({ maxImageCount: '' })}>No limit</ToggleChip>
                {maxPhotos === undefined ? (
                  <ToggleChip on={false} onClick={() => onChange({ maxImageCount: String(Math.max(minPhotos, 1)) })}>Set a limit</ToggleChip>
                ) : (
                  <CountStepper value={maxPhotos} min={Math.max(1, minPhotos)} max={30} label="Maximum photos" onChange={(next) => onChange({ maxImageCount: String(next) })} />
                )}
              </div>
            </div>
            <div className={PHOTO_ROW}>
              <span className={PHOTO_LABEL}>Taken with</span>
              <PhotoSourceChips live={draft.requiresLivePhoto} onChange={(live) => onChange({ requiresLivePhoto: live })} />
            </div>
          </div>
        </div>
      </Collapse>
    </div>
  );
};
