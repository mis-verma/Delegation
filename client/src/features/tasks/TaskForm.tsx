import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { clearKept, readKept, writeKept } from '../../lib/keptForm';
import { haptic } from '../../lib/haptics';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { endOfDay } from './taskDisplay';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { FileEdit, AlertCircle } from 'lucide-react';
import { Input, Modal, DatePicker, Button, useConfirm } from '../../components';
import type { DateRangeValue } from '../../components';
import { useCreateTaskWithAttachmentsMutation, useAssignableUsersQuery } from './hook';
import { assignableUsersQueryOptions } from '../tickets/hook';
import type { AssignableUser } from '../../api/users';
import { useTagsQuery } from '../tags/hook';
import { LabelsField } from '../tags/LabelsField';
import { TaskDescriptionField } from './TaskDescriptionField';
import { AttachFilesToolbar } from './AttachFilesToolbar';
import { StagedFileChips } from '../../components/attachmentGrid';
import { leadsDepartment } from '../../lib/departmentHead';
import { useDepartmentsQuery, useDepartmentsWithHeadQuery } from '../tickets/hook';
import { useAuth } from '../../context/AuthContext';
import { OWN_SCOPE_ROLES } from '../../api/auth';
import type { Task } from '../../api/task';
import { DepartmentField } from '../departments/DepartmentField';
import { DepartmentForm } from '../admin/department/DepartmentForm';
import { AssigneeField } from '../assignees/AssigneeField';
import { TaskPriorityChipPicker } from './TaskPriorityChipPicker';
import { TaskFormProgress } from './form/TaskFormProgress';
import { FormField, FormGroup } from '../../components/form';
import { errorMessage } from '../../lib/queryHelpers';
import { PhoneNewTask } from './phone/form/PhoneNewTask';
import { useIsPhone } from '../../lib/useMediaQuery';
import { RepeatPicker } from './recurrence/RepeatPicker';
import { createRepeatDraft, dateKeyOf, draftToRule, type RepeatDraft } from './recurrence/repeatDraft';

const baseSchema = z.object({
  title:        z.string().trim().min(1, 'Title is required'),
  description:  z.string().optional(),
  priority:     z.enum(['low', 'medium', 'high']),
  departmentId: z.string().optional().or(z.literal('')),
});

export type TaskFields = z.infer<typeof baseSchema>;

const ERROR_ID = 'task-form-error';
/** The same row on a phone (its id) and on a wide screen (its name). */
const DEPARTMENT_FIELD_ID = 'task-form-department';
const DEPARTMENT_ROW = 'departmentId';

const focusDepartmentField = () => {
  const field = document.querySelector<HTMLElement>(`#${DEPARTMENT_FIELD_ID}, #task-form [data-field="${DEPARTMENT_ROW}"]`);
  field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  field?.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
};


/** A day picked with no time means the end of that day, as the delegation form has always done. */
const dueMomentOf = (day: Date | null): Date | undefined =>
  day ? (day.getHours() || day.getMinutes() ? day : endOfDay(day)) : undefined;

const repeatSavedMessage = (count: number) => `Repeat set up · ${count} ${count === 1 ? 'delegation' : 'delegations'}`;
interface TaskFormProps {
  onClose: () => void;
  onCreated?: (task: Task) => void;
  defaultDueDate?: Date;
  prefill?: { title: string; description: string | null; priority: 'low' | 'medium' | 'high'; departmentId: string | null };
}

export const TaskForm = ({ onClose, onCreated, defaultDueDate, prefill }: TaskFormProps) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const isVerifier = user?.role === 'PC' || user?.role === 'ADMIN';
  const ownScopeOnly = !!user && OWN_SCOPE_ROLES.includes(user.role);
  const startsOnOwnDepartment = ownScopeOnly || (user?.role === 'MANAGER' || user?.role === 'SENIOR');
  const mutation = useCreateTaskWithAttachmentsMutation();
  const isPhone = useIsPhone();
  const [creatingDepartment, setCreatingDepartment] = useState<string | null>(null);
  const { data: allAssignable, isLoading: isLoadingAllUsers } = useAssignableUsersQuery();
  const { data: departments, isLoading: isLoadingDepts } = useDepartmentsQuery();
  const { data: headDepartmentIds } = useDepartmentsWithHeadQuery();
  const { data: tags } = useTagsQuery();
  const keptKey = `delegation:${user?.id ?? 'anon'}`;
  const [kept] = useState(() => prefill ? null : readKept<Partial<TaskFields> & { assigneeIds?: string[]; extraDepartmentIds?: string[]; tagIds?: string[]; from?: string | null; to?: string | null }>(keptKey));
  const [assigneeIds, setAssigneeIds] = useState<string[]>(kept?.assigneeIds ?? []);
  const [extraDepartmentIds, setExtraDepartmentIds] = useState<string[]>(kept?.extraDepartmentIds ?? []);
  const [tagIds, setTagIds] = useState<string[]>(kept?.tagIds ?? []);
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    from: kept?.from ? new Date(kept.from) : null,
    to: kept?.to ? new Date(kept.to) : defaultDueDate ?? null,
  });
  const [repeatOn, setRepeatOn] = useState(false);
  const [repeat, setRepeat] = useState<RepeatDraft>(() => createRepeatDraft(dateKeyOf(dateRange.to ?? new Date())));
  const repeatResult = useMemo(() => draftToRule(repeat), [repeat]);
  const dueIso = dueMomentOf(dateRange.to)?.toISOString();
  const [files, setFiles] = useState<File[]>([]);
  const [saveAsDraft, setSaveAsDraft] = useState(false);
  const [autoFocusTitle] = useState(() => !window.matchMedia('(pointer: coarse)').matches);

  const {
    register,
    handleSubmit,
    control,
    setError,
    setValue,
    getValues,
    subscribe,
    reset,
    formState: { errors, isSubmitting, isDirty, submitCount },
  } = useForm<TaskFields>({
    resolver: zodResolver(baseSchema),
    defaultValues: {
      title: '',
      priority: 'medium',
      departmentId: startsOnOwnDepartment ? user?.departmentId ?? '' : '',
      description: '',
      ...(kept ? { title: kept.title, description: kept.description ?? '', priority: kept.priority ?? 'medium', departmentId: kept.departmentId ?? '' } : {}),
      ...(prefill ? { title: prefill.title, description: prefill.description ?? '', priority: prefill.priority, departmentId: prefill.departmentId ?? '' } : {}),
    },
  });

  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const keepWhatIsTyped = useCallback(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const values = getValues();
      if (values.title?.trim() || values.description?.trim()) {
        writeKept(keptKey, {
          title: values.title, description: values.description, priority: values.priority, departmentId: values.departmentId,
          assigneeIds, extraDepartmentIds, tagIds, from: dateRange.from?.toISOString() ?? null, to: dateRange.to?.toISOString() ?? null,
        });
      } else {
        clearKept(keptKey);
      }
    }, 400);
  }, [getValues, assigneeIds, extraDepartmentIds, tagIds, dateRange, keptKey]);

  useEffect(() => {
    keepWhatIsTyped();
    const unsubscribe = subscribe({ formState: { values: true }, callback: keepWhatIsTyped });
    return () => {
      clearTimeout(saveTimer.current);
      unsubscribe();
    };
  }, [subscribe, keepWhatIsTyped]);

  useEffect(() => {
    if (!kept) return;
    toast.info('Brought back what you were typing.', {
      action: {
        label: 'Start over',
        onClick: () => {
          clearKept(keptKey);
          reset({ title: '', priority: 'medium', departmentId: startsOnOwnDepartment ? user?.departmentId ?? '' : '', description: '' });
          setAssigneeIds([]);
          setExtraDepartmentIds([]);
          setTagIds([]);
          setDateRange({ from: null, to: defaultDueDate ?? null });
        },
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const departmentId = useWatch({ control, name: 'departmentId' });
  const selectedDepartmentIds = [departmentId, ...extraDepartmentIds].filter((id): id is string => !!id);
  const canName = !!departmentId && (!ownScopeOnly || departmentId === user?.departmentId);
  const namedPeople = canName ? assigneeIds : [];
  const departmentPeople = useQueries({
    queries: selectedDepartmentIds.map((id) => ({ ...assignableUsersQueryOptions(id), enabled: canName })),
    combine: (results) => ({
      users: [...new Map(results.flatMap((r) => r.data ?? []).map((u) => [u.id, u])).values()] as AssignableUser[],
      isLoading: results.some((r) => r.isLoading),
    }),
  });
  const assignableUsers = departmentId ? departmentPeople.users : allAssignable;
  const isLoadingUsers = departmentId ? departmentPeople.isLoading : isLoadingAllUsers;
  const userDepartmentOf = (id: string) => assignableUsers?.find((u) => u.id === id)?.departmentId ?? null;
  const keepPeopleIn = (allowed: string[]) =>
    setAssigneeIds((ids) => ids.filter((id) => { const d = userDepartmentOf(id); return !d || allowed.includes(d); }));
  const changePrimaryDepartment = (next: string, apply: (value: string) => void) => {
    const extras = next ? extraDepartmentIds.filter((d) => d !== next) : [];
    setExtraDepartmentIds(extras);
    apply(next);
    if (next) keepPeopleIn([next, ...extras]);
    else setAssigneeIds([]);
  };
  const changeDepartments = (ids: string[], apply: (value: string) => void) => {
    const [primary = '', ...extras] = ids;
    setExtraDepartmentIds(extras);
    apply(primary);
    if (primary) keepPeopleIn([primary, ...extras]);
    else setAssigneeIds([]);
  };

  const involvedDepartmentIds = [...new Set([departmentId, ...assigneeIds.map(userDepartmentOf)].filter((id): id is string => !!id))];
  const approvalDepartmentIds = involvedDepartmentIds.filter((id) => !leadsDepartment(user, id) && (!headDepartmentIds || headDepartmentIds.has(id)));
  // Teammates hand work to each other without approval.
  const betweenTeammates = ownScopeOnly && namedPeople.some((id) => id !== user?.id);
  const needsHeadOk = approvalDepartmentIds.length > 0 && !saveAsDraft && !betweenTeammates;
  const approvalDepartmentNames = approvalDepartmentIds.map((id) => departments?.find((d) => d.id === id)?.name).filter((n): n is string => !!n);
  const approvalNamesLabel = approvalDepartmentNames.length > 1
    ? `${approvalDepartmentNames.slice(0, -1).join(', ')} and ${approvalDepartmentNames[approvalDepartmentNames.length - 1]}`
    : approvalDepartmentNames[0];

  const approvalNote = approvalDepartmentNames.length > 1
    ? `The ${approvalNamesLabel} heads each approve this first.`
    : approvalNamesLabel ? `The ${approvalNamesLabel} head approves this first.` : 'The department head approves this first.';

  const whoNote = needsHeadOk ? `${approvalNote} Work starts after that.`
    : ownScopeOnly && !canName ? 'For another team, its manager picks the person.'
    : namedPeople.length > 1 ? 'The first person is the main owner.' : undefined;

  const isBusy = mutation.isPending || isSubmitting;
  const isCreateBusy = isBusy && !saveAsDraft;
  const isDraftBusy = isBusy && saveAsDraft;

  const hasInput = isDirty
    || assigneeIds.length > 0
    || extraDepartmentIds.length > 0
    || tagIds.length > 0
    || files.length > 0
    || repeatOn
    || dateRange.from !== null
    || (dateRange.to?.getTime() ?? null) !== (defaultDueDate?.getTime() ?? null);

  const cancel = async () => {
    if (hasInput) {
      const ok = await confirm({
        title: 'Discard changes?',
        description: 'What you entered here will be lost.',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        variant: 'danger',
      });
      if (!ok) return;
    }
    clearKept(keptKey);
    onClose();
  };

  const onSubmit = (data: TaskFields) => {
    if (ownScopeOnly && !saveAsDraft && !data.departmentId) {
      setError('departmentId', { message: 'Pick the department that should do this' });
      haptic('error');
      focusDepartmentField();
      return;
    }
    if (repeatOn && 'error' in repeatResult) {
      haptic('error');
      toast.error(repeatResult.error);
      return;
    }
    mutation.mutate(
      {
        payload: {
          title:                 data.title,
          description:           data.description,
          status:                saveAsDraft ? 'draft' : undefined,
          priority:              data.priority,
          startDate:             dateRange.from ? dateRange.from.toISOString() : undefined,
          dueDate:               dueIso,
          assigneeId:            namedPeople[0],
          additionalAssigneeIds: namedPeople.slice(1),
          departmentId:          data.departmentId !== '' ? data.departmentId : undefined,
          tagIds:                tagIds.length ? tagIds : undefined,
          recurrence:            repeatOn && 'rule' in repeatResult ? repeatResult.rule : undefined,
        },
        files,
      },
      {
        onSuccess: ({ filesFailed, ...createdTask }) => {
          const isDraft = createdTask.status === 'draft';
          const series = createdTask.series;
          const action = isDraft
            ? { label: 'View drafts', onClick: () => navigate('/tasks/draft') }
            : { label: 'Open', onClick: () => navigate(`/tasks?open=${createdTask.id}`) };
          if (filesFailed) {
            toast.warning("Delegation created, but the files didn't upload. Open it to add them again.", { action });
          } else {
            toast.success(isDraft ? 'Saved as draft' : series ? repeatSavedMessage(series.plannedCount) : 'Delegation created', { action });
          }
          clearKept(keptKey);
          onCreated?.(createdTask);
          onClose();
        },
        onError: () => requestAnimationFrame(() => document.getElementById(ERROR_ID)?.focus()),
      }
    );
  };

  const statusLine = mutation.isError ? (
    <p
      id={ERROR_ID}
      tabIndex={-1}
      role="alert"
      className="flex items-start gap-1.5 t-meta font-display font-medium text-danger outline-none"
    >
      <AlertCircle size={14} className="shrink-0 mt-px" aria-hidden />
      <span>{errorMessage(mutation.error, "Couldn't create the delegation. Try again.")}</span>
    </p>
  ) : (
    <TaskFormProgress
      control={control}
      hasPerson={ownScopeOnly || namedPeople.length > 0}
      hasDates={!!dateRange.to}
      needsDepartment={ownScopeOnly}
      attempted={submitCount > 0}
    />
  );

  const departmentForm = creatingDepartment !== null && (
    <DepartmentForm
      prefillName={creatingDepartment}
      onClose={() => setCreatingDepartment(null)}
      onCreated={(created) => changePrimaryDepartment(created.id, (value) => setValue('departmentId', value, { shouldValidate: true, shouldDirty: true }))}
    />
  );
  const peopleCount = (id: string) => assigneeIds.filter((p) => userDepartmentOf(p) === id).length;
  const addFiles = (list: FileList) => setFiles((prev) => [...prev, ...Array.from(list)]);
  const removeFile = (index: number) => setFiles((prev) => prev.filter((_, i) => i !== index));
  const changeDue = (to: Date | null) => setDateRange((range) => ({ from: to && range.from && range.from > to ? null : range.from, to }));
  const submit = handleSubmit(onSubmit, () => haptic('error'));

  if (isPhone) {
    return (
      <PhoneNewTask
        control={control}
        onSubmit={submit}
        onLeave={() => void cancel()}
        errors={{ title: errors.title?.message, department: errors.departmentId?.message }}
        files={{ list: files, onAdd: addFiles, onRemove: removeFile }}
        team={{
          id: departmentId ?? '',
          ids: selectedDepartmentIds,
          multiple: !ownScopeOnly,
          onChange: changePrimaryDepartment,
          onChangeMany: changeDepartments,
          departments,
          isLoading: isLoadingDepts,
          peopleCount,
          onCreateNew: isVerifier ? setCreatingDepartment : undefined,
          fieldId: DEPARTMENT_FIELD_ID,
        }}
        approvalNote={needsHeadOk ? approvalNote : null}
        people={{ canName, ids: assigneeIds, onChange: setAssigneeIds, users: assignableUsers, isLoading: isLoadingUsers }}
        due={{ value: dateRange.to, onChange: changeDue }}
        repeat={{ enabled: repeatOn, onEnabledChange: setRepeatOn, draft: repeat, onDraftChange: setRepeat, result: repeatResult, dueDate: dueIso, disabled: isBusy }}
        labels={{ tags: tags ?? [], ids: tagIds, onChange: setTagIds, canCreate: isVerifier }}
        status={mutation.isError || submitCount > 0 ? statusLine : null}
        busy={isCreateBusy ? 'create' : isDraftBusy ? 'draft' : null}
        onSaveDraft={() => setSaveAsDraft(true)}
        onCreate={() => setSaveAsDraft(false)}
      >
        {departmentForm}
      </PhoneNewTask>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      dirty={hasInput}
      size="lg"
      title="New delegation"
      draggable
      submit={{ label: 'Create', spokenLabel: 'Create delegation', form: 'task-form', onClick: () => setSaveAsDraft(false), disabled: isBusy, isLoading: isCreateBusy }}
      footerNote={statusLine}
      footer={(
        <Button type="submit" form="task-form" variant="outline" onClick={() => setSaveAsDraft(true)} disabled={isBusy} isLoading={isDraftBusy}>
          {!isDraftBusy && <FileEdit aria-hidden="true" />}
          Save draft
        </Button>
      )}
    >
      <form
        id="task-form"
        onSubmit={submit}
        className="flex flex-col gap-5"
        noValidate
        aria-busy={isBusy}
      >
        <FormGroup title="What needs to be done">
          <Input id="title" data-writing-help="on" label="Title" placeholder="e.g. Complete the hallmarking audit" autoComplete="off" error={errors.title?.message} {...register('title')} autoFocus={autoFocusTitle} />
          <FormField stack htmlFor="description" label="Details">
            <Controller
              control={control}
              name="description"
              render={({ field }) => (
                <TaskDescriptionField
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  rows={3}
                  placeholder="Optional. What should they know before they start?"
                  toolbar={<AttachFilesToolbar onFiles={addFiles} disabled={isBusy} />}
                >
                  {files.length > 0 && <StagedFileChips files={files} onRemove={removeFile} />}
                </TaskDescriptionField>
              )}
            />
          </FormField>
        </FormGroup>

        <FormGroup title="Who and when" note={whoNote}>
          <FormField name={DEPARTMENT_ROW} label="Department" error={errors.departmentId?.message}>
            <Controller
              control={control}
              name="departmentId"
              render={({ field }) => (
                <DepartmentField
                  value={field.value ?? ''}
                  onChange={(next) => changePrimaryDepartment(next, field.onChange)}
                  multiple={!ownScopeOnly}
                  selectedIds={[field.value, ...extraDepartmentIds].filter((d): d is string => !!d)}
                  onChangeMany={(ids) => changeDepartments(ids, field.onChange)}
                  peopleCount={peopleCount}
                  departments={departments}
                  isLoading={isLoadingDepts}
                  noneLabel={ownScopeOnly ? undefined : 'No department'}
                  onCreateNew={isVerifier ? setCreatingDepartment : undefined}
                />
              )}
            />
          </FormField>

          {canName && (
            <FormField label="Assign to">
              <AssigneeField hideLabel selectedIds={assigneeIds} onChange={setAssigneeIds} users={assignableUsers} isLoading={isLoadingUsers} />
            </FormField>
          )}

          <FormField label="Due">
            <DatePicker due value={dateRange.to} onChange={changeDue} placeholder="No due date, no score" minDate={new Date()} />
          </FormField>

          <FormField stack label="Priority">
            <Controller
              control={control}
              name="priority"
              render={({ field }) => <TaskPriorityChipPicker value={field.value} onChange={field.onChange} disabled={isBusy} fullWidth />}
            />
          </FormField>

          {(isVerifier || !!tags?.length) && (
            <FormField label="Labels">
              <LabelsField hideHeading tags={tags ?? []} selectedIds={tagIds} onChange={setTagIds} canCreate={isVerifier} disabled={isBusy} />
            </FormField>
          )}
        </FormGroup>

        <RepeatPicker
          enabled={repeatOn}
          onEnabledChange={setRepeatOn}
          draft={repeat}
          onDraftChange={setRepeat}
          result={repeatResult}
          dueDate={dueIso}
          disabled={isBusy}
        />
      </form>

      {departmentForm}
    </Modal>
  );
};
