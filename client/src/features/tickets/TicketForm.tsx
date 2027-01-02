import { useLiveOnlyAttachments } from '../../lib/useLiveOnlyAttachments';
import { LivePhotoTrigger } from '../checklist/instance/LivePhotoTrigger';
import { useForm, useWatch, Controller, type FieldErrors } from 'react-hook-form';
import { haptic } from '../../lib/haptics';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertCircle, FileClock, Camera, Image as ImageIcon, UserCheck, Lightbulb, X } from 'lucide-react';

import { Button, Modal, Input, Combobox, ColorIconTile, DatePicker, DepartmentChip, IconChip, PriorityChip } from '../../components';
import { useIsPhone } from '../../lib/useMediaQuery';
import { leadsDepartment } from '../../lib/departmentHead';
import { useCreateTicketMutation, useAssignableUsersQuery, useDepartmentsQuery, useDepartmentsWithHeadQuery } from './hook';
import { hoursText } from '../settings/categoryChoices';
import { useCategoriesQuery } from '../settings/hook';
import { buildCategoryIndex, hasActiveSubcategory, ticketDefaultsFor } from './ticketCategoryIndex';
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
import { FormField, FormGroup } from '../../components/form';
import { missingTicketFields } from './form/missingTicketFields';
import { PhoneNewTicket } from './phone/form/PhoneNewTicket';
import { ticketRoute } from './phone/phoneTicketDisplay';
import { FormProgress } from './form/FormProgress';
import { TicketPriorityChipPicker } from './form/TicketPriorityChipPicker';
import { autoTitleFor } from './form/autoTitle';
import { categoryIconOf } from '../../lib/labelIcons';
import { hoursUntil, PRIORITY_CONFIG } from './ticketDisplay';
import { TaskDescriptionField } from '../tasks/TaskDescriptionField';
import { StagedFileChips } from '../../components/attachmentGrid';
import { useAuth } from '../../context/AuthContext';
import { clearKept, readKept, writeKept } from '../../lib/keptForm';
import { OWN_SCOPE_ROLES } from '../../api/auth';
import { errorMessage, invalidateScoreCaches } from '../../lib/queryHelpers';
import type { Draft } from '../../api/drafts';
import { useDeleteDraftMutation, useSaveDraftMutation } from '../drafts/hook';

const pad2 = (n: number) => String(n).padStart(2, '0');
const toDateInput = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const toTimeInput = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

const SUGGEST_DELAY_MS = 400;

const dueHint = (hours: number | null | undefined, lead = 'Due in'): string | undefined =>
  hours ? `${lead} ${hoursText(hours)}` : undefined;

const FIELD_ORDER = ['categoryId', 'subcategoryId', 'departmentId', 'assigneeId', 'dueDate', 'dueTime', 'startDate', 'title', 'description'] as const;
const anchorFor = (field: (typeof FIELD_ORDER)[number]) => (field === 'dueTime' || field === 'startDate' ? 'dueDate' : field);

interface TicketFormProps {
  onClose: () => void;
  defaultDueDate?: Date;
  draft?: Draft;
  prefill?: Partial<TicketFields>;
}

export const TicketForm = ({ onClose, defaultDueDate, draft, prefill }: TicketFormProps) => {
  const { user } = useAuth();
  const isPhone = useIsPhone();
  const navigate = useNavigate();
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
  const [newDepartmentName, setNewDepartmentName] = useState('');
  const createDepartment = (name: string) => {
    setNewDepartmentName(name);
    setCreating('department');
  };
  const subcategoryRequired = useCallback(
    (id: string | undefined) => !!id && hasActiveSubcategory(categoryIndex.byId.get(id)),
    [categoryIndex],
  );
  const schema = useMemo(() => buildTicketSchema({ subcategoryRequired }), [subcategoryRequired]);
  const formRef = useRef<HTMLFormElement>(null);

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

  const basePriority = prefill?.priority ?? 'MEDIUM';
  const withText = (values: Partial<TicketFields>) => ({ ...values, title: values.title ?? '', description: values.description ?? '' });
  const blankValues = withText({ priority: basePriority, assignmentMode: 'AUTO', ...initialDue, ...prefill });

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    subscribe,
    reset,
    clearErrors,
    formState: { errors, isDirty, submitCount },
  } = useForm<TicketFields>({
    resolver: zodResolver(schema),
    shouldFocusError: false,
    defaultValues: withText({ ...blankValues, ...(kept ?? {}), ...(draft?.payload as Partial<TicketFields> | undefined) }),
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

  const [restored, setRestored] = useState(!!kept);
  useEffect(() => {
    if (!kept) return;
    toast.info('Brought back what you were typing.', {
      action: { label: 'Start over', onClick: () => { clearKept(keptKey); setRestored(false); reset(blankValues); } },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const validateOnChange = submitCount > 0;
  const dirty = isDirty || restored || photos.length > 0;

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

  const subcategoryId = useWatch({ control, name: 'subcategoryId' });
  const [justCreated, setJustCreated] = useState<Category | null>(null);
  const selectedCategory = categoryIndex.byId.get(categoryId ?? '') ?? (justCreated && justCreated.id === categoryId ? justCreated : undefined);

  const categoryPeople = useMemo<AssignableUser[]>(() => (selectedCategory?.assigneeIds ?? []).map(a => {
    const known = assignableUsers?.find(u => u.id === a.id);
    return known ?? { id: a.id, firstName: a.firstName, lastName: a.lastName, email: a.email, role: 'USER', departmentId: null };
  }), [selectedCategory, assignableUsers]);

  const lastDepartmentRef = useRef(departmentId);
  const keepAssignee = useRef(false);
  useEffect(() => {
    if (lastDepartmentRef.current === departmentId) return;
    lastDepartmentRef.current = departmentId;
    if (keepAssignee.current) {
      keepAssignee.current = false;
      return;
    }
    setValue('assigneeId', '');
  }, [departmentId, setValue]);

  const autoTitle = useRef('');
  const autoDescription = useRef('');
  const autoDueDate = useRef('');
  const autoTeam = useRef('');

  const clearAutoFill = () => {
    if (autoTitle.current && getValues('title') === autoTitle.current) setValue('title', '', { shouldDirty: true });
    if (autoDescription.current && getValues('description') === autoDescription.current) setValue('description', '', { shouldDirty: true });
    autoTitle.current = '';
    autoDescription.current = '';
  };

  const applyOverrides = useCallback((category: Category, subcategory: Subcategory | null) => {
    const opts = { shouldValidate: true, shouldDirty: true };
    const { departmentId, assigneeId, tatHours, priority } = ticketDefaultsFor(category, subcategory);
    // On a phone Manual asks for the team first, so a category added after it must not replace what was picked.
    const teamNow = getValues('departmentId');
    const keepPicked = isPhone && getValues('assignmentMode') === 'MANUAL' && !!teamNow && teamNow !== autoTeam.current;
    if (!keepPicked) {
      autoTeam.current = departmentId;
      if (teamNow !== departmentId) keepAssignee.current = true;
      setValue('departmentId', departmentId, opts);
      setValue('priority', priority ?? basePriority, opts);
      setValue('assigneeId', assigneeId ?? '', opts);
    }
    // Auto keeps the due time empty and says what the category allows. Manual needs one, so it starts there unless one was picked.
    if (tatHours && getValues('assignmentMode') === 'MANUAL' && (!getValues('dueDate') || getValues('dueDate') === autoDueDate.current)) {
      const due = new Date(Date.now() + tatHours * 60 * 60 * 1000);
      autoDueDate.current = toDateInput(due);
      // The time goes in first: the day's check reads both, and must not see the old time.
      setValue('dueTime', toTimeInput(due), { shouldDirty: true });
      setValue('dueDate', autoDueDate.current, opts);
    }
  }, [getValues, setValue, basePriority, isPhone]);

  const applyCategory = useCallback((category: Category) => {
    const opts = { shouldValidate: true, shouldDirty: true };
    const sameCategory = getValues('categoryId') === category.id;
    if (!sameCategory) setValue('subcategoryId', '', { shouldDirty: true });
    const keptSubcategory = sameCategory ? category.subcategories.find((s) => s.id === getValues('subcategoryId') && s.isActive) ?? null : null;
    const currentTitle = getValues('title') ?? '';
    if (!currentTitle.trim() || currentTitle === autoTitle.current) {
      autoTitle.current = autoTitleFor(category.name);
      setValue('title', autoTitle.current, opts);
    }
    const currentDescription = getValues('description') ?? '';
    // On a phone the field asks "Where, and since when?" itself, so there is no template to clear.
    if (!isPhone && (!currentDescription.trim() || currentDescription === autoDescription.current)) {
      autoDescription.current = `Problem: ${category.name}\nWhere: \nSince when: \nWho is affected: `;
      setValue('description', autoDescription.current, opts);
    }
    setValue('categoryId', category.id, opts);
    applyOverrides(category, keptSubcategory);
  }, [getValues, setValue, applyOverrides, isPhone]);

  useEffect(() => {
    if (isPhone || getValues('assignmentMode') !== 'AUTO' || getValues('categoryId')) return;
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
    if (getValues('title') === autoTitleFor(selectedCategory.name)) autoTitle.current = autoTitleFor(selectedCategory.name);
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
      setValue('subcategoryId', '', { shouldValidate: true, shouldDirty: true });
      clearAutoFill();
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

  const switchMode = (mode: TicketFields['assignmentMode']) => {
    if (mode === assignmentMode) return;
    const opts = { shouldDirty: true };
    clearAutoFill();
    autoTeam.current = '';
    setValue('assignmentMode', mode, opts);
    setValue('categoryId', '', opts);
    setValue('subcategoryId', '', opts);
    setValue('departmentId', prefill?.departmentId ?? '', opts);
    setValue('assigneeId', '', opts);
    setValue('priority', basePriority, opts);
    setValue('dueDate', initialDue.dueDate ?? '', opts);
    setValue('dueTime', initialDue.dueTime ?? '', opts);
    clearErrors();
    if (!isPhone) focusField(mode === 'AUTO' ? 'categoryId' : 'departmentId');
  };

  const pickPerson = (ids: string[]) => {
    const id = ids[0] ?? '';
    setValue('assigneeId', id, { shouldValidate: validateOnChange, shouldDirty: true });
    const person = id ? assignableUsers?.find((u) => u.id === id) : undefined;
    if (person?.departmentId && !getValues('departmentId')) {
      keepAssignee.current = true;
      setValue('departmentId', person.departmentId, { shouldValidate: validateOnChange, shouldDirty: true });
    }
  };

  const due = dueDate ? new Date(`${dueDate}T${dueTime || '18:00'}`) : null;
  const setDue = (d: Date | null) => {
    const opts = { shouldValidate: validateOnChange, shouldDirty: true };
    setValue('dueTime', d ? toTimeInput(d) : '', { shouldDirty: true });
    setValue('dueDate', d ? toDateInput(d) : '', opts);
  };

  const onSubmit = async (data: TicketFields) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);

    const tatHours = data.dueDate && data.dueTime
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
        subcategoryId: data.categoryId && data.subcategoryId ? data.subcategoryId : undefined,
        departmentId: data.departmentId !== '' ? data.departmentId : undefined,
        // In Manual an empty person means "anyone in the team", not "use the category's person".
        assigneeId: data.assigneeId || (data.assignmentMode === 'MANUAL' ? null : undefined),
        tatHours: tatHours ?? (data.assignmentMode === 'AUTO' ? summary?.tatHours ?? undefined : undefined),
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
    (anchor.matches('input') ? anchor : anchor.querySelector<HTMLElement>('input:not([type="file"]):not([type="hidden"]), textarea, button'))?.focus({ preventScroll: true });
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

  const discard = () => {
    clearKept(keptKey);
    onClose();
  };


  const activeSubcategories = useMemo(() => (selectedCategory?.subcategories ?? []).filter((s) => s.isActive || s.id === subcategoryId), [selectedCategory, subcategoryId]);
  const selectedSubcategory = activeSubcategories.find((s) => s.id === subcategoryId) ?? null;

  const summary = selectedCategory ? ticketDefaultsFor(selectedCategory, selectedSubcategory) : null;
  const summaryPersonId = summary?.assigneeId;
  const summaryDepartmentName = departments?.find((d) => d.id === summary?.departmentId)?.name ?? selectedCategory?.departmentId.name;
  const summaryPerson = summaryPersonId ? [...categoryPeople, ...(assignableUsers ?? [])].find((u) => u.id === summaryPersonId) : undefined;
  const summaryPersonName = [summaryPerson?.firstName, summaryPerson?.lastName].filter(Boolean).join(' ') || 'Person already set';
  const summaryTatHours = summary?.tatHours;

  const targetDepartmentId = (assignmentMode === 'MANUAL' && departmentId) || summary?.departmentId || '';
  const isTargetHead = leadsDepartment(user, targetDepartmentId);
  const noActiveHead = !!headDepartmentIds && !!targetDepartmentId && !headDepartmentIds.has(targetDepartmentId);
  const needsHeadOk = !!targetDepartmentId && !isTargetHead && !noActiveHead;
  const targetDepartmentName = departments?.find((d) => d.id === targetDepartmentId)?.name;

  const headNote = needsHeadOk && (
    <>
      <span className="font-semibold text-text">{targetDepartmentName ? `The ${targetDepartmentName} head checks this first` : 'The department head checks this first'}</span>
      {assigneeId ? ' and confirms the person and time.' : ', sets the time, then gives it to someone or lets the team claim it.'}
    </>
  );

  const dueError = errors.dueDate?.message ?? errors.dueTime?.message ?? errors.startDate?.message;
  const dueField = (
    <FormField name="dueDate" label="Due" error={dueError}>
      <DatePicker
        due
        value={due}
        onChange={setDue}
        minDate={new Date()}
        invalid={!!dueError}
        placeholder={assignmentMode === 'AUTO' ? (summaryTatHours ? `Standard time, ${hoursText(summaryTatHours)}` : 'Standard time') : 'Choose a due day'}
      />
    </FormField>
  );

  const categoryOptions = useMemo(
    () => (categories ?? [])
      .filter(c => c.isActive || c.id === categoryId)
      .map(c => ({
        value: c.id,
        label: c.name,
        group: c.departmentId?.name || 'No department',
        hint: dueHint(c.tatHours, isPhone ? 'Usually' : undefined),
        keywords: c.subcategories.filter((s) => s.isActive).map((s) => s.name),
        lead: <ColorIconTile icon={categoryIconOf(c)} name={c.name} size={isPhone ? 'md' : 'xs'} className={isPhone ? 'rounded-full' : undefined} />,
      }))
      .sort((a, b) => (a.group === 'No department' ? 1 : b.group === 'No department' ? -1 : a.group.localeCompare(b.group)) || a.label.localeCompare(b.label)),
    [categories, categoryId, isPhone],
  );

  const subcategoryOptions = activeSubcategories.map((s) => ({
    value: s.id,
    label: s.name,
    hint: dueHint(s.tatHours ?? selectedCategory?.tatHours ?? null, isPhone ? 'Usually' : undefined),
    lead: isPhone ? undefined : <ColorIconTile icon={categoryIconOf({ name: s.name })} name={s.name} size="xs" />,
  }));

  const suggested = suggestion && assignmentMode === 'AUTO' && !categoryId && suggestion.entry.subcategory.id !== dismissedProblemId && (
    <div role="status" className="flex items-center gap-2 rounded-2xl bg-primary-500/10 py-1.5 pr-1.5 pl-4">
      <Lightbulb className="size-4 shrink-0 text-primary-600 dark:text-primary-300" aria-hidden />
      <p className="min-w-0 flex-1 t-meta text-text-secondary">
        Looks like <span className="font-semibold text-text">{suggestion.entry.subcategory.name}</span> in {suggestion.entry.category.name}.
      </p>
      <Button type="button" variant="outline" size="sm" onClick={() => pickProblem(suggestion.entry.subcategory.id)}>Use it</Button>
      <button
        type="button"
        aria-label="Dismiss suggestion"
        onClick={() => setDismissedProblemId(suggestion.entry.subcategory.id)}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-fine:size-9"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );

  const categoryField = (
    <FormField name="categoryId" label="Category" error={errors.categoryId?.message}>
      <Combobox
        value={categoryId ?? ''}
        onChange={selectCategory}
        label="Category"
        placeholder="Choose a category"
        searchPlaceholder="Search, like printer or Wi-Fi"
        emptyOptionLabel={assignmentMode === 'AUTO' ? undefined : 'No category'}
        options={categoryOptions}
        onCreateNew={isVerifier ? () => setCreating('category') : undefined}
        createNewLabel="New category"
      />
    </FormField>
  );

  const subcategoryField = activeSubcategories.length > 0 && (
    <FormField name="subcategoryId" label="Subcategory" error={errors.subcategoryId?.message}>
      <Combobox
        value={subcategoryId ?? ''}
        onChange={selectSubcategory}
        label="Subcategory"
        placeholder="Choose the problem"
        searchPlaceholder="Search the problem"
        options={subcategoryOptions}
      />
    </FormField>
  );

  const autoNote = !selectedCategory
    ? isVerifier ? undefined : ownScopeOnly ? 'Pick the closest match. Not listed? Switch to Manual.' : "Can't find yours? Ask an admin to add it."
    : headNote || (!summaryPersonId && `Anyone in the team can claim it.${ownScopeOnly ? '' : ' Switch to Manual to pick a person now.'}`);
  const manualNote = headNote || (ownScopeOnly || !departmentId || assigneeId ? undefined
    : emptyTeamId === departmentId ? 'Nobody is in this team yet. The ticket waits until someone is added.'
    : `With no person, anyone in ${targetDepartmentName ?? 'the team'} can claim it, and the time starts then.`);

  const whereSection = assignmentMode === 'AUTO' ? (
    <FormGroup title="Where it goes" note={autoNote}>
      {categoryField}
      {subcategoryField}
      {selectedCategory && dueField}
      {selectedCategory && (
        <FormField label="Goes to">
          <div className="flex flex-wrap items-center gap-1.5 py-2">
            {summaryDepartmentName ? <DepartmentChip name={summaryDepartmentName} /> : null}
            {!ownScopeOnly && (summaryPersonId
              ? <IconChip icon={UserCheck} tone="bg-success-strong" label={summaryPersonName} title="Person this ticket goes to" />
              : <IconChip icon={UserCheck} tone="bg-solid-muted" label="Nobody set yet" />
            )}
            <PriorityChip meta={PRIORITY_CONFIG[priority]} />
          </div>
        </FormField>
      )}
    </FormGroup>
  ) : (
    <FormGroup title="Where it goes" note={manualNote}>
      {categoryField}
      {subcategoryField}
      <FormField name="departmentId" label="Department" error={errors.departmentId?.message}>
        <DepartmentField
          value={departmentId ?? ''}
          onChange={v => setValue('departmentId', v, { shouldValidate: validateOnChange, shouldDirty: true })}
          departments={departments}
          onCreateNew={isVerifier ? createDepartment : undefined}
        />
      </FormField>
      {!ownScopeOnly && !!departmentId && (
        <FormField name="assigneeId" label="Person" error={errors.assigneeId?.message}>
          <AssigneeField
            single
            hideLabel
            selectedIds={assigneeId ? [assigneeId] : []}
            onChange={pickPerson}
            users={assignableUsers}
            isLoading={isLoadingAssignableUsers}
            emptyText="Nobody is in this team yet. Pick another team."
          />
        </FormField>
      )}
      {dueField}
      <FormField stack label="Priority">
        <TicketPriorityChipPicker fullWidth value={priority} onChange={v => setValue('priority', v, { shouldDirty: true })} />
      </FormField>
      {!ownScopeOnly && (isVerifier || !!tags?.length) && (
        <FormField label="Labels">
          <LabelsField hideHeading tags={tags ?? []} selectedIds={tagIds ?? []} onChange={v => setValue('tagIds', v, { shouldDirty: true })} canCreate={isVerifier} />
        </FormField>
      )}
    </FormGroup>
  );

  const creators = (
    <>
      {creating === 'category' && (
        <CategoryForm
          onClose={() => setCreating(null)}
          onCreated={(created) => { setJustCreated(created); applyCategory(created); }}
        />
      )}
      {creating === 'department' && (
        <DepartmentForm
          nested
          prefillName={newDepartmentName}
          onClose={() => setCreating(null)}
          onCreated={(created) => setValue('departmentId', created.id, { shouldValidate: true, shouldDirty: true })}
        />
      )}
    </>
  );

  if (isPhone) {
    const auto = assignmentMode !== 'MANUAL';
    const phoneWords = (text: string) => text.replace('subcategory', 'problem').replace('department', 'team').replace('title', 'what is wrong').replace('description', 'details');
    const errorOf = (message: string | undefined) => message && phoneWords(message);
    const personId = auto ? summaryPersonId : assigneeId;
    const taker = ownScopeOnly || !personId ? null
      : auto ? summaryPersonName.split(' ')[0] : assignableUsers?.find((u) => u.id === personId)?.firstName ?? null;
    const goesTo = targetDepartmentName ?? (auto ? summaryDepartmentName : undefined);
    // A problem can change the team, so nothing is shown as picked until it is chosen too.
    const decided = auto ? !!categoryId && !(subcategoryRequired(categoryId) && !subcategoryId) : !!departmentId;
    return (
      <PhoneNewTicket
        formRef={formRef}
        control={control}
        onSubmit={(e) => void handleSubmit(onSubmit, onInvalid)(e)}
        isDraft={!!draft}
        mode={auto ? 'AUTO' : 'MANUAL'}
        onMode={switchMode}
        errors={{
          title: errors.title?.message,
          description: errors.description?.message,
          categoryId: errorOf(errors.categoryId?.message),
          subcategoryId: errorOf(errors.subcategoryId?.message),
          departmentId: errorOf(errors.departmentId?.message),
          dueDate: dueError,
        }}
        photos={{ list: photos, onAdd: addPhotos, onRemove: removePhoto }}
        suggestion={suggestion && auto && !categoryId
          ? { text: `${suggestion.entry.category.name}, ${suggestion.entry.subcategory.name}`, onUse: () => pickProblem(suggestion.entry.subcategory.id) }
          : null}
        category={{
          value: categoryId ?? '',
          options: categoryOptions,
          hasProblems: (id) => hasActiveSubcategory(categoryIndex.byId.get(id)),
          onChange: selectCategory,
          onCreateNew: isVerifier ? () => setCreating('category') : undefined,
        }}
        problem={{ value: subcategoryId ?? '', options: subcategoryOptions, onChange: selectSubcategory }}
        team={{
          value: departmentId ?? '',
          departments,
          onChange: (id) => setValue('departmentId', id, { shouldValidate: validateOnChange, shouldDirty: true }),
          onCreateNew: isVerifier ? () => createDepartment('') : undefined,
        }}
        person={ownScopeOnly ? null : { value: assigneeId ?? '', users: assignableUsers, isLoading: isLoadingAssignableUsers, onChange: pickPerson }}
        due={{ value: due, onChange: setDue, usual: auto ? (summaryTatHours ? hoursText(summaryTatHours) : 'Usual time') : undefined }}
        priority={{ value: priority, onChange: (v) => setValue('priority', v, { shouldDirty: true }) }}
        labels={ownScopeOnly ? null : { tags: tags ?? [], ids: tagIds ?? [], onChange: (v) => setValue('tagIds', v, { shouldDirty: true }), canCreate: isVerifier }}
        picked={auto && decided ? { team: goesTo, person: ownScopeOnly ? undefined : summaryPersonId ? summaryPersonName : null } : null}
        route={decided && goesTo ? ticketRoute({ team: goesTo, headFirst: needsHeadOk, taker }) : null}
        missing={missingTicketFields({ title: titleText, description: descriptionText, assignmentMode, categoryId, subcategoryId, departmentId, dueDate, dueTime }, subcategoryRequired).map(phoneWords)}
        tried={submitCount > 0}
        failure={mutation.isError ? errorMessage(mutation.error, "Couldn't create the ticket. Try again.") : undefined}
        busy={submitting ? 'create' : saveDraft.isPending ? 'draft' : null}
        dirty={dirty}
        onSaveDraft={() => void handleSaveDraft()}
        onDiscard={discard}
      >
        {creators}
      </PhoneNewTicket>
    );
  }

  return (
    <Modal
      open
      onClose={discard}
      dirty={dirty}
      size="lg"
      draggable
      title={draft ? 'Finish draft ticket' : 'New ticket'}
      description="Pick how it is routed, then describe the problem."
      submit={{ label: 'Create', spokenLabel: 'Create ticket', form: 'ticket-form', isLoading: submitting, disabled: saveDraft.isPending || !modeChosen }}
      footerNote={mutation.isError ? (
        <p role="alert" className="flex items-start gap-1.5 font-medium text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{errorMessage(mutation.error, "Couldn't create the ticket. Try again.")}</span>
        </p>
      ) : (
        <FormProgress control={control} subcategoryRequired={subcategoryRequired} showOnPhone={submitCount > 0} />
      )}
      footer={(
        <Button variant="outline" onClick={() => void handleSaveDraft()} isLoading={saveDraft.isPending} disabled={submitting}>
          {!saveDraft.isPending && <FileClock aria-hidden />}
          {draft ? 'Update draft' : 'Save draft'}
        </Button>
      )}
      contentClassName="sm:h-[min(90dvh,44rem)]"
    >
      <form
        ref={formRef}
        id="ticket-form"
        onSubmit={(e) => handleSubmit(onSubmit, onInvalid)(e)}
        className="flex flex-col gap-5"
        noValidate
      >
        <AssignmentModeToggle frontLine={ownScopeOnly} mode={assignmentMode} onChange={switchMode} />
        {suggested}
        {modeChosen && whereSection}
        {modeChosen && (
          <FormGroup title="What happened" note={assignmentMode === 'AUTO' && !categoryId && 'The title fills in when you pick a category. You can change it.'}>
            <Input id="title" data-writing-help="on" data-field="title" label="Title" placeholder="e.g. Card machine at counter 2 not printing" autoComplete="off" error={errors.title?.message} {...register('title')} />
            <FormField stack name="description" htmlFor="description" label="Details" error={errors.description?.message}>
              <Controller
                control={control}
                name="description"
                render={({ field }) => (
                  <TaskDescriptionField
                    id="description"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    rows={3}
                    placeholder={`${assignmentMode === 'MANUAL' ? '' : 'Optional. '}What is wrong, since when, and who is waiting?`}
                    toolbar={<PhotoToolbar onAdd={addPhotos} />}
                  >
                    {photos.length > 0 && <StagedFileChips files={photos} onRemove={removePhoto} />}
                  </TaskDescriptionField>
                )}
              />
            </FormField>
          </FormGroup>
        )}
      </form>

      {creators}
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
        <Camera size={16} aria-label="Take photo" />
      </LivePhotoTrigger>
      {!liveOnly && <button type="button" title="Add photo from gallery" aria-label="Add photo from gallery" className={btn} onClick={() => galleryRef.current?.click()}>
        <ImageIcon size={16} />
      </button>}
    </div>
  );
};
