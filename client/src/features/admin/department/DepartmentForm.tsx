import { useMemo } from 'react';
import { FormProvider, useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BellRing, BriefcaseBusiness, Building2, CalendarOff, CircleSlash, CornerLeftUp, Crown, Images, Network, ShieldCheck, SlidersHorizontal, Store as StoreIcon, UserX, Users, type LucideIcon } from 'lucide-react';
import { Input, Button, Modal, Combobox, InlineError, Skeleton, Avatar, BadgeIconTile, WeekdayPicker, badgeTone, formatWeekdays } from '../../../components';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import { useCreateDepartmentMutation, useUpdateDepartmentMutation, useUsersQuery } from '../hook';
import { useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { isDuplicateName } from '../orgCounts';
import { ROLE_LABEL, isDepartmentHead } from '../roleBadge';
import { useDiscardGuard } from '../useDiscardGuard';
import { useFinePointer } from '../../../lib/useMediaQuery';
import { FormField, FormPreview, FormSection, ToggleField, ToggleList } from '../users/FormField';
import { WHOLE_COMPANY, byShortName, departmentOptions } from '../../departments/departmentOptions';
import { joinNames } from '../../checklist/definition/builder/rosterShare';
import { fullName } from '../users/userDisplay';
import { OccupationsField } from './OccupationsField';
import type { Department } from '../../../api/departments';
import type { Store } from '../../../api/stores';
import type { AdminUser } from '../../../api/admin';

/** Two stores can both have a Sales, and two departments a Counter. Side by side in one place, a name is used once. */
const buildDepartmentSchema = (existing: Department[] | undefined, stores: Store[] | undefined, ignoreId: string | undefined) =>
  z.object({
    name: z.string().trim().min(1, 'Department name is required').max(80, 'Keep the name under 80 characters'),
    storeId: z.string(),
    parentId: z.string(),
    reportsToId: z.string(),
    headOptional: z.boolean(),
    alarmReminders: z.boolean(),
    checklistNaAllowed: z.boolean(),
    checklistGalleryAllowed: z.boolean(),
    weekOffDays: z.array(z.number()).max(6, 'Leave at least one working day'),
    occupations: z.array(z.object({ id: z.string().optional(), name: z.string().trim().max(80, 'Keep it under 80 characters') })),
  }).superRefine(({ name, storeId, parentId, occupations }, ctx) => {
    const seen = new Set<string>();
    occupations.forEach((o, index) => {
      const key = o.name.toLowerCase();
      if (key && seen.has(key)) ctx.addIssue({ code: 'custom', path: ['occupations', index, 'name'], message: 'Already in the list' });
      seen.add(key);
    });
    const besideIt = (existing ?? []).flatMap((d) => ((d.storeId ?? '') === storeId && (d.parentId ?? '') === parentId ? [{ id: d.id, name: d.shortName }] : []));
    if (!isDuplicateName(besideIt, name, ignoreId)) return;
    const place = existing?.find((d) => d.id === parentId)?.shortName ?? stores?.find((s) => s.id === storeId)?.name;
    ctx.addIssue({ code: 'custom', path: ['name'], message: place ? `${place} already has a ${parentId ? 'sub-department' : 'department'} called ${name}` : `A company-wide department called ${name} already exists` });
  });

type DepartmentFields = z.infer<ReturnType<typeof buildDepartmentSchema>>;

const SETTINGS = [
  { name: 'headOptional', icon: UserX, label: 'No head needed', description: 'Admin or PC approve its work.' },
  { name: 'alarmReminders', icon: BellRing, label: 'Checklist alarms', description: 'Rings their phones at the alarm times in Settings, and 30 minutes before a daily one closes.' },
  { name: 'checklistNaAllowed', icon: CircleSlash, label: 'Allow N/A on checklists', description: 'Staff can mark a question as not applicable.' },
  { name: 'checklistGalleryAllowed', icon: Images, label: 'Allow gallery photos', description: 'Staff can add a photo from the gallery, not only take one.' },
] as const satisfies readonly { name: keyof DepartmentFields; icon: LucideIcon; label: string; description: string }[];

/** How a department works. A new sub-department starts with the ways of the department around it. */
const workingsOf = (department: Department | undefined) => ({
  headOptional: department?.headOptional ?? false,
  alarmReminders: department?.alarmReminders ?? false,
  checklistNaAllowed: department?.checklistNaAllowed ?? false,
  checklistGalleryAllowed: department?.checklistGalleryAllowed ?? false,
  weekOffDays: department?.weekOffDays ? [...department.weekOffDays] : [],
});

interface DepartmentFormProps {
  onClose: () => void;
  department?: Department;
  onCreated?: (department: Department) => void;
  prefillName?: string;
  prefillStoreId?: string;
  /** The department a new sub-department goes inside. */
  parent?: Department;
  nested?: boolean;
}

interface DepartmentHeadsProps {
  heads: AdminUser[];
  isPending: boolean;
  headOptional: boolean;
  /** The department it reports to, whose head stands in. */
  ledFrom: string | undefined;
}

const DepartmentHeads = ({ heads, isPending, headOptional, ledFrom }: DepartmentHeadsProps) => (
  <FormField label="Department head">
    {isPending ? (
      <Skeleton className="h-12 w-full rounded-xl" />
    ) : heads.length === 0 && ledFrom ? (
      <span className="t-meta font-display text-text-muted">Led from {ledFrom}.</span>
    ) : heads.length === 0 && headOptional ? (
      <span className="t-meta font-display text-text-muted">No head, and that is fine for this department.</span>
    ) : heads.length === 0 ? (
      <p className="flex items-start gap-1.5 t-meta font-display text-text-muted">
        <UserX className="size-3.5 shrink-0 translate-y-0.5 text-warning" aria-hidden />
        <span><span className="font-semibold text-warning">No head yet.</span> Give a Manager or Senior this department on the People page.</span>
      </p>
    ) : (
      <ul className="flex flex-col divide-y divide-border/60 rounded-xl border border-border">
        {heads.map((h) => {
          const name = `${h.firstName} ${h.lastName ?? ''}`.trim();
          return (
            <li key={h.id} className="flex min-h-12 items-center gap-3 px-3 py-2">
              <Avatar name={name} src={resolveAvatarUrl(h.avatarUrl)} size="sm" />
              <span className="min-w-0 flex-1 break-words line-clamp-2 t-card font-display font-semibold text-text">{name}</span>
              <span className="flex shrink-0 items-center gap-1 t-meta font-display font-semibold text-gold-deep dark:text-gold">
                <Crown className="size-3.5" aria-hidden />
                {ROLE_LABEL[h.role]}
              </span>
            </li>
          );
        })}
      </ul>
    )}
  </FormField>
);

export const DepartmentForm = ({ onClose, department, onCreated, prefillName, prefillStoreId, parent }: DepartmentFormProps) => {
  const finePointer = useFinePointer();
  const isEditing = !!department;
  const createMutation = useCreateDepartmentMutation();
  const updateMutation = useUpdateDepartmentMutation();
  const mutation = isEditing ? updateMutation : createMutation;

  const { data: stores, isPending: isStoresLoading } = useStoresQuery();
  const { data: departments } = useDepartmentsQuery();
  const schema = useMemo(() => buildDepartmentSchema(departments, stores, department?.id), [departments, stores, department?.id]);

  const form = useForm<DepartmentFields>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: department?.shortName || prefillName || '',
      storeId: (department ?? parent ?? { storeId: prefillStoreId }).storeId ?? '',
      parentId: (department ? department.parentId : parent?.id) ?? '',
      reportsToId: department?.reportsToId ?? '',
      ...workingsOf(department ?? parent),
      occupations: (department?.occupations ?? []).map(({ id, name }) => ({ id, name })),
    },
  });
  const { register, handleSubmit, control, trigger, setValue, getValues, getFieldState, formState: { errors, isDirty, isSubmitted } } = form;

  const [headOptional, nameValue, storeIdValue, parentIdValue, reportsToValue, weekOffValue] = useWatch({ control, name: ['headOptional', 'name', 'storeId', 'parentId', 'reportsToId', 'weekOffDays'] });
  const hasSubs = isEditing && !!departments?.some((d) => d.parentId === department.id);
  const parentOptions = useMemo(
    () => (departments ?? [])
      .filter((d) => (d.storeId ?? '') === storeIdValue && !d.parentId && d.id !== department?.id && (d.isActive || d.id === department?.parentId))
      .sort(byShortName)
      .map((d) => ({ value: d.id, label: d.shortName })),
    [departments, storeIdValue, department?.id, department?.parentId],
  );
  const reportsHere = isEditing ? (departments ?? []).filter((d) => d.reportsToId === department.id) : [];
  const reportsToOptions = useMemo(
    () => departmentOptions(
      (departments ?? []).filter((d) => !d.parentId && !d.reportsToId && d.id !== department?.id && (d.isActive || d.id === department?.reportsToId)),
      stores ?? [],
    ),
    [departments, stores, department?.id, department?.reportsToId],
  );
  const reportsToName = parentIdValue ? undefined : reportsToOptions.find((o) => o.value === reportsToValue)?.pickedLabel;
  const parentName = parentOptions.find((o) => o.value === parentIdValue)?.label;

  const changeStore = (next: string, apply: (value: string) => void) => {
    apply(next);
    const inside = departments?.find((d) => d.id === getValues('parentId'));
    if (inside && (inside.storeId ?? '') !== next) setValue('parentId', '', { shouldDirty: true });
    if (isSubmitted) void trigger('name');
  };

  /** Settings the person has not touched follow the department they pick. */
  const changeParent = (next: string, apply: (value: string) => void) => {
    apply(next);
    if (!isEditing) {
      const workings = workingsOf(departments?.find((d) => d.id === next));
      for (const key of Object.keys(workings) as (keyof typeof workings)[]) {
        if (!getFieldState(key).isDirty) form.resetField(key, { defaultValue: workings[key] });
      }
    }
    if (isSubmitted) void trigger('name');
  };
  const { data: users, isPending: isUsersLoading } = useUsersQuery();
  const members = useMemo(() => (department ? (users ?? []).filter((u) => u.isActive && u.departmentId === department.id) : []), [users, department]);
  const heads = useMemo(() => members.filter((u) => isDepartmentHead(u.role)), [members]);
  const leads = useMemo(() => (users ?? []).filter((u) => u.isActive && u.departmentId === reportsToValue && isDepartmentHead(u.role)).map(fullName), [users, reportsToValue]);
  const peopleWith = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of users ?? []) if (u.occupationId) counts.set(u.occupationId, (counts.get(u.occupationId) ?? 0) + 1);
    return counts;
  }, [users]);
  const storeName = stores?.find((st) => st.id === storeIdValue)?.name;
  const typedName = nameValue.trim();
  const isPending = mutation.isPending;
  const previewTone = badgeTone(department?.id ?? 'new-department');
  const requestClose = useDiscardGuard(isDirty, isPending, onClose);

  const onSubmit = (data: DepartmentFields) => {
    const { storeId, parentId, occupations, weekOffDays, ...rest } = data;
    const reportsToId = parentId ? '' : data.reportsToId;
    const named = occupations.filter((o) => o.name);

    if (isEditing && department) {
      updateMutation.mutate(
        { id: department.id, payload: { ...rest, storeId: storeId || null, parentId: parentId || null, reportsToId: reportsToId || null, weekOffDays, occupations: named } },
        { onSuccess: onClose }
      );
    } else {
      createMutation.mutate(
        { ...rest, storeId: storeId || undefined, parentId: parentId || undefined, reportsToId: reportsToId || undefined, weekOffDays: weekOffDays.length > 0 ? weekOffDays : undefined, occupations: named.length > 0 ? named : undefined },
        { onSuccess: (created) => { onCreated?.(created); onClose(); } }
      );
    }
  };

  const noun = parentIdValue ? 'sub-department' : 'department';

  const footer = (
    <>
      <Button type="button" variant="outline" size="sm" onClick={requestClose} disabled={isPending}>
        Cancel
      </Button>
      <Button type="submit" form="department-form" variant="primary" size="sm" isLoading={isPending}>
        {isEditing ? 'Save changes' : `Create ${noun}`}
      </Button>
    </>
  );

  return (
    <Modal hideDescriptionOnPhone
      open
      onClose={requestClose}
      icon={<Building2 className="w-5 h-5" />}
      title={`${isEditing ? 'Edit' : 'New'} ${noun}`}
      description={
        isEditing
          ? 'Its name, where it sits, its occupations and how it works.'
          : 'Pick the store first, then name the department inside it.'
      }
      footer={footer}
      draggable
    >
      <FormProvider {...form}>
      <form id="department-form" onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <fieldset disabled={isPending} className="load-in flex flex-col gap-5 disabled:opacity-60">
          {(isEditing || !!typedName) && <FormPreview
            tone={previewTone}
            leadShape="square"
            lead={<BadgeIconTile icon={Building2} tone={previewTone} size="md" />}
            title={typedName || `New ${noun}`}
            subtitle={[storeName ?? WHOLE_COMPANY, parentName].filter(Boolean).join(' › ')}
            facts={[
              isEditing && { icon: Users, label: `${members.length} ${members.length === 1 ? 'person' : 'people'}` },
              weekOffValue.length > 0 && { icon: CalendarOff, label: `Off ${formatWeekdays(weekOffValue)}` },
              !!reportsToName && { icon: CornerLeftUp, label: `Reports to ${reportsToName}` },
              headOptional && { icon: ShieldCheck, label: 'No head needed' },
            ]}
          />}

          <FormSection title="Basics" icon={Building2} description="Where it sits and its name there.">
            <FormField htmlFor="storeId" label="Store" hint={storeIdValue ? undefined : 'Whole company suits teams like HR that serve every store.'}>
              <Controller
                control={control}
                name="storeId"
                render={({ field }) => (
                  <Combobox
                    label="Store"
                    id="storeId"
                    icon={StoreIcon}
                    value={field.value}
                    onChange={(next) => changeStore(next, field.onChange)}
                    isLoading={isStoresLoading}
                    placeholder="Search stores..."
                    emptyOptionLabel={WHOLE_COMPANY}
                    options={(stores ?? []).map((s) => ({ value: s.id, label: s.name }))}
                  />
                )}
              />
            </FormField>

            {hasSubs ? (
              <p className="t-meta font-display text-text-muted">It has sub-departments, so it stays a department of its own. They move with it.</p>
            ) : (parentOptions.length > 0 || !!parentIdValue) && (
              <FormField htmlFor="parentId" label="Inside department (optional)" hint={parentIdValue ? 'Its own head approves its work. With no head, Admin or PC do.' : 'Pick one to make this a sub-department.'}>
                <Controller
                  control={control}
                  name="parentId"
                  render={({ field }) => (
                    <Combobox
                      label="Inside department"
                      id="parentId"
                      icon={Network}
                      value={field.value}
                      onChange={(next) => changeParent(next, field.onChange)}
                      placeholder="Search departments..."
                      emptyOptionLabel="None, it is a main department"
                      options={parentOptions}
                    />
                  )}
                />
              </FormField>
            )}

            {reportsHere.length > 0 ? (
              <p className="t-meta font-display text-text-muted">
                {joinNames(reportsHere.map((d) => d.name))} {reportsHere.length === 1 ? 'reports' : 'report'} here: checklists come to this head, and scores count here.
              </p>
            ) : !parentIdValue && (reportsToOptions.length > 0 || !!reportsToValue) && (
              <FormField
                htmlFor="reportsToId"
                label="Reports to (optional)"
                hint={reportsToName
                  ? `${leads.length > 0 ? `${joinNames(leads)} ${leads.length === 1 ? 'approves' : 'approve'}` : 'It has no head yet, so Admin or PC approve'} its checklists, and its score counts in ${reportsToName}. Tickets, delegations and leave stay here.`
                  : 'Pick one when a head in another store leads this team.'}
              >
                <Controller
                  control={control}
                  name="reportsToId"
                  render={({ field }) => (
                    <Combobox
                      label="Reports to"
                      id="reportsToId"
                      icon={CornerLeftUp}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Search departments..."
                      emptyOptionLabel="Nobody, it stands on its own"
                      options={reportsToOptions}
                    />
                  )}
                />
              </FormField>
            )}

            <FormField htmlFor="name" label={parentIdValue ? 'Sub-department name' : 'Department name'} hint={storeName && typedName && !errors.name ? `Reads as “${parentName ? `${parentName} › ` : ''}${typedName} · ${storeName}” wherever the store is not shown.` : undefined}>
              <Input id="name" icon={Building2} placeholder={parentIdValue ? 'e.g. Gold' : 'e.g. Sales'} autoFocus={finePointer} error={errors.name?.message} {...register('name')} />
            </FormField>
          </FormSection>

          <FormSection title="Occupations" icon={BriefcaseBusiness} tone="bg-success-strong" description="What people do here, picked when you add or edit a person.">
            <OccupationsField
              peopleWith={peopleWith}
              hint={parentName ? `People here can also have an occupation from ${parentName}.` : 'People in its sub-departments can have these too.'}
            />
          </FormSection>

          <FormSection title="How it works" icon={SlidersHorizontal} tone="bg-status-approve" description="Who leads it and what its checklists allow.">
            {isEditing && <DepartmentHeads heads={heads} isPending={isUsersLoading} headOptional={headOptional} ledFrom={reportsToName} />}

            <ToggleList>
              {SETTINGS.map(({ name, ...row }) => (
                <Controller
                  key={name}
                  control={control}
                  name={name}
                  render={({ field }) => <ToggleField id={name} checked={field.value} onChange={field.onChange} {...row} />}
                />
              ))}
            </ToggleList>
          </FormSection>

          <FormSection title="Week off" icon={CalendarOff} tone="bg-gold-deep" description="Days this team does not work.">
            <FormField label="Weekly days off" hint="For anyone here without a week off of their own." error={errors.weekOffDays?.message}>
              <Controller
                control={control}
                name="weekOffDays"
                render={({ field }) => (
                  <WeekdayPicker value={field.value} onChange={field.onChange} tone="off" maxSelected={6} aria-label="Weekly days off for this department" />
                )}
              />
            </FormField>
          </FormSection>
        </fieldset>

        {mutation.isError && (
          <InlineError
            message={mutation.error instanceof Error ? mutation.error.message : `Couldn't ${isEditing ? 'save this department' : 'create this department'}. Try again.`}
          />
        )}
      </form>
      </FormProvider>
    </Modal>
  );
};
