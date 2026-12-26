import { useState, type FormEvent } from 'react';
import { Building2, ListChecks } from 'lucide-react';
import {
  Button, ChecklistItemDraftRow, AddStepButton, STEP_LIST, SmoothRows, Combobox, InlineError, Input, Modal, Segmented, emptyChecklistItemDraft, moveDraftItem,
  type ChecklistItemDraft,
} from '../../../components';
import { SmoothItem } from '../../../components/smoothItem';
import type { ChecklistTemplate, ChecklistTemplateTarget } from '../../../api/checklistTemplates';
import { useAuth } from '../../../context/AuthContext';
import { errorMessage } from '../../../lib/queryHelpers';
import { useAssignableUsersQuery } from '../../tickets/hook';
import { useCreateChecklistTemplateMutation, useDepartmentsQuery, useUpdateChecklistTemplateMutation } from '../hook';
import { useDiscardGuard } from '../useDiscardGuard';
import { FormField } from '../users/FormField';
import { TARGET_ICON, TARGET_LABEL } from './templateTarget';
import { copyDrafts, toDraft, toNewItems, toSavedItems } from './templateDraft';

const TARGETS = (['TASK', 'TICKET'] as const).map((value) => {
  const Icon = TARGET_ICON[value];
  return { value, label: TARGET_LABEL[value], icon: <Icon className="size-4" aria-hidden /> };
});
const STEP_MAX = 191;
const FORM_ID = 'checklist-template-form';

interface ChecklistTemplateFormProps {
  template?: ChecklistTemplate;
  /** Starts a new template from this one instead of changing it. */
  copy?: boolean;
  onClose: () => void;
}

const firstDrafts = (template: ChecklistTemplate | undefined, copy: boolean): ChecklistItemDraft[] => {
  if (!template?.items.length) return [emptyChecklistItemDraft()];
  return copy ? copyDrafts(template.items) : template.items.map(toDraft);
};

export const ChecklistTemplateForm = ({ template, copy = false, onClose }: ChecklistTemplateFormProps) => {
  const editing = copy ? undefined : template;
  const { user } = useAuth();
  const { data: departments = [] } = useDepartmentsQuery();
  const createMut = useCreateChecklistTemplateMutation();
  const updateMut = useUpdateChecklistTemplateMutation();
  const { isPending, error } = editing ? updateMut : createMut;

  const [start] = useState(() => ({
    name: template ? (copy ? `${template.name} (copy)`.slice(0, 191) : template.name) : '',
    appliesTo: template?.appliesTo ?? ('TASK' as ChecklistTemplateTarget),
    departmentId: template?.departmentId ?? '',
    drafts: firstDrafts(template, copy),
  }));
  const [name, setName] = useState(start.name);
  const [appliesTo, setAppliesTo] = useState(start.appliesTo);
  const [departmentId, setDepartmentId] = useState(start.departmentId);
  const [drafts, setDrafts] = useState(start.drafts);
  const [peopleCleared, setPeopleCleared] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  const { data: assignableUsers } = useAssignableUsersQuery(departmentId || undefined);
  const isDirty = JSON.stringify([name, appliesTo, departmentId, drafts]) !== JSON.stringify([start.name, start.appliesTo, start.departmentId, start.drafts]);
  const requestClose = useDiscardGuard(isDirty, isPending, onClose);

  const savedIds = new Set(editing?.items.map((item) => item.id));
  // A saved step emptied by hand is not the same as removing it, and only an admin may remove one.
  const isBlanked = (draft: ChecklistItemDraft) => savedIds.has(draft.id) && !draft.label.trim();
  const written = drafts.filter((d) => d.label.trim()).length;

  const patchDraft = (id: string, patch: Partial<ChecklistItemDraft>) => setDrafts((all) => all.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const addStep = (after = drafts.length - 1) => {
    const next = emptyChecklistItemDraft();
    setDrafts((all) => [...all.slice(0, after + 1), next, ...all.slice(after + 1)]);
    setFocusId(next.id);
  };
  /** The first line fills the step it was pasted into, the rest become steps after it. */
  const pasteSteps = (at: number, [first, ...rest]: string[]) => {
    const added = rest.map((line) => ({ ...emptyChecklistItemDraft(), label: line.slice(0, STEP_MAX) }));
    setDrafts((all) => all.flatMap((d, i) => (i === at ? [{ ...d, label: `${d.label}${first}`.slice(0, STEP_MAX) }, ...added] : [d])));
    setFocusId(added.at(-1)?.id ?? null);
  };
  const changeDepartment = (id: string) => {
    if (id === departmentId) return;
    setDepartmentId(id);
    setPeopleCleared(drafts.some((d) => d.assigneeId));
    setDrafts((all) => all.map((d) => ({ ...d, assigneeId: '' })));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    const trimmed = name.trim();
    if (!trimmed || drafts.some(isBlanked)) return;
    if (!editing) {
      createMut.mutate({ name: trimmed, appliesTo, departmentId: departmentId || undefined, items: toNewItems(drafts) }, { onSuccess: onClose });
      return;
    }
    if (!isDirty) {
      onClose();
      return;
    }
    const { items, removedItemIds } = toSavedItems(drafts, editing);
    updateMut.mutate(
      { id: editing.id, payload: { name: trimmed, departmentId: departmentId || null, items, ...(removedItemIds.length ? { removedItemIds } : {}) } },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal
      hideDescriptionOnPhone
      open
      onClose={requestClose}
      icon={<ListChecks aria-hidden />}
      title={editing ? 'Edit template' : copy ? 'Copy template' : 'New template'}
      description="Steps you add to one task or ticket at a time. For work that repeats by itself, use Recurring Checklists."
      size="2xl"
      footer={(
        <>
          <Button type="button" variant="outline" size="sm" onClick={requestClose} disabled={isPending}>Cancel</Button>
          <Button type="submit" form={FORM_ID} variant="primary" size="sm" isLoading={isPending}>{editing ? 'Save changes' : 'Create template'}</Button>
        </>
      )}
    >
      <form id={FORM_ID} onSubmit={submit} noValidate>
        <fieldset disabled={isPending} className="flex min-w-0 flex-col gap-4 disabled:opacity-60">
          <Input
            id="template-name"
            label="Name"
            value={name}
            maxLength={191}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Daily store opening"
            error={tried && !name.trim() ? 'Give the template a name' : undefined}
            autoFocus={!editing}
            autoComplete="off"
          />

          <div className={editing ? undefined : 'grid gap-4 sm:grid-cols-2'}>
            {!editing && (
              <FormField label="Used on">
                <Segmented label="Used on" options={TARGETS} value={appliesTo} onChange={setAppliesTo} className="w-full [&>button]:flex-1" />
              </FormField>
            )}
            <FormField label="Department" warning={peopleCleared ? 'The people set on the steps were cleared. Pick them again from this department.' : undefined}>
              <Combobox
                value={departmentId}
                onChange={changeDepartment}
                options={departments.map((d) => ({ value: d.id, label: d.name }))}
                emptyOptionLabel="Every department"
                icon={Building2}
                label="Department"
                searchPlaceholder="Search departments…"
              />
            </FormField>
          </div>

          <section className="flex flex-col gap-2" aria-label="Steps">
            <h3 className="flex flex-wrap items-baseline justify-between gap-x-2">
              <span className="t-label">Steps{written > 0 && <span className="font-medium tabular-nums text-text-muted"> {written}</span>}</span>
              <span className="t-meta font-normal text-text-muted">Paste a list to add many</span>
            </h3>
            <div className={STEP_LIST}>
              <SmoothRows label="Steps" items={drafts} rowKey={(draft) => draft.id} className="flex flex-col divide-y divide-border/60">
                {(draft, i) => (
                  <SmoothItem active>
                    <ChecklistItemDraftRow
                      index={i}
                      draft={draft}
                      showDueDate={false}
                      assignableUsers={assignableUsers}
                      assigneeDisabledReason={departmentId ? undefined : 'Pick a department first'}
                      canRemove={savedIds.has(draft.id) ? user?.role === 'ADMIN' : drafts.length > 1}
                      onChange={(patch) => patchDraft(draft.id, patch)}
                      onRemove={() => setDrafts((all) => all.filter((d) => d.id !== draft.id))}
                      onMoveUp={() => setDrafts((all) => moveDraftItem(all, i, 'up'))}
                      onMoveDown={() => setDrafts((all) => moveDraftItem(all, i, 'down'))}
                      canMoveUp={i > 0}
                      canMoveDown={i < drafts.length - 1}
                      autoFocus={draft.id === focusId}
                      onEnter={() => addStep(i)}
                      onPasteLines={(lines) => pasteSteps(i, lines)}
                      error={tried && isBlanked(draft) ? 'Name this step' : undefined}
                    />
                  </SmoothItem>
                )}
              </SmoothRows>
              <AddStepButton onClick={() => addStep()} />
            </div>
          </section>

          {error && <InlineError message={errorMessage(error, "Couldn't save the template. Try again.")} />}
        </fieldset>
      </form>
    </Modal>
  );
};
