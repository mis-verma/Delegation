import { useLiveOnlyAttachments } from '../../lib/useLiveOnlyAttachments';
import { LivePhotoTrigger } from '../checklist/instance/LivePhotoTrigger';
import { useForm, useWatch, Controller, type FieldErrors } from 'react-hook-form';
import { haptic } from '../../lib/haptics';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Ticket as TicketIcon, AlertCircle, Check, FileClock, Type, AlignLeft, Building2, Flag, Camera, Image as ImageIcon, Route, Clock, UserCheck, ShieldQuestion, ListTree, Sparkles, X } from 'lucide-react';

import { Button, Modal, Input, Combobox, ColorIconTile, DepartmentChip, IconChip, NoticeBanner, PriorityChip } from '../../components';
import { useConfirm } from '@/components/confirmDialog';
import { useCreateTicketMutation, useAssignableUsersQuery, useDepartmentsQuery, useDepartmentsWithHeadQuery } from './hook';
import { useCategoriesQuery } from '../settings/hook';
import { buildCategoryIndex, departmentIdOf, hasActiveSubcategory } from './ticketCategoryIndex';
import { buildProblemMatcher, type ProblemMatch } from './ticketRouting';
import { useTagsQuery } from '../tags/hook';
import { LabelsField } from '../tags/LabelsField';
import { DepartmentField } from '../departments/DepartmentField';
import { AssigneeField } from '../assignees/AssigneeField';
import { ticketApi } from '../../api/ticket';
import type { Category, Subcategory } from '../../api/categories';
import type { AssignableUser } from '../../api/users';
import { buildTicketSchema, type TicketFields } from './form/ticketFormSchema';
import { CategoryForm } from '../settings/CategoryForm';
import { DepartmentForm } from '../admin/department/DepartmentForm';
import { AssignmentModeToggle } from './form/AssignmentModeToggle';
import { DueDateField } from './form/DueDateField';
import { FormField, StepHeading } from './form/FormField';
import { FormProgress } from './form/FormProgress';
import { TicketPriorityChipPicker } from './form/TicketPriorityChipPicker';
import { FIELD_TRIGGER_CLASS } from './form/formConstants';
import { hoursUntil, PRIORITY_CONFIG } from './ticketDisplay';
import { TaskDescriptionField } from '../tasks/TaskDescriptionField';
import { StagedFileChips } from '../tasks/StagedFileChips';
import { useAuth } from '../../context/AuthContext';
import { clearKept, readKept, writeKept } from '../../lib/keptForm';
import { OWN_SCOPE_ROLES } from '../../api/auth';
import { errorMessage, invalidateScoreCaches } from '../../lib/queryHelpers';
import type { Draft } from '../../api/drafts';
import { useDeleteDraftMutation, useSaveDraftMutation } from '../drafts/hook';

const QUIET_FIELD_CLASS = 'font-display border-transparent bg-surface-hover/50 hover:bg-surface-hover focus:bg-surface';

const INFO_BOX_CLASS = 'flex flex-col gap-2 p-3 rounded-xl border border-border/60 bg-surface-hover/40';

const pad2 = (n: number) => String(n).padStart(2, '0');
const toDateInput = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const toTimeInput = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

const SUGGEST_DELAY_MS = 400;

const dueHint = (hours: number | null | undefined): string | undefined =>
  hours ? `Due in ${hours % 24 === 0 ? `${hours / 24}d` : `${hours}h`}` : undefined;

const FIELD_ORDER = ['title', 'description', 'categoryId', 'subcategoryId', 'departmentId', 'assigneeId', 'dueDate', 'dueTime', 'startDate'] as const;
const anchorFor = (field: (typeof FIELD_ORDER)[number]) => (field === 'dueTime' || field === 'startDate' ? 'dueDate' : field);

interface TicketFormProps {
  onClose: () => void;
  defaultDueDate?: Date;
  draft?: Draft;
  prefill?: Partial<TicketFields>;
}

export const TicketForm = ({ onClose, defaultDueDate, draft, prefill }: TicketFormProps) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const isVerifier = user?.role === 'PC' || user?.role === 'ADMIN';
  const ownScopeOnly = !!user && OWN_SCOPE_ROLES.includes(user.role);
  const { data: departments } = useDepartmentsQuery();
  const { data: headDepartmentIds } = useDepartmentsWithHeadQuery();
  const { data: categories } = useCategoriesQuery();
  const categoryIndex = useMemo(() => buildCategoryIndex(categories), [categories]);
  const problemMatcher = useMemo(() => buildProblemMatcher(categoryIndex.problems), [categoryIndex]);
  const { data: tags } = useTagsQuery(!ownScopeOnly);
  const mutation = useCreateTicketMutation();
  const saveDraft = useSaveDraftMutation('TICKET');
  const deleteDraft = useDeleteDraftMutation('TICKET');
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState<'category' | 'department' | null>(null);
  const headCanPick = useCallback((departmentId: string | undefined) => !!departmentId, []);
  const subcategoryRequired = useCallback(
    (id: string | undefined) => !!id && hasActiveSubcategory(categoryIndex.byId.get(id)),
    [categoryIndex],
  );
  const schema = useMemo(() => buildTicketSchema({ requirePerson: !ownScopeOnly, headCanPick, subcategoryRequired }), [ownScopeOnly, headCanPick, subcategoryRequired]);
  const formRef = useRef<HTMLFormElement>(null);

  const [autoFocusTitle] = useState(() => !window.matchMedia('(pointer: coarse)').matches);

  const [photos, setPhotos] = useState<File[]>([]);
  const addPhotos = (files: FileList | null) => {
    if (!files || !files.length) return;
    setPhotos(prev => [...prev, ...Array.from(files)]);
  };
  const removePhoto = (index: number) => setPhotos(prev => prev.filter((_, idx) => idx !== index));

  const keptKey = `ticket:${user?.id ?? 'anon'}`;
  const [kept] = useState(() => (draft || prefill ? null : readKept<Partial<TicketFields>>(keptKey)));

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const [initialDue] = useState(() =>
    defaultDueDate && defaultDueDate.getTime() > Date.now()
      ? { dueDate: toDateInput(defaultDueDate), dueTime: toTimeInput(defaultDueDate) }
      : {},
  );

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    subscribe,
    reset,
    formState: { errors, isDirty, submitCount },
  } = useForm<TicketFields>({
    resolver: zodResolver(schema),
    defaultValues: { priority: 'MEDIUM', assignmentMode: 'AUTO', ...initialDue, ...prefill, ...(kept ?? {}), ...(draft?.payload as Partial<TicketFields> | undefined) },
  });

  useEffect(() => {
    if (draft) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribe({
      formState: { values: true },
      callback: ({ values }) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (values.title?.trim() || values.description?.trim()) writeKept(keptKey, values);
          else clearKept(keptKey);
        }, 400);
      },
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [subscribe, draft, keptKey]);

  useEffect(() => {
    if (!kept) return;
    toast.info('Brought back what you were typing.', {
      action: { label: 'Start over', onClick: () => { clearKept(keptKey); reset(); } },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const validateOnChange = submitCount > 0;
  const dirty = isDirty || photos.length > 0;

  const assignmentMode = useWatch({ control, name: 'assignmentMode' });
  const modeChosen = assignmentMode === 'AUTO' || assignmentMode === 'MANUAL';
  const categoryId = useWatch({ control, name: 'categoryId' });
  const titleText = useWatch({ control, name: 'title' });
  const descriptionText = useWatch({ control, name: 'description' });
  const [suggestion, setSuggestion] = useState<ProblemMatch | null>(null);
  const [dismissedProblemId, setDismissedProblemId] = useState<string | null>(null);
  const departmentId = useWatch({ control, name: 'departmentId' });
  const priority = useWatch({ control, name: 'priority' });
  const assigneeId = useWatch({ control, name: 'assigneeId' });
  const tagIds = useWatch({ control, name: 'tagIds' });
  const dueDate = useWatch({ control, name: 'dueDate' });
  const dueTime = useWatch({ control, name: 'dueTime' });
  const { data: assignableUsers, isLoading: isLoadingAssignableUsers } = useAssignableUsersQuery(departmentId || undefined, undefined, undefined, !ownScopeOnly);
  const emptyTeamId = departmentId && !isLoadingAssignableUsers && assignableUsers?.length === 0 ? departmentId : null;
  useEffect(() => {
    setValue('teamEmpty', !!emptyTeamId);
  }, [emptyTeamId, setValue]);

  const subcategoryId = useWatch({ control, name: 'subcategoryId' });
  const [justCreated, setJustCreated] = useState<Category | null>(null);
  const selectedCategory = categoryIndex.byId.get(categoryId ?? '') ?? (justCreated && justCreated.id === categoryId ? justCreated : undefined);

  const categoryPeople = useMemo<AssignableUser[]>(() => (selectedCategory?.assigneeIds ?? []).map(a => {
    const known = assignableUsers?.find(u => u.id === a.id);
    return known ?? { id: a.id, firstName: a.firstName, lastName: a.lastName, email: a.email, role: 'USER', departmentId: null };
  }), [selectedCategory, assignableUsers]);
  const assigneeChoices = categoryPeople.length ? categoryPeople : assignableUsers;

  const lastDepartmentRef = useRef(departmentId);
  const keepAssignee = useRef(false);
  useEffect(() => {
    if (lastDepartmentRef.current === departmentId) return;
    lastDepartmentRef.current = departmentId;
    if (keepAssignee.current) {
      keepAssignee.current = false;
      return;
    }
    if (categoryId) return;
    setValue('assigneeId', '');
  }, [departmentId, categoryId, setValue]);

  const autoTitle = useRef('');
  const autoDescription = useRef('');

  const clearAutoFill = () => {
    if (autoTitle.current && getValues('title') === autoTitle.current) setValue('title', '', { shouldDirty: true });
    if (autoDescription.current && getValues('description') === autoDescription.current) setValue('description', '', { shouldDirty: true });
    autoTitle.current = '';
    autoDescription.current = '';
  };

  const applyOverrides = useCallback((category: Category, subcategory: Subcategory | null) => {
    const opts = { shouldValidate: true, shouldDirty: true };
    const priority = subcategory?.priority ?? category.priority;
    if (priority) setValue('priority', priority, opts);
    setValue('assigneeId', subcategory?.assigneeId ?? category.assigneeIds?.[0]?.id ?? '', opts);
    const tatHours = subcategory?.tatHours ?? category.tatHours;
    if (tatHours) {
      const due = new Date(Date.now() + tatHours * 60 * 60 * 1000);
      setValue('dueDate', toDateInput(due), opts);
      setValue('dueTime', toTimeInput(due), opts);
    }
  }, [setValue]);

  const applyCategory = useCallback((category: Category) => {
    const deptId = departmentIdOf(category);
    const opts = { shouldValidate: true, shouldDirty: true };
    const sameCategory = getValues('categoryId') === category.id;
    if (!sameCategory) setValue('subcategoryId', '', { shouldDirty: true });
    const keptSubcategory = sameCategory ? category.subcategories.find((s) => s.id === getValues('subcategoryId') && s.isActive) ?? null : null;
    const currentTitle = getValues('title') ?? '';
    if (!currentTitle.trim() || currentTitle === autoTitle.current) {
      autoTitle.current = category.name;
      setValue('title', category.name, opts);
    }
    const currentDescription = getValues('description') ?? '';
    if (!currentDescription.trim() || currentDescription === autoDescription.current) {
      autoDescription.current = `Problem: ${category.name}\nWhere: \nSince when: \nWho is affected: `;
      setValue('description', autoDescription.current, opts);
    }
    setValue('categoryId', category.id, opts);
    setValue('departmentId', deptId, opts);
    applyOverrides(category, keptSubcategory);
  }, [getValues, setValue, applyOverrides]);

  useEffect(() => {
    if (getValues('assignmentMode') !== 'AUTO' || getValues('categoryId')) return;
    const timer = window.setTimeout(() => {
      formRef.current?.querySelector<HTMLElement>('[data-field="categoryId"] button')?.focus();
    }, 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const seededAutoFill = useRef(false);
  useEffect(() => {
    if (seededAutoFill.current || !selectedCategory) return;
    seededAutoFill.current = true;
    if (getValues('title') === selectedCategory.name) autoTitle.current = selectedCategory.name;
    const template = `Problem: ${selectedCategory.name}
Where: 
Since when: 
Who is affected: `;
    if (getValues('description') === template) autoDescription.current = template;
  }, [selectedCategory, getValues]);

  const focusField = (field: string, delay = 60) => {
    window.setTimeout(() => {
      formRef.current?.querySelector<HTMLElement>(`[data-field="${field}"] button`)?.focus();
    }, delay);
  };

  const selectSubcategory = (id: string) => {
    setValue('subcategoryId', id, { shouldValidate: true, shouldDirty: true });
    if (selectedCategory) applyOverrides(selectedCategory, selectedCategory.subcategories.find((s) => s.id === id && s.isActive) ?? null);
  };

  const selectCategory = (id: string) => {
    const category = categoryIndex.byId.get(id);
    if (category) {
      applyCategory(category);
      if (hasActiveSubcategory(category) && getValues('subcategoryId') === '') focusField('subcategoryId');
    } else {
      setValue('categoryId', id, { shouldValidate: true, shouldDirty: true });
    }
  };

  useEffect(() => {
    if (assignmentMode !== 'AUTO' || categoryId) return;
    const timer = setTimeout(() => setSuggestion(problemMatcher.match(`${titleText ?? ''} ${descriptionText ?? ''}`)), SUGGEST_DELAY_MS);
    return () => clearTimeout(timer);
  }, [assignmentMode, categoryId, titleText, descriptionText, problemMatcher]);

  const pickProblem = (subcategoryId: string) => {
    const entry = categoryIndex.problemById.get(subcategoryId);
    if (!entry) return;
    applyCategory(entry.category);
    setValue('subcategoryId', entry.subcategory.id, { shouldValidate: true, shouldDirty: true });
    applyOverrides(entry.category, entry.subcategory);
  };

  const sendToDepartment = (yes: boolean) => {
    const opts = { shouldDirty: true };
    clearAutoFill();
    setValue('assignmentMode', yes ? 'MANUAL' : 'AUTO', opts);
    setValue('categoryId', '', opts);
    setValue('subcategoryId', '', opts);
    setValue('departmentId', '', opts);
    setValue('assigneeId', '', opts);
  };

  const pickPerson = (ids: string[]) => {
    const id = ids[0] ?? '';
    setValue('assigneeId', id, { shouldValidate: validateOnChange, shouldDirty: true });
    const person = id ? assigneeChoices?.find((u) => u.id === id) : undefined;
    if (person?.departmentId && !getValues('departmentId')) {
      keepAssignee.current = true;
      setValue('departmentId', person.departmentId, { shouldValidate: validateOnChange, shouldDirty: true });
    }
  };

  const due = dueDate ? new Date(`${dueDate}T${dueTime || '18:00'}`) : null;
  const setDue = (d: Date | null) => {
    const opts = { shouldValidate: validateOnChange, shouldDirty: true };
    setValue('dueDate', d ? toDateInput(d) : '', opts);
    setValue('dueTime', d ? toTimeInput(d) : '', opts);
  };

  const onSubmit = async (data: TicketFields) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);

    const tatHours = data.assignmentMode === 'MANUAL' && data.dueDate && data.dueTime
      ? hoursUntil(new Date(`${data.dueDate}T${data.dueTime}`))
      : undefined;

    let createdId: string;
    try {
      const created = await mutation.mutateAsync({
        title: data.title,
        description: data.description || undefined,
        priority: data.priority,
        assignmentMode: data.assignmentMode,
        categoryId: data.categoryId !== '' ? data.categoryId : undefined,
        subcategoryId: data.assignmentMode === 'AUTO' && data.subcategoryId ? data.subcategoryId : undefined,
        departmentId: data.departmentId !== '' ? data.departmentId : undefined,
        assigneeId: data.assigneeId || undefined,
        tatHours: tatHours ?? (data.assignmentMode === 'AUTO' ? (selectedSubcategory?.tatHours ?? selectedCategory?.tatHours ?? undefined) : undefined),
        startDate: data.assignmentMode === 'MANUAL' && !ownScopeOnly && data.startDate ? new Date(data.startDate.includes('T') ? data.startDate : `${data.startDate}T00:00`).toISOString() : undefined,
        tagIds: !ownScopeOnly && data.tagIds?.length ? data.tagIds : undefined,
      });
      createdId = created.id;
      clearKept(keptKey);
      if (draft) deleteDraft.mutate(draft.id);
    } catch {
      submittingRef.current = false;
      setSubmitting(false);
      return;
    }

    let photosFailed = false;
    if (photos.length) {
      try {
        await ticketApi.uploadAttachments(createdId, photos);
        queryClient.invalidateQueries({ queryKey: ['tickets'] });
        void invalidateScoreCaches(queryClient);
      } catch {
        photosFailed = true;
      }
    }

    const open = { label: 'Open', onClick: () => navigate(`/tickets?open=${createdId}`) };
    if (photosFailed) toast.error("Ticket created. The photos didn't upload, open it and add them again.", { action: open });
    else toast.success('Ticket created', { action: open });
    onClose();
  };

  const onInvalid = (formErrors: FieldErrors<TicketFields>) => {
    haptic('error');
    const first = FIELD_ORDER.find(k => formErrors[k]);
    if (!first) return;
    const anchor = formRef.current?.querySelector<HTMLElement>(`[data-field="${anchorFor(first)}"]`);
    if (!anchor) return;
    anchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
    anchor.querySelector<HTMLElement>('input:not([type="file"]):not([type="hidden"]), textarea, button')?.focus({ preventScroll: true });
  };

  const handleSaveDraft = async () => {
    const values = getValues();
    try {
      await saveDraft.mutateAsync({ id: draft?.id, title: values.title?.trim() ?? '', payload: values as Record<string, unknown> });
    } catch {
      return;
    }
    clearKept(keptKey);
    haptic('success');
    toast.success(photos.length ? 'Draft saved. Photos are not kept in a draft, add them when you send it.' : 'Draft saved', {
      description: 'Find it under Drafts on the Tickets page.',
    });
    onClose();
  };

  const handleCancel = async () => {
    if (dirty && !(await confirm({
      title: 'Discard changes?',
      description: 'What you entered here will be lost.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep editing',
      variant: 'danger',
    }))) return;
    clearKept(keptKey);
    onClose();
  };

  const footer = (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between w-full gap-2 sm:gap-3">
      {mutation.isError ? (
        <p role="alert" className="flex items-start gap-1.5 t-meta font-medium font-display text-danger min-w-0">
          <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden />
          <span className="min-w-0 break-words">{errorMessage(mutation.error, "Couldn't create the ticket. Try again.")}</span>
        </p>
      ) : (
        <FormProgress control={control} requirePerson={!ownScopeOnly} showOnPhone={submitCount > 0} />
      )}

      <div className="flex items-center justify-end gap-2 sm:gap-3 shrink-0">
        <Button type="button" variant="outline" size="sm" onClick={handleCancel} disabled={submitting} className="hidden sm:inline-flex font-display">
          Cancel
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => void handleSaveDraft()} isLoading={saveDraft.isPending} disabled={submitting} className="max-sm:h-11 font-display">
          {!saveDraft.isPending && <FileClock size={15} aria-hidden />}
          {draft ? 'Update draft' : 'Save draft'}
        </Button>
        <Button type="submit" form="ticket-form" variant="primary" size="sm" isLoading={submitting} disabled={saveDraft.isPending || !modeChosen} className="max-sm:flex-1 max-sm:h-11 font-display">
          {!submitting && <Check size={16} strokeWidth={2.5} />}
          {submitting ? (photos.length ? 'Adding photos…' : 'Creating…') : 'Create ticket'}
        </Button>
      </div>
    </div>
  );

  const activeSubcategories = useMemo(() => (selectedCategory?.subcategories ?? []).filter((s) => s.isActive || s.id === subcategoryId), [selectedCategory, subcategoryId]);
  const selectedSubcategory = activeSubcategories.find((s) => s.id === subcategoryId) ?? null;

  const categorySummary = selectedCategory && (
    <div className={INFO_BOX_CLASS}>
      <p className="flex items-center gap-1.5 t-meta font-display font-semibold text-text">
        <Route size={14} className="text-text-light" aria-hidden />
        Goes where "{selectedCategory.name}" sends it
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {selectedCategory.departmentId.name ? <DepartmentChip name={selectedCategory.departmentId.name} /> : null}
        {!ownScopeOnly && (selectedCategory.assigneeIds.length > 0 ? (
          <IconChip
            icon={UserCheck}
            tone="bg-success"
            label={`${[selectedCategory.assigneeIds[0].firstName, selectedCategory.assigneeIds[0].lastName].filter(Boolean).join(' ')}${selectedCategory.assigneeIds.length > 1 ? ` +${selectedCategory.assigneeIds.length - 1}` : ''}`}
            title="Person set for this category"
          />
        ) : (
          <IconChip icon={UserCheck} tone="bg-warning" label="Nobody set yet" />
        ))}
        {selectedSubcategory && <IconChip icon={ListTree} tone="bg-primary-600" label={selectedSubcategory.name} />}
        <IconChip icon={Clock} tone="bg-text-muted" label={(selectedSubcategory?.tatHours ?? selectedCategory.tatHours) ? `Due in ${selectedSubcategory?.tatHours ?? selectedCategory.tatHours} hours` : 'Due in the standard time'} />
        {(selectedSubcategory?.priority ?? selectedCategory.priority) && <PriorityChip meta={PRIORITY_CONFIG[(selectedSubcategory?.priority ?? selectedCategory.priority)!]} />}
      </div>
      <p className="t-meta font-display text-text-muted">
        {ownScopeOnly
          ? (selectedCategory.assigneeIds.length === 0 ? 'The department head gives it to someone, or the team claims it.' : 'Nothing else to choose.')
          : selectedCategory.assigneeIds.length === 0
            ? (assignmentMode === 'AUTO'
              ? 'Nobody is set for this category yet. The department head sets the time, then gives it to someone or lets the team claim it. Switch to Manual to pick a person now.'
              : 'Nobody is set for this category yet. Pick a person below, or leave it open for the team to claim.')
            : assignmentMode === 'AUTO'
              ? 'Nothing else to choose. Switch to Manual for a different person.'
              : 'Filled in for you. You can change the person or the due time.'}
      </p>
    </div>
  );

  const targetDepartmentId = departmentId || (selectedCategory ? departmentIdOf(selectedCategory) : '');
  const isTargetHead = (user?.role === 'MANAGER' || user?.role === 'SENIOR') && user.departmentId === targetDepartmentId;
  const noActiveHead = !!headDepartmentIds && !!targetDepartmentId && !headDepartmentIds.has(targetDepartmentId);
  const needsHeadOk = !!targetDepartmentId && !isTargetHead && !noActiveHead;
  const targetDepartmentName = departments?.find((d) => d.id === targetDepartmentId)?.name;

  const dueError = errors.dueDate?.message ?? errors.dueTime?.message ?? errors.startDate?.message;
  const dueField = (
    <div data-field="dueDate">
      <FormField
        label="Due"
        icon={<Clock size={14} className="text-text-light" />}
        required
        hint={assignmentMode === 'MANUAL' && !assigneeId && departmentId
          ? 'With nobody picked, this sets how long they get, counted from when someone claims it.'
          : 'Pick a quick option or an exact day and time. Quick options are due at 6 PM.'}
        error={dueError}
      >
        <DueDateField
          due={due}
          onDueChange={setDue}
          invalid={!!dueError}
        />
      </FormField>
    </div>
  );

  const categoryOptions = useMemo(
    () => (categories ?? [])
      .filter(c => c.isActive || c.id === categoryId)
      .map(c => ({
        value: c.id,
        label: c.name,
        group: c.departmentId?.name || 'No department',
        hint: dueHint(c.tatHours),
        keywords: c.subcategories.filter((s) => s.isActive).map((s) => s.name),
        lead: <ColorIconTile icon={Route} name={c.name} size="xs" />,
      }))
      .sort((a, b) => (a.group === 'No department' ? 1 : b.group === 'No department' ? -1 : a.group.localeCompare(b.group)) || a.label.localeCompare(b.label)),
    [categories, categoryId],
  );

  const subcategoryOptions = activeSubcategories.map((s) => ({
    value: s.id,
    label: s.name,
    hint: dueHint(s.tatHours ?? selectedCategory?.tatHours ?? null),
    lead: <ColorIconTile icon={ListTree} name={s.name} size="xs" />,
  }));

  const categoryField = (label: string, hint: string, required: boolean) => (
    <div data-field="categoryId">
      <FormField
        label={label}
        icon={<Route size={14} className="text-text-light" />}
        required={required}
        optional={!required}
        hint={hint}
        error={errors.categoryId?.message}
      >
        {suggestion && assignmentMode === 'AUTO' && !categoryId && suggestion.entry.subcategory.id !== dismissedProblemId && (
          <div role="status" className="flex items-center gap-2 rounded-xl border border-primary-500/30 bg-primary-500/5 p-2.5">
            <Sparkles className="size-4 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden />
            <p className="min-w-0 flex-1 t-meta font-display text-text-secondary">
              Looks like <span className="font-semibold text-text">{suggestion.entry.subcategory.name}</span> in {suggestion.entry.category.name}.
            </p>
            <button
              type="button"
              onClick={() => pickProblem(suggestion.entry.subcategory.id)}
              className="min-h-11 shrink-0 cursor-pointer rounded-lg bg-primary-800 px-3 t-meta font-display font-semibold text-white outline-none transition-colors duration-150 hover:bg-primary-700 focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-fine:min-h-9"
            >
              Use it
            </button>
            <button
              type="button"
              aria-label="Dismiss suggestion"
              onClick={() => setDismissedProblemId(suggestion.entry.subcategory.id)}
              className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-fine:size-9"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        )}
        <Combobox
          value={categoryId ?? ''}
          onChange={selectCategory}
          label="Category"
          placeholder="Choose a category"
          searchPlaceholder="Search a problem, like printer or Wi-Fi"
          emptyOptionLabel={required ? 'Choose one' : 'No category'}
          options={categoryOptions}
          onCreateNew={isVerifier ? () => setCreating('category') : undefined}
          createNewLabel="New category"
          className={`w-full ${FIELD_TRIGGER_CLASS} ${errors.categoryId ? 'border-danger/60' : ''}`}
        />
      </FormField>
    </div>
  );

  const subcategoryField = activeSubcategories.length > 0 ? (
    <div data-field="subcategoryId">
      <FormField
        label="Subcategory"
        icon={<ListTree size={14} className="text-text-light" />}
        required
        hint="What kind of problem it is. It can set its own priority, due time and person."
        error={errors.subcategoryId?.message}
      >
        <Combobox
          value={subcategoryId ?? ''}
          onChange={selectSubcategory}
          label="Subcategory"
          placeholder="Choose the problem"
          searchPlaceholder="Search the problem"
          emptyOptionLabel="Choose one"
          options={subcategoryOptions}
          className={`w-full ${FIELD_TRIGGER_CLASS} ${errors.subcategoryId ? 'border-danger/60' : ''}`}
        />
      </FormField>
    </div>
  ) : null;

  const departmentField = (hint: string) => (
    <div data-field="departmentId">
      <FormField
        label="Department"
        icon={<Building2 size={14} className="text-text-light" />}
        required
        hint={hint}
        error={errors.departmentId?.message}
      >
        <DepartmentField
          value={departmentId ?? ''}
          onChange={v => setValue('departmentId', v, { shouldValidate: validateOnChange, shouldDirty: true })}
          departments={departments}
          disabled={!ownScopeOnly && !!selectedCategory}
          onCreateNew={isVerifier ? () => setCreating('department') : undefined}
          className={errors.departmentId ? 'border-danger/60' : ''}
        />
      </FormField>
    </div>
  );

  const autoDueNote = (
    <div className={`${INFO_BOX_CLASS} flex-row items-center`} role="status">
      <Clock size={16} className="shrink-0 text-text-light" aria-hidden />
      <p className="t-meta font-display text-text-secondary">
        {selectedCategory?.tatHours
          ? <>Due in <strong className="font-semibold text-text">{selectedCategory.tatHours} hours</strong>, set by this category.</>
          : 'Due in the standard time set by your admin.'}
      </p>
    </div>
  );

  const whereSection = (step: number) => (
            <section key={`where-${assignmentMode}`} className="view-enter flex flex-col gap-5" aria-label="Where it goes">
              <StepHeading step={step} title="Where it goes" subtitle={assignmentMode === 'AUTO' ? 'Pick a category and the rest fills in for you.' : 'Choose the team, the person and when it is due.'} />

            {needsHeadOk && (
              <NoticeBanner tone="warning" icon={ShieldQuestion}>
                <span className="font-semibold">{targetDepartmentName ? `The ${targetDepartmentName} head checks this first.` : 'The department head checks this first.'}</span> {assigneeId ? 'They confirm the person and set the time.' : 'They set the time, then give it to someone or open it for the team to claim.'} If they decline, you will see why.
              </NoticeBanner>
            )}

            {ownScopeOnly ? (
              assignmentMode === 'AUTO' ? (
                <>
                  {categoryField('What is it about?', 'Pick the closest match. Not listed? Switch to Manual.', true)}
                  {subcategoryField}
                  {categorySummary}
                  {selectedCategory ? null : autoDueNote}
                </>
              ) : (
                <>
                  {departmentField('Which team should handle this?')}
                  {dueField}
                </>
              )
            ) : (
              <>
                {assignmentMode === 'AUTO' && categoryField(
                  'Category',
                  isVerifier
                    ? 'Sends the ticket to the right team and sets the due time.'
                    : "Sends the ticket to the right team and sets the due time. Can't find yours? Ask an admin to add it.",
                  true,
                )}

                {assignmentMode === 'AUTO' && subcategoryField}

                {assignmentMode === 'AUTO' && categorySummary}

                {assignmentMode === 'MANUAL' ? (
                  <>
                    {departmentField('Which team should handle this?')}

                    <div data-field="assigneeId">
                      <FormField
                        label="Person"
                        icon={<UserCheck size={14} className="text-text-light" />}
                        optional={!!departmentId}
                        hint={emptyTeamId && emptyTeamId === departmentId
                          ? 'Nobody is in this team yet, so this is optional. The ticket waits until someone is added.'
                          : !departmentId
                          ? 'Pick a team first to see its people.'
                          : needsHeadOk
                          ? `Optional. Leave it empty and the ${targetDepartmentName ?? 'team'} head sets the time, then gives it to someone or lets the team claim it.`
                          : `Optional. Leave it empty and anyone in ${targetDepartmentName ?? 'the team'} can claim it. Their time starts when they claim.`}
                        error={errors.assigneeId?.message}
                      >
                        <AssigneeField
                          single
                          hideLabel
                          selectedIds={assigneeId ? [assigneeId] : []}
                          onChange={pickPerson}
                          users={assigneeChoices}
                          isLoading={isLoadingAssignableUsers}
                          emptyText={departmentId ? 'Nobody is in this team yet. Pick another team.' : 'No assignable users'}
                        />
                      </FormField>
                    </div>

                    {dueField}
                  </>
                ) : (
                  selectedCategory ? null : autoDueNote
                )}
              </>
            )}
            </section>
  );

  const modeToggle = (
    <AssignmentModeToggle
      frontLine={ownScopeOnly}
      hideLabel
      mode={assignmentMode}
      onChange={(m) => {
        if (m === assignmentMode) return;
        if (ownScopeOnly) {
          sendToDepartment(m === 'MANUAL');
          if (m === 'AUTO') focusField('categoryId');
          return;
        }
        setValue('assignmentMode', m, { shouldDirty: true });
        if (m === 'AUTO') focusField('categoryId');
        if (m === 'AUTO' && selectedCategory) applyCategory(selectedCategory);
        if (m === 'MANUAL') {
          setValue('subcategoryId', '', { shouldDirty: true });
          setValue('categoryId', '', { shouldDirty: true });
          setValue('assigneeId', '', { shouldDirty: true });
          clearAutoFill();
        }
      }}
    />
  );

  return (
    <Modal
      open
      onClose={onClose}
      dirty={dirty}
      size="xl"
      icon={<TicketIcon className="w-5 h-5" />}
      title={draft ? 'Finish draft ticket' : 'New ticket'}
      description={<span className="hidden sm:inline">Choose Auto (the category sets the team, person and due time) or Manual (you choose), then describe the problem.</span>}
      footer={footer}
      bodyClassName="p-0 sm:p-0 overflow-y-auto"
      headerClassName="border-b-0"
      footerClassName="border-t-0"
      closeButtonClassName="sm:hidden"
    >
      <form
        ref={formRef}
        id="ticket-form"
        onSubmit={(e) => handleSubmit(onSubmit, onInvalid)(e)}
        className="flex flex-col gap-7 px-5 pb-4 pt-0 sm:p-6"
        noValidate
      >
        <section className="flex flex-col gap-3" aria-label="How to send it">
          <StepHeading step={1} title="How to route it" subtitle="Auto uses a category to pick the team, person and due time. Manual lets you choose them." />
          {modeToggle}
        </section>

        {modeChosen && (
          <>
            {assignmentMode === 'AUTO' && whereSection(2)}

            {(assignmentMode === 'MANUAL' || !!categoryId) && (
            <section key={`what-${assignmentMode}`} className="view-enter flex flex-col gap-5" aria-label="What happened">
              <StepHeading
                step={assignmentMode === 'AUTO' ? 3 : 2}
                title="What happened"
                subtitle={assignmentMode === 'AUTO' ? 'Filled in from the category. Add the details and change anything you like.' : 'Describe the problem clearly. Photos help.'}
              />

            <div data-field="title">
              <FormField
                label="Title"
                htmlFor="title"
                icon={<Type size={14} className="text-text-light" />}
                required
                hint={assignmentMode === 'AUTO' ? 'Filled from the category. You can change it.' : 'Short and specific: what is wrong and where.'}
                error={errors.title?.message}
              >
                <Input
                  id="title"
                  placeholder="e.g. Card machine at counter 2 not printing"
                  className={errors.title ? 'font-display' : QUIET_FIELD_CLASS}
                  {...register('title')}
                  autoFocus={autoFocusTitle}
                />
              </FormField>
            </div>


            <div data-field="description">
              <FormField
                label="Description"
                htmlFor="description"
                icon={<AlignLeft size={14} className="text-text-light" />}
                required={assignmentMode === 'MANUAL'}
                optional={assignmentMode !== 'MANUAL'}
                hint="What went wrong, when it started and who it affects. Tap the camera to add a photo."
                error={errors.description?.message}
              >
                <Controller
                  control={control}
                  name="description"
                  render={({ field }) => (
                    <TaskDescriptionField
                      id="description"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      rows={5}
                      placeholder="e.g. Since this morning the printer shows an error light and no bills come out. Customers are waiting at the counter."
                      toolbar={<PhotoToolbar onAdd={addPhotos} />}
                      containerClassName={errors.description ? 'border-danger' : 'border-transparent bg-surface-hover/50 focus-within:bg-surface'}
                    >
                      {photos.length > 0 && <StagedFileChips files={photos} onRemove={removePhoto} />}
                    </TaskDescriptionField>
                  )}
                />
              </FormField>
            </div>
            </section>
            )}

            {assignmentMode === 'MANUAL' && whereSection(3)}

            {assignmentMode === 'MANUAL' && (
              <section className="view-enter flex flex-col gap-5" aria-label="Extra details">
                <StepHeading step={4} title="Extra details" subtitle="Optional. Most tickets are Medium." />

                <FormField
                  label="Priority"
                  icon={<Flag size={14} className="text-text-light" />}
                  hint="Critical means work has stopped. Medium is the usual choice."
                >
                  <TicketPriorityChipPicker fullWidth value={priority} onChange={v => setValue('priority', v, { shouldDirty: true })} />
                </FormField>

                {!ownScopeOnly && (
                  <LabelsField
                    tags={tags ?? []}
                    selectedIds={tagIds ?? []}
                    onChange={v => setValue('tagIds', v, { shouldDirty: true })}
                    canCreate={isVerifier}
                  />
                )}
              </section>
            )}
          </>
        )}
      </form>

      {creating === 'category' && (
        <CategoryForm
          onClose={() => setCreating(null)}
          onCreated={(created) => { setJustCreated(created); applyCategory(created); }}
        />
      )}
      {creating === 'department' && (
        <DepartmentForm
          nested
          onClose={() => setCreating(null)}
          onCreated={(created) => setValue('departmentId', created.id, { shouldValidate: true, shouldDirty: true })}
        />
      )}
    </Modal>
  );
};

const PhotoToolbar = ({ onAdd }: { onAdd: (files: FileList | null) => void }) => {
  const liveOnly = useLiveOnlyAttachments();
  const galleryRef = useRef<HTMLInputElement>(null);
  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    onAdd(e.target.files);
    e.target.value = '';
  };
  const btn = 'flex items-center justify-center size-8 pointer-coarse:size-11 rounded-lg text-text-light hover:text-text hover:bg-surface-hover transition-colors cursor-pointer shrink-0';
  return (
    <div className="flex items-center gap-0.5">
      <input ref={galleryRef} type="file" accept="image/*" multiple className="hidden" onChange={handle} />
      <LivePhotoTrigger className={btn} onFiles={onAdd}>
        <Camera size={15} aria-label="Take photo" />
      </LivePhotoTrigger>
      {!liveOnly && <button type="button" title="Add photo from gallery" aria-label="Add photo from gallery" className={btn} onClick={() => galleryRef.current?.click()}>
        <ImageIcon size={15} />
      </button>}
    </div>
  );
};
