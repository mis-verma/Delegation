import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Tag as TagIcon, Plus, Loader2, Trash2, Settings2, Check, ChevronLeft, X, Lock, Search } from 'lucide-react';
import { useBulkDeleteTagsMutation, useCreateTagMutation, useDeleteTagMutation, useUpdateTagMutation } from './hook';
import { findLabelClash } from '../../lib/labelKey';
import { LABEL_COLORS, labelChipClass, labelColorKey, labelDotClass, labelSolidClass, suggestedLabelColor } from '../../lib/labelColors';
import { FIELD_LABEL_CLASS } from '../tasks/taskFormFieldStyles';
import { PickerShell } from '../../components/dateTime/PickerShell';
import { OptionList, type ListOption } from '../../components/dropdown/OptionList';
import { Button } from '../../components/button';
import { cn } from '@/lib/utils';
import { useAuth } from '../../context/AuthContext';
import { IconChip } from '../../components/iconChip';
import type { Tag } from '../../api/tags';

const MAX_LABELS = 12;

const STARTER_LABELS = ['Travel', 'Billing', 'Expense', 'Marketing', 'Audit', 'Tax'];

interface LabelsFieldProps {
  tags: Tag[];
  selectedIds: string[];
  onChange: (next: string[]) => void;
  canCreate: boolean;
  disabled?: boolean;
  hideHeading?: boolean;
  lockedIds?: string[];
}

type View = 'pick' | 'create' | 'manage';

const ColorSwatches = ({ value, onPick, label }: { value: string; onPick: (key: string) => void; label: string }) => (
  <div role="radiogroup" aria-label={label} className="grid w-fit grid-cols-6 gap-x-2 gap-y-1">
    {LABEL_COLORS.map((c) => {
      const active = c.key === value;
      return (
        <button
          key={c.key}
          type="button"
          role="radio"
          aria-checked={active}
          aria-label={c.name}
          title={c.name}
          onClick={() => onPick(c.key)}
          className="group relative flex items-center justify-center size-8 pointer-coarse:size-11 rounded-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50 [-webkit-tap-highlight-color:transparent]"
        >
          <span
            className={cn(
              'flex items-center justify-center size-6 rounded-full text-white transition-transform duration-150 group-hover:scale-110 group-active:scale-95',
              c.dot,
              active && 'ring-2 ring-offset-2 ring-offset-surface ring-primary-600 dark:ring-primary-300',
            )}
          >
            {active && <Check size={14} strokeWidth={3.5} />}
          </span>
        </button>
      );
    })}
  </div>
);

const LabelChip = ({ tag, className }: { tag: Pick<Tag, 'name' | 'color'>; className?: string }) => (
  <IconChip disc icon={TagIcon} tone={labelDotClass(tag)} label={tag.name} className={className} title={`Label: ${tag.name}`} />
);

const PILL_LIMIT = 10;

/** Same size and shape as a priority button, so the two pickers read as one family. */
const PILL_BASE =
  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border pl-1.5 pr-2.5 text-sm font-medium outline-none pointer-coarse:h-11 focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]';

const LabelPill = ({ tag, on, lockedOn, disabled, onToggle }: { tag: Tag; on: boolean; lockedOn: boolean; disabled: boolean; onToggle: () => void }) => {
  const PillIcon = lockedOn ? Lock : on ? Check : TagIcon;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-disabled={lockedOn || (disabled && !on) || undefined}
      title={lockedOn ? `${tag.name}: added, stays on this ticket` : on ? `Remove ${tag.name}` : `Add ${tag.name}`}
      onClick={onToggle}
      className={cn(
        PILL_BASE,
        'max-w-full transition-colors duration-150 active:scale-[0.97]',
        on ? cn('border-transparent text-white', labelSolidClass(tag)) : 'border-border/60 bg-surface text-text-secondary hover:border-border-hover',
        lockedOn && 'cursor-default active:scale-100',
        disabled && !on && 'opacity-50 cursor-not-allowed',
      )}
    >
      {/* The tick takes the tag's place, so a pill keeps its width and nothing jumps when it is tapped. */}
      <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-white', on ? 'bg-white/20' : labelDotClass(tag))} aria-hidden="true">
        <PillIcon className="size-3 text-white!" strokeWidth={2.75} />
      </span>
      <span className="min-w-0 truncate">{tag.name}</span>
    </button>
  );
};

const BackBar = ({ title, onBack }: { title: string; onBack: () => void }) => (
  <div className="flex items-center gap-2">
    <button
      type="button"
      onClick={onBack}
      aria-label="Back to the labels"
      className="flex size-9 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-text cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
    >
      <ChevronLeft size={18} strokeWidth={2.5} />
    </button>
    {/* The phone sheet already has this title on top, so there it says where the arrow goes. */}
    <span className="t-card font-display font-bold text-text max-sm:hidden">{title}</span>
    <span className="text-sm font-medium text-text-secondary sm:hidden">All labels</span>
  </div>
);

export const LabelsField = ({ tags, selectedIds, onChange, canCreate, disabled = false, hideHeading = false, lockedIds }: LabelsFieldProps) => {
  const queryClient = useQueryClient();
  const createTag = useCreateTagMutation();
  const deleteTag = useDeleteTagMutation();
  const bulkDelete = useBulkDeleteTagsMutation();
  const canDeleteLabels = useAuth().user?.role === 'ADMIN';
  const updateTag = useUpdateTagMutation();

  const [open, setOpen] = useState(false);
  const [triggerEl, setTriggerEl] = useState<HTMLButtonElement | null>(null);
  const [view, setView] = useState<View>('pick');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [newColor, setNewColor] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [recolorId, setRecolorId] = useState<string | null>(null);
  const [confirmingAll, setConfirmingAll] = useState(false);

  const selectedRef = useRef(selectedIds);
  useEffect(() => { selectedRef.current = selectedIds; }, [selectedIds]);

  const byId = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  const chosen = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selected = useMemo(() => selectedIds.map((id) => byId.get(id)).filter((t): t is Tag => !!t), [selectedIds, byId]);
  const atCap = selectedIds.length >= MAX_LABELS;

  const trimmed = name.trim();
  const clash = findLabelClash(tags, trimmed);
  const chosenColor = newColor ?? suggestedLabelColor(trimmed || 'label').key;

  const orderedTags = useMemo(() => {
    const pinned = new Set(pinnedIds);
    return [...tags.filter((t) => pinned.has(t.id)), ...tags.filter((t) => !pinned.has(t.id))];
  }, [tags, pinnedIds]);

  const locked = useMemo(() => new Set(lockedIds ?? []), [lockedIds]);
  const cloud = useMemo(() => [...selected, ...tags.filter((t) => !chosen.has(t.id)).sort((a, b) => a.name.localeCompare(b.name))], [selected, tags, chosen]);

  const toggle = (id: string) => {
    if (locked.has(id)) return;
    if (selectedRef.current.includes(id)) onChange(selectedRef.current.filter((x) => x !== id));
    else if (selectedRef.current.length < MAX_LABELS) onChange([...selectedRef.current, id]);
  };

  const onOpenChange = (next: boolean) => {
    if (next) {
      setPinnedIds(selectedIds);
      setView(canCreate ? 'create' : 'pick');
      setName('');
      setNewColor(null);
      setConfirmingId(null);
      setRecolorId(null);
      setConfirmingAll(false);
    }
    setOpen(next);
  };

  const create = (labelName: string, color: string, done?: () => void) => {
    createTag.mutate(
      { name: labelName, color },
      {
        onSuccess: (tag) => {
          queryClient.setQueryData<Tag[]>(['tags'], (old) => (old?.some((t) => t.id === tag.id) ? old : [...(old ?? []), tag]));
          if (!selectedRef.current.includes(tag.id) && selectedRef.current.length < MAX_LABELS) onChange([...selectedRef.current, tag.id]);
          done?.();
        },
      },
    );
  };

  const deleteLabel = (tag: Tag) => {
    deleteTag.mutate(tag.id, {
      onSuccess: () => {
        queryClient.setQueryData<Tag[]>(['tags'], (old) => old?.filter((t) => t.id !== tag.id));
        if (selectedRef.current.includes(tag.id)) onChange(selectedRef.current.filter((x) => x !== tag.id));
        setConfirmingId(null);
      },
    });
  };

  const removeAllLabels = () => {
    bulkDelete.mutate(tags.map((tag) => tag.id), {
      onSuccess: (result) => {
        const keptIds = new Set(result.keptIds);
        queryClient.setQueryData<Tag[]>(['tags'], (old) => old?.filter((t) => keptIds.has(t.id)));
        onChange(selectedRef.current.filter((id) => keptIds.has(id)));
        setConfirmingAll(false);
        toast.success(result.kept.length
          ? `${result.deleted} deleted. ${result.kept.length} stayed, because tickets or delegations still use them.`
          : `${result.deleted} ${result.deleted === 1 ? 'label' : 'labels'} deleted.`);
      },
    });
  };

  const recolor = (tag: Tag, color: string) => {
    queryClient.setQueryData<Tag[]>(['tags'], (old) => old?.map((t) => (t.id === tag.id ? { ...t, color } : t)));
    updateTag.mutate({ id: tag.id, payload: { color } });
  };

  const options: ListOption[] = useMemo(() => orderedTags.map((t) => ({
    value: t.id,
    label: t.name,
    hint: locked.has(t.id) ? 'Added, stays on this ticket' : undefined,
    lead: (
      <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-white', labelDotClass(t))} aria-hidden="true">
        <TagIcon className="size-3" strokeWidth={2.75} />
      </span>
    ),
  })), [orderedTags, locked]);

  const heading = !hideHeading && (
    <label className={FIELD_LABEL_CLASS}>
      <TagIcon size={14} className="shrink-0 text-text-light" aria-hidden="true" />
      Labels
      <span className="ml-auto inline-flex h-5 min-w-9 items-center justify-center rounded-full bg-surface-hover px-2 t-meta font-display font-semibold text-text-muted tabular-nums">
        {selectedIds.length}/{MAX_LABELS}
      </span>
    </label>
  );

  if (disabled) {
    return (
      <div className="flex flex-col gap-2">
        {heading}
        <div className="flex flex-wrap items-center gap-1.5">
          {selected.length ? selected.map((t) => <LabelChip key={t.id} tag={t} />) : <span className="t-meta text-text-light">No labels</span>}
        </div>
      </div>
    );
  }

  const pickView = (
    <div className="flex flex-col gap-2">
      <OptionList
        multiple
        options={options}
        selected={selectedIds}
        emptyText={canCreate ? 'No labels yet' : 'No labels have been made yet'}
        searchPlaceholder="Search labels…"
        onToggle={toggle}
        topActions={canCreate
          ? [
              { key: 'new', label: 'New label', icon: Plus, tone: 'primary', onSelect: () => { setView('create'); setName(''); setNewColor(null); } },
              ...(tags.length ? [{ key: 'manage', label: 'Manage labels', icon: Settings2, onSelect: () => setView('manage') }] : []),
            ]
          : undefined}
      />
      {tags.length === 0 && canCreate && (
        <div className="flex flex-col gap-1.5 px-1">
          <span className="t-meta font-medium text-text-muted">Start with one:</span>
          <div className="flex flex-wrap items-center gap-2">
            {STARTER_LABELS.map((starter) => {
              const color = suggestedLabelColor(starter);
              return (
                <button
                  key={starter}
                  type="button"
                  disabled={createTag.isPending}
                  onClick={() => create(starter, color.key)}
                  className={cn(PILL_BASE, 'border-border/60 bg-surface text-text-secondary transition-colors duration-150 hover:border-border-hover active:scale-[0.97] disabled:opacity-60')}
                >
                  <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-white', color.dot)} aria-hidden="true">
                    <Plus className="size-3" strokeWidth={2.75} />
                  </span>
                  {starter}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {atCap && <p className="px-1 t-meta font-medium text-text-muted">That is the limit of {MAX_LABELS}. Untick one to add another.</p>}
    </div>
  );

  const createView = (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <BackBar title="New label" onBack={() => setView('pick')} />
        {tags.length > 0 && (
          <button type="button" onClick={() => setView('manage')} className="inline-flex items-center gap-1 h-8 pointer-coarse:h-11 px-2 rounded-lg t-meta font-display font-semibold text-text-secondary hover:bg-surface-hover cursor-pointer">
            <Settings2 size={13} aria-hidden="true" />
            Manage
          </button>
        )}
      </div>
      <input
        autoFocus
        value={name}
        maxLength={40}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (trimmed && !clash && !createTag.isPending) create(trimmed, chosenColor, () => setView('pick'));
          }
        }}
        placeholder="Label name"
        aria-label="Label name"
        className="field-box"
      />
      {trimmed && <LabelChip tag={{ name: trimmed, color: chosenColor }} className="self-start" />}
      <ColorSwatches value={chosenColor} onPick={setNewColor} label="Label colour" />
      {clash ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-surface-hover/40 px-3 py-2">
          <span className="t-meta font-medium text-text-secondary">“{clash.name}” already exists. Use it instead of making another spelling.</span>
          <Button type="button" variant="outline" size="sm" onClick={() => { toggle(clash.id); setView('pick'); }}>
            {chosen.has(clash.id) ? 'Already added' : 'Use it'}
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="primary"
          disabled={!trimmed || createTag.isPending || atCap}
          onClick={() => create(trimmed, chosenColor, () => setView('pick'))}
          className="h-11 w-full font-display"
        >
          {createTag.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Plus size={16} strokeWidth={2.75} aria-hidden="true" />}
          Create and add{trimmed ? ` “${trimmed}”` : ''}
        </Button>
      )}
    </div>
  );

  const manageView = (
    <div className="flex flex-col gap-3">
      <BackBar title="Manage labels" onBack={() => { setView('pick'); setConfirmingId(null); setRecolorId(null); }} />
      <p className="px-1 t-meta font-medium text-text-muted">Tap a dot to change its colour. Deleting a label removes it from every delegation. A label used on a ticket can't be deleted.</p>
      {canDeleteLabels && tags.length > 0 && (
        confirmingAll ? (
          <div className="flex flex-col gap-2 rounded-xl border border-danger/40 bg-danger/5 p-2.5">
            <p className="t-meta font-display font-medium text-text-secondary">
              Delete all {tags.length} labels? Ones a ticket or a delegation still uses are kept. This can't be undone.
            </p>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="danger" disabled={bulkDelete.isPending} onClick={removeAllLabels}>
                {bulkDelete.isPending && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
                Yes, delete them
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={bulkDelete.isPending} onClick={() => setConfirmingAll(false)}>Keep them</Button>
            </div>
          </div>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={() => setConfirmingAll(true)} className="w-fit">
            <Trash2 size={13} aria-hidden="true" />
            Delete all labels
          </Button>
        )
      )}
      <ul className="flex flex-col gap-1">
        {tags.map((tag) => {
          const confirming = confirmingId === tag.id;
          const busy = deleteTag.isPending && confirming;
          return (
            <li key={tag.id} className="flex flex-col gap-2 rounded-xl border border-border/60 bg-surface px-2 py-1.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRecolorId((id) => (id === tag.id ? null : tag.id))}
                  aria-label={`Change the colour of ${tag.name}`}
                  aria-expanded={recolorId === tag.id}
                  className={cn('flex size-8 pointer-coarse:size-10 shrink-0 items-center justify-center rounded-lg border cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40', labelChipClass(tag))}
                >
                  <span aria-hidden className={cn('size-3 rounded-full', labelDotClass(tag))} />
                </button>
                <span className="min-w-0 flex-1 truncate text-sm font-display font-semibold text-text">{tag.name}</span>
                {confirming ? (
                  <span className="flex items-center gap-1">
                    <Button type="button" size="sm" variant="danger" disabled={busy} onClick={() => deleteLabel(tag)}>
                      {busy && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
                      Delete everywhere
                    </Button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmingId(null)}
                      aria-label="Keep this label"
                      className="flex size-8 pointer-coarse:size-10 items-center justify-center rounded-lg text-text-muted hover:bg-surface-hover cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
                    >
                      <X size={14} strokeWidth={2.75} />
                    </button>
                  </span>
                ) : canDeleteLabels ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingId(tag.id)}
                    aria-label={`Delete label ${tag.name}`}
                    className="flex size-8 pointer-coarse:size-10 items-center justify-center rounded-lg text-text-muted hover:bg-danger/10 hover:text-danger cursor-pointer outline-none transition-colors focus-visible:ring-2 focus-visible:ring-danger/40"
                  >
                    <Trash2 size={14} strokeWidth={2.5} />
                  </button>
                ) : null}
              </div>
              {recolorId === tag.id && <ColorSwatches value={labelColorKey(byId.get(tag.id)!)} onPick={(key) => recolor(tag, key)} label="Label colour" />}
            </li>
          );
        })}
      </ul>
    </div>
  );

  const shownPills = cloud.slice(0, Math.max(PILL_LIMIT, selected.length));
  const foldedCount = cloud.length - shownPills.length;
  const pillTrigger = (
    <button
      ref={setTriggerEl}
      type="button"
      className={cn(PILL_BASE, 'border-dashed border-border-hover text-text-secondary transition-colors duration-150 hover:border-primary-400 hover:text-primary-600 dark:hover:text-primary-300')}
    >
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-hover" aria-hidden="true">
        {canCreate ? <Plus className="size-3" strokeWidth={2.75} /> : <Search className="size-3" strokeWidth={2.75} />}
      </span>
      {canCreate ? 'New label' : 'Search'}
    </button>
  );

  return (
    <div className="flex flex-col gap-2">
      {heading}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Labels">
        {tags.length === 0 && !canCreate && <span className="t-meta text-text-light">No labels have been made yet</span>}
        {shownPills.map((t) => (
          <LabelPill
            key={t.id}
            tag={t}
            on={chosen.has(t.id)}
            lockedOn={locked.has(t.id)}
            disabled={atCap}
            onToggle={() => toggle(t.id)}
          />
        ))}
        {foldedCount > 0 && (
          <button
            type="button"
            onClick={() => { onOpenChange(true); setView('pick'); }}
            className="inline-flex h-8 cursor-pointer items-center rounded-lg px-2.5 text-sm font-medium text-primary-600 outline-none hover:bg-primary-500/10 focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:h-11 dark:text-primary-300"
          >
            Search {cloud.length} labels
          </button>
        )}
        {(canCreate || cloud.length > PILL_LIMIT) && (
      <PickerShell
        bare
        open={open}
        onOpenChange={onOpenChange}
        trigger={pillTrigger}
        title={view === 'pick' ? 'Labels' : view === 'create' ? 'New label' : 'Manage labels'}
        popoverClassName="w-[min(22rem,calc(100vw-1.5rem))]"
        collisionBoundary={triggerEl?.closest<HTMLElement>('[role="dialog"], [data-slot="dialog-content"]')}
        sheetFooter={
          view === 'pick' ? (
            <Button variant="primary" onClick={() => setOpen(false)} className="h-11 w-full font-display">
              {selectedIds.length ? `Done, ${selectedIds.length} selected` : 'Done'}
            </Button>
          ) : undefined
        }
      >
        {view === 'pick' ? pickView : view === 'create' ? createView : manageView}
      </PickerShell>
        )}
      </div>
      {atCap && <p className="t-meta font-medium text-text-muted">That is the limit of {MAX_LABELS}. Take one off to add another.</p>}
    </div>
  );
};
