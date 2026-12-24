import { useMemo, useState } from 'react';
import { Building2, ChevronDown, Clock, Pencil, Plus, SlidersHorizontal, Trash2, User } from 'lucide-react';
import { Button, ColorIconTile, Combobox, IconChip, Input, PriorityChip, Switch, useConfirm } from '../../components';
import { Collapse } from '../../components/collapse';
import { cn } from '@/lib/utils';
import type { CategoryPriority } from '../../api/categories';
import { categoryIconOf } from '../../lib/labelIcons';
import { DepartmentField } from '../departments/DepartmentField';
import { useAssignableUsersQuery } from '../tickets/hook';
import { PRIORITY_CONFIG } from '../tickets/ticketDisplay';
import { FormField } from '../admin/users/FormField';
import { ChoicePills, DueWithin } from './ChoicePills';
import { HOURS_ERROR, PRIORITY_CHOICES, hoursText, isHours, personName } from './categoryChoices';
import { useDepartmentsQuery } from './hook';
import type { SubcategoryRow, SubcategoryStore } from './useSubcategories';

const ICON_BUTTON = 'flex size-9 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors duration-150 cursor-pointer outline-none hover:bg-surface-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:opacity-50';
const SAME = 'Same as category';
const PRIORITY_OPTIONS = [{ value: '' as const, label: SAME }, ...PRIORITY_CHOICES];

interface Draft {
  name: string;
  departmentId: string;
  assigneeId: string;
  priority: CategoryPriority | '';
  tatHours: string;
}

const draftOf = (sub?: SubcategoryRow): Draft => ({
  name: sub?.name ?? '',
  departmentId: sub?.departmentId ?? '',
  assigneeId: sub?.assigneeId ?? '',
  priority: sub?.priority ?? '',
  tatHours: sub?.tatHours ? String(sub.tatHours) : '',
});

const hasOwnRules = (d: Draft) => !!(d.departmentId || d.assigneeId || d.priority || d.tatHours);

interface EditorRowProps {
  store: SubcategoryStore;
  categoryDepartmentId?: string;
  sub?: SubcategoryRow;
  onDone: () => void;
}

const EditorRow = ({ store, categoryDepartmentId, sub, onDone }: EditorRowProps) => {
  const [draft, setDraft] = useState<Draft>(() => draftOf(sub));
  const [showRules, setShowRules] = useState(() => hasOwnRules(draftOf(sub)));
  const { data: departments } = useDepartmentsQuery();
  const teamId = draft.departmentId || categoryDepartmentId;
  const { data: people = [], isLoading: peopleLoading } = useAssignableUsersQuery(teamId, undefined, undefined, showRules && !!teamId);
  const peopleOptions = useMemo(() => people.map((p) => ({ value: p.id, label: personName(p), hint: p.email })), [people]);

  const name = draft.name.trim();
  const clash = store.items.some((row) => row.id !== sub?.id && row.name.toLowerCase() === name.toLowerCase());
  const hoursError = draft.tatHours && !isHours(draft.tatHours) ? HOURS_ERROR : undefined;
  const canSave = !!name && !clash && !hoursError && !store.busy;
  const set = (change: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...change }));

  const submit = async () => {
    if (!canSave) return;
    const saved = await store.save({
      name,
      departmentId: draft.departmentId || null,
      assigneeId: draft.assigneeId || null,
      priority: draft.priority || null,
      tatHours: draft.tatHours ? Number(draft.tatHours) : null,
    }, sub?.id);
    if (!saved) return;
    // Adding stays open for the next name, so a list can be typed straight down.
    if (sub) onDone();
    else setDraft(draftOf());
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-primary-500/40 bg-surface p-3">
      <Input
        aria-label="Subcategory name"
        placeholder="e.g. Ceiling fan"
        autoComplete="off"
        value={draft.name}
        maxLength={191}
        onChange={(e) => set({ name: e.target.value })}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void submit(); } }}
        error={clash ? `"${name}" is already on the list.` : undefined}
        autoFocus
      />
      <div className="flex flex-col">
        <button
          type="button"
          aria-expanded={showRules}
          onClick={() => setShowRules((open) => !open)}
          className="flex min-h-9 w-fit cursor-pointer items-center gap-1.5 rounded-md t-meta font-display font-semibold text-primary-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11 dark:text-primary-300"
        >
          <SlidersHorizontal className="size-4" aria-hidden />
          Different team, person, priority or due time
          <ChevronDown className={cn('size-4 transition-transform duration-150 ease-out', showRules && 'rotate-180')} aria-hidden />
        </button>
        <Collapse open={showRules}>
          <div className="flex flex-col gap-4 pt-3">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Team">
                <DepartmentField
                  value={draft.departmentId}
                  onChange={(departmentId) => set({ departmentId, assigneeId: '' })}
                  departments={departments}
                  noneLabel="Same team"
                />
              </FormField>
              <FormField label="Person">
                <Combobox
                  label="Person"
                  value={draft.assigneeId}
                  onChange={(assigneeId) => set({ assigneeId })}
                  options={peopleOptions}
                  isLoading={peopleLoading}
                  disabled={!teamId}
                  icon={User}
                  emptyOptionLabel={draft.departmentId ? 'Team head picks' : 'Same people'}
                  placeholder={draft.departmentId ? 'Team head picks' : 'Same people'}
                />
              </FormField>
            </div>
            <FormField label="Priority">
              <ChoicePills label="Priority" value={draft.priority} options={PRIORITY_OPTIONS} onChange={(priority) => set({ priority })} />
            </FormField>
            <FormField label="Due within">
              <DueWithin id="subcategory-hours" value={draft.tatHours} onChange={(tatHours) => set({ tatHours })} emptyLabel={SAME} error={hoursError} />
            </FormField>
          </div>
        </Collapse>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onDone} className="max-sm:h-11">{sub ? 'Cancel' : 'Done'}</Button>
        <Button type="button" variant="primary" size="sm" onClick={() => { void submit(); }} isLoading={store.busy} disabled={!canSave} className="max-sm:h-11">
          {sub ? 'Save' : 'Add'}
        </Button>
      </div>
    </div>
  );
};

interface SubcategoryItemProps {
  store: SubcategoryStore;
  categoryDepartmentId?: string;
  sub: SubcategoryRow;
  onEdit: () => void;
}

const SubcategoryItem = ({ store, categoryDepartmentId, sub, onEdit }: SubcategoryItemProps) => {
  const confirm = useConfirm();
  const { data: departments = [] } = useDepartmentsQuery();
  const teamId = sub.departmentId ?? categoryDepartmentId;
  const { data: people } = useAssignableUsersQuery(teamId, undefined, undefined, !!sub.assigneeId && !!teamId);
  const person = sub.assigneeId ? people?.find((p) => p.id === sub.assigneeId) : undefined;
  const team = sub.departmentId && sub.departmentId !== categoryDepartmentId ? departments.find((d) => d.id === sub.departmentId) : undefined;

  const remove = async () => {
    const ok = !store.askBeforeRemove || await confirm({
      title: `Delete "${sub.name}"?`,
      description: 'Tickets already filed under it block the delete. Turn it off instead to stop it showing on new tickets.',
      confirmLabel: 'Delete',
      cancelLabel: 'Keep it',
      variant: 'danger',
    });
    if (ok) store.remove(sub.id);
  };

  return (
    <li className="flex items-center gap-3 py-2 pl-3 pr-1.5">
      <ColorIconTile icon={categoryIconOf({ name: sub.name })} name={sub.name} size="sm" className={sub.isActive ? undefined : 'bg-text-muted'} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={cn('break-words t-card font-display font-semibold leading-snug', sub.isActive ? 'text-text' : 'text-text-muted')}>{sub.name}</span>
        {(team || person || sub.priority || sub.tatHours) && (
          <span className="flex flex-wrap gap-1.5">
            {team && <IconChip icon={Building2} label={team.name} title="Its own team" />}
            {person && <IconChip icon={User} label={personName(person)} title="Goes to" />}
            {sub.priority && <PriorityChip meta={PRIORITY_CONFIG[sub.priority]} />}
            {sub.tatHours && <IconChip icon={Clock} label={hoursText(sub.tatHours)} title="Due within" />}
          </span>
        )}
      </div>
      <Switch checked={sub.isActive} disabled={store.busy} onChange={(isActive) => { void store.save({ isActive }, sub.id); }} aria-label={`${sub.name} can be picked on tickets`} />
      <div className="flex shrink-0">
        <button type="button" aria-label={`Edit ${sub.name}`} onClick={onEdit} className={ICON_BUTTON}>
          <Pencil className="size-4" aria-hidden />
        </button>
        <button type="button" aria-label={`Delete ${sub.name}`} onClick={() => { void remove(); }} disabled={store.busy} className={cn(ICON_BUTTON, 'hover:bg-danger/10 hover:text-danger')}>
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>
    </li>
  );
};

interface SubcategoriesEditorProps {
  store: SubcategoryStore;
  categoryDepartmentId?: string;
}

export const SubcategoriesEditor = ({ store, categoryDepartmentId }: SubcategoriesEditorProps) => {
  /** The one being edited, "new" while adding. Only one is open at a time. */
  const [openId, setOpenId] = useState<string | null>(null);
  const close = () => setOpenId(null);

  return (
    <div className="flex flex-col gap-3">
      {store.items.length > 0 && (
        <ul className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-xl border border-border">
          {store.items.map((sub) => sub.id === openId ? (
            <li key={sub.id} className="p-2 duration-200 ease-out animate-in fade-in-0">
              <EditorRow store={store} categoryDepartmentId={categoryDepartmentId} sub={sub} onDone={close} />
            </li>
          ) : (
            <SubcategoryItem key={sub.id} store={store} categoryDepartmentId={categoryDepartmentId} sub={sub} onEdit={() => setOpenId(sub.id)} />
          ))}
        </ul>
      )}
      {openId === 'new' ? (
        <div className="duration-200 ease-out animate-in fade-in-0 slide-in-from-top-1">
          <EditorRow store={store} categoryDepartmentId={categoryDepartmentId} onDone={close} />
        </div>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => setOpenId('new')} className="w-fit max-sm:h-11 max-sm:w-full">
          <Plus aria-hidden />
          Add a subcategory
        </Button>
      )}
    </div>
  );
};
