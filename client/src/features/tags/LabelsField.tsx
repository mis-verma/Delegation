import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Tag as TagIcon, Plus, Loader2, Trash2, Settings2, Check, ChevronLeft, X, Lock, Search } from 'lucide-react';
import { useBulkDeleteTagsMutation, useCreateTagMutation, useDeleteTagMutation, useUpdateTagMutation } from './hook';
import { findLabelClash } from '../../lib/labelKey';
import { labelColorKey, labelSolidClass, suggestedLabelColor } from '../../lib/labelColors';
import { suggestedLabelIcon } from '../../lib/labelIcons';
import { FIELD_LABEL_CLASS } from '../tasks/taskFormFieldStyles';
import { PickerShell } from '../../components/dateTime/PickerShell';
import { PICKER_SHEET_QUERY } from '../../components/dateTime/calendarCore';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { OptionList, type ListOption } from '../../components/dropdown/OptionList';
import { Button } from '../../components/button';
import { cn } from '@/lib/utils';
import { useAuth } from '../../context/AuthContext';
import { LabelDisc, TagChip } from '../../components/tagChip';
import { LabelStylePicker } from './LabelStylePicker';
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

const PILL_LIMIT = 10;

/** Same size and shape as a priority button, so the two pickers read as one family. */
const PILL_BASE =
  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border pl-1.5 pr-2.5 text-sm font-medium outline-none pointer-coarse:h-11 focus-visible:ring-2 focus-visible:ring-primary-500/40 [-webkit-tap-highlight-color:transparent]';

const LabelPill = ({ tag, on, lockedOn, disabled, onToggle }: { tag: Tag; on: boolean; lockedOn: boolean; disabled: boolean; onToggle: () => void }) => {
  const PickedIcon = lockedOn ? Lock : Check;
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
      {/* The tick takes the icon's place, so a pill keeps its width and nothing jumps when it is tapped. */}
      {on ? (
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-white" aria-hidden="true">
          <PickedIcon className="size-3" />
        </span>
      ) : (
        <LabelDisc tag={tag} />
      )}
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

  const asSheet = useMediaQuery(PICKER_SHEET_QUERY);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('pick');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [newColor, setNewColor] = useState<string | null>(null);
  const [newIcon, setNewIcon] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [stylingId, setStylingId] = useState<string | null>(null);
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
  const chosenIcon = newIcon ?? suggestedLabelIcon(trimmed);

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

  const resetNew = () => {
    setName('');
    setNewColor(null);
    setNewIcon(null);
  };

  const onOpenChange = (next: boolean) => {
    if (next) {
      setPinnedIds(selectedIds);
      setView(canCreate ? 'create' : 'pick');
      resetNew();
      setConfirmingId(null);
      setStylingId(null);
      setConfirmingAll(false);
    }
    setOpen(next);
  };

  const create = (labelName: string, color: string, icon: string, done?: () => void) => {
    createTag.mutate(
      { name: labelName, color, icon },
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

  const restyle = (tag: Tag, look: { color: string } | { icon: string }) => {
    queryClient.setQueryData<Tag[]>(['tags'], (old) => old?.map((t) => (t.id === tag.id ? { ...t, ...look } : t)));
    updateTag.mutate({ id: tag.id, payload: look });
  };

  const options: ListOption[] = useMemo(() => orderedTags.map((t) => ({
    value: t.id,
    label: t.name,
    hint: locked.has(t.id) ? 'Added, stays on this ticket' : undefined,
    lead: <LabelDisc tag={t} />,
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
          {selected.length ? selected.map((t) => <TagChip key={t.id} tag={t} />) : <span className="t-meta text-text-light">No labels</span>}
        </div>
      </div>
    );
  }

  const pickView = (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <OptionList
        multiple
        options={options}
        selected={selectedIds}
        emptyText={canCreate ? 'No labels yet' : 'No labels have been made yet'}
        searchPlaceholder="Search labels…"
        onToggle={toggle}
        topActions={canCreate
          ? [
              { key: 'new', label: 'New label', icon: Plus, tone: 'primary', onSelect: () => { setView('create'); resetNew(); } },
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
                  onClick={() => create(starter, color.key, suggestedLabelIcon(starter))}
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

  const createButton = (
    <Button
      type="button"
      variant="primary"
      disabled={!trimmed || !!clash || createTag.isPending || atCap}
      onClick={() => create(trimmed, chosenColor, chosenIcon, () => setView('pick'))}
      className="h-11 w-full font-display"
    >
      {createTag.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Plus size={16} strokeWidth={2.75} aria-hidden="true" />}
      Create and add{trimmed ? ` “${trimmed}”` : ''}
    </Button>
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
            if (trimmed && !clash && !createTag.isPending) create(trimmed, chosenColor, chosenIcon, () => setView('pick'));
          }
        }}
        placeholder="Label name"
        aria-label="Label name"
        className="field-box"
      />
      {clash && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-surface-hover/40 px-3 py-2">
          <span className="t-meta font-medium text-text-secondary">“{clash.name}” already exists. Use it instead of making another spelling.</span>
          <Button type="button" variant="outline" size="sm" onClick={() => { toggle(clash.id); setView('pick'); }}>
            {chosen.has(clash.id) ? 'Already added' : 'Use it'}
          </Button>
        </div>
      )}
      <TagChip tag={{ name: trimmed || 'Label name', color: chosenColor, icon: chosenIcon }} className={cn('max-w-full self-start', !trimmed && 'text-text-muted')} />
      <LabelStylePicker color={chosenColor} icon={chosenIcon} onColor={setNewColor} onIcon={setNewIcon} />
      {!asSheet && <div className="sticky -bottom-3 -mx-3 -mb-3 border-t border-border bg-surface p-3">{createButton}</div>}
    </div>
  );

  const manageView = (
    <div className="flex flex-col gap-3">
      <BackBar title="Manage labels" onBack={() => { setView('pick'); setConfirmingId(null); setStylingId(null); }} />
      <p className="px-1 t-meta font-medium text-text-muted">Tap a label's icon to change its icon or colour. Deleting a label removes it from every delegation and to-do. A label used on a ticket can't be deleted.</p>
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
                  onClick={() => setStylingId((id) => (id === tag.id ? null : tag.id))}
                  aria-label={`Change the icon and colour of ${tag.name}`}
                  aria-expanded={stylingId === tag.id}
                  className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:size-11"
                >
                  <LabelDisc tag={tag} className="size-7" />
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
              {stylingId === tag.id && (
                <LabelStylePicker
                  color={labelColorKey(tag)}
                  icon={tag.icon ?? 'tag'}
                  onColor={(color) => restyle(tag, { color })}
                  onIcon={(icon) => restyle(tag, { icon })}
                />
              )}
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
        list={view === 'pick'}
        open={open}
        onOpenChange={onOpenChange}
        trigger={pillTrigger}
        title={view === 'pick' ? 'Labels' : view === 'create' ? 'New label' : 'Manage labels'}
        popoverClassName="w-[min(22rem,calc(100vw-1.5rem))]"
        sheetFooter={
          view === 'pick' ? (
            <Button variant="primary" onClick={() => setOpen(false)} className="h-11 w-full font-display">
              {selectedIds.length ? `Done, ${selectedIds.length} selected` : 'Done'}
            </Button>
          ) : view === 'create' ? createButton : undefined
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
