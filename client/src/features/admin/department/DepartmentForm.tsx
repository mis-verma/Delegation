import { useMemo } from 'react';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, CalendarOff, Crown, ShieldCheck, SlidersHorizontal, Store as StoreIcon, UserCog, UserX, Users } from 'lucide-react';
import { Input, Button, Modal, Combobox, InlineError, Skeleton, Avatar, BadgeIconTile, WeekdayPicker, badgeTone, formatWeekdays } from '../../../components';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import { useCreateDepartmentMutation, useUpdateDepartmentMutation, useUsersQuery } from '../hook';
import { useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { isDuplicateName } from '../orgCounts';
import { ROLE_LABEL } from '../roleBadge';
import { useDiscardGuard } from '../useDiscardGuard';
import { useFinePointer } from '../../../lib/useMediaQuery';
import { FormField, FormPreview, FormSection, ToggleField } from '../users/FormField';
import { WHOLE_COMPANY } from '../../departments/departmentOptions';
import type { Department } from '../../../api/departments';
import type { Store } from '../../../api/stores';
import type { AdminUser } from '../../../api/admin';

/** Two stores can both have a Sales. One store cannot have it twice. */
const buildDepartmentSchema = (existing: Department[] | undefined, stores: Store[] | undefined, ignoreId: string | undefined) =>
  z.object({
    name: z.string().trim().min(1, 'Department name is required').max(80, 'Keep the name under 80 characters'),
    storeId: z.string(),
    headOptional: z.boolean(),
    alarmReminders: z.boolean(),
    checklistNaAllowed: z.boolean(),
    checklistGalleryAllowed: z.boolean(),
    weekOffDays: z.array(z.number()).max(6, 'Leave at least one working day'),
  }).superRefine(({ name, storeId }, ctx) => {
    const besideIt = (existing ?? []).flatMap((d) => ((d.storeId ?? '') === storeId ? [{ id: d.id, name: d.shortName }] : []));
    if (!isDuplicateName(besideIt, name, ignoreId)) return;
    const store = stores?.find((s) => s.id === storeId)?.name;
    ctx.addIssue({ code: 'custom', path: ['name'], message: store ? `${store} already has a department called ${name}` : `A company-wide department called ${name} already exists` });
  });

type DepartmentFields = z.infer<ReturnType<typeof buildDepartmentSchema>>;

interface DepartmentFormProps {
  onClose: () => void;
  department?: Department;
  onCreated?: (department: Department) => void;
  prefillName?: string;
  prefillStoreId?: string;
  nested?: boolean;
}

const DepartmentHeads = ({ heads, isPending, headOptional }: { heads: AdminUser[]; isPending: boolean; headOptional: boolean }) => (
  <FormField label="Department head" icon={UserCog}>
    {isPending ? (
      <Skeleton className="h-11 w-full rounded-xl" />
    ) : heads.length === 0 && headOptional ? (
      <span className="px-1 t-meta font-display text-text-muted">No head, and that is fine for this department.</span>
    ) : heads.length === 0 ? (
      <p className="flex items-start gap-1.5 px-1 t-meta font-display text-text-muted">
        <UserX className="size-3.5 shrink-0 translate-y-0.5 text-warning" aria-hidden />
        <span><span className="font-semibold text-warning">No head yet.</span> Give a Manager or Senior this department on the People page.</span>
      </p>
    ) : (
      <ul className="flex flex-col divide-y divide-border/60 rounded-xl border border-border/60">
        {heads.map((h) => {
          const name = `${h.firstName} ${h.lastName ?? ''}`.trim();
          return (
            <li key={h.id} className="flex min-h-11 items-center gap-2.5 px-3 py-2">
              <Avatar name={name} src={resolveAvatarUrl(h.avatarUrl)} size="sm" />
              <span className="min-w-0 flex-1 truncate t-card font-display font-semibold text-text">{name}</span>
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

export const DepartmentForm = ({ onClose, department, onCreated, prefillName, prefillStoreId }: DepartmentFormProps) => {
  const finePointer = useFinePointer();
  const isEditing = !!department;
  const createMutation = useCreateDepartmentMutation();
  const updateMutation = useUpdateDepartmentMutation();
  const mutation = isEditing ? updateMutation : createMutation;

  const { data: stores, isPending: isStoresLoading } = useStoresQuery();
  const { data: departments } = useDepartmentsQuery();
  const schema = useMemo(() => buildDepartmentSchema(departments, stores, department?.id), [departments, stores, department?.id]);

  const {
    register,
    handleSubmit,
    control,
    trigger,
    formState: { errors, isDirty, isSubmitted },
  } = useForm<DepartmentFields>({
    resolver: zodResolver(schema),
    defaultValues: { name: department?.shortName || prefillName || '', storeId: (department ? department.storeId : prefillStoreId) ?? '', headOptional: department?.headOptional ?? false, alarmReminders: department?.alarmReminders ?? false, checklistNaAllowed: department?.checklistNaAllowed ?? false, checklistGalleryAllowed: department?.checklistGalleryAllowed ?? false, weekOffDays: department?.weekOffDays ? [...department.weekOffDays] : [] }
  });

  const [headOptional, nameValue, storeIdValue, weekOffValue] = useWatch({ control, name: ['headOptional', 'name', 'storeId', 'weekOffDays'] });
  const { data: users, isPending: isUsersLoading } = useUsersQuery();
  const members = useMemo(() => (department ? (users ?? []).filter((u) => u.isActive && u.departmentId === department.id) : []), [users, department]);
  const heads = useMemo(() => members.filter((u) => u.role === 'MANAGER' || u.role === 'SENIOR'), [members]);
  const storeName = stores?.find((st) => st.id === storeIdValue)?.name;
  const typedName = nameValue.trim();
  const isPending = mutation.isPending;
  const previewTone = badgeTone(department?.id ?? 'new-department');
  const requestClose = useDiscardGuard(isDirty, isPending, onClose);

  const onSubmit = (data: DepartmentFields) => {
    const storePayload = data.storeId || undefined;

    if (isEditing && department) {
      updateMutation.mutate(
        { id: department.id, payload: { name: data.name, storeId: storePayload ?? null, headOptional: data.headOptional, alarmReminders: data.alarmReminders, checklistNaAllowed: data.checklistNaAllowed, checklistGalleryAllowed: data.checklistGalleryAllowed, weekOffDays: data.weekOffDays } },
        { onSuccess: onClose }
      );
    } else {
      createMutation.mutate(
        { name: data.name, storeId: storePayload, headOptional: data.headOptional, alarmReminders: data.alarmReminders, checklistNaAllowed: data.checklistNaAllowed, checklistGalleryAllowed: data.checklistGalleryAllowed, weekOffDays: data.weekOffDays.length > 0 ? data.weekOffDays : undefined },
        { onSuccess: (created) => { onCreated?.(created); onClose(); } }
      );
    }
  };

  const footer = (
    <>
      <Button type="button" variant="outline" size="sm" onClick={requestClose} disabled={isPending}>
        Cancel
      </Button>
      <Button type="submit" form="department-form" variant="primary" size="sm" isLoading={isPending}>
        {isEditing ? 'Save changes' : 'Create department'}
      </Button>
    </>
  );

  return (
    <Modal hideDescriptionOnPhone
      open
      onClose={requestClose}
      icon={<Building2 className="w-5 h-5" />}
      title={isEditing ? 'Edit department' : 'New department'}
      description={
        isEditing
          ? 'Its name, the store it sits in, and how it works.'
          : 'Pick the store first, then name the department inside it.'
      }
      footer={footer}
            draggable
    >
      <form id="department-form" onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <fieldset disabled={isPending} className="flex flex-col gap-4 sm:gap-5 disabled:opacity-60">
          {(isEditing || !!typedName) && <FormPreview
            tone={previewTone}
            leadShape="square"
            lead={<BadgeIconTile icon={Building2} tone={previewTone} size="md" />}
            title={typedName || 'New department'}
            subtitle={storeName ? `In ${storeName}` : WHOLE_COMPANY}
            facts={[
              isEditing && { icon: Users, label: `${members.length} ${members.length === 1 ? 'person' : 'people'}` },
              weekOffValue.length > 0 && { icon: CalendarOff, label: `Off ${formatWeekdays(weekOffValue)}` },
              headOptional && { icon: ShieldCheck, label: 'No head needed' },
            ]}
          />}

          <FormSection title="Basics" icon={Building2} description="The store it sits in and its name there.">
            <FormField htmlFor="storeId" label="Store" icon={StoreIcon} hint={storeIdValue ? undefined : 'Whole company suits teams like HR that serve every store.'}>
              <Controller
                control={control}
                name="storeId"
                render={({ field }) => (
                  <Combobox
                    id="storeId"
                    value={field.value}
                    onChange={(next) => { field.onChange(next); if (isSubmitted) void trigger('name'); }}
                    isLoading={isStoresLoading}
                    placeholder="Search stores..."
                    emptyOptionLabel={WHOLE_COMPANY}
                    options={(stores ?? []).map((s) => ({ value: s.id, label: s.name }))}
                  />
                )}
              />
            </FormField>

            <FormField htmlFor="name" label="Department name" icon={Building2} hint={storeName && typedName && !errors.name ? `Reads as “${typedName} · ${storeName}” wherever the store is not shown.` : undefined}>
              <Input id="name" placeholder="e.g. Sales" autoFocus={finePointer} error={errors.name?.message} {...register('name')} />
            </FormField>
          </FormSection>

          <FormSection title="How it works" icon={SlidersHorizontal} description="Who leads it and what its checklists allow.">
            {isEditing && <DepartmentHeads heads={heads} isPending={isUsersLoading} headOptional={headOptional} />}

            <Controller
              control={control}
              name="headOptional"
              render={({ field }) => (
                <ToggleField id="headOptional" checked={field.value} onChange={field.onChange} label="This department does not need a head" description={'Admin or PC approve its work, so it is left out of the "no head" warning.'} />
              )}
            />

            <Controller
              control={control}
              name="alarmReminders"
              render={({ field }) => (
                <ToggleField id="alarmReminders" checked={field.value} onChange={field.onChange} label="Checklist alarms" description="Rings on their phones for each open checklist at the alarm times in Settings, and 30 minutes before a daily one closes. They can snooze it." />
              )}
            />

            <Controller
              control={control}
              name="checklistNaAllowed"
              render={({ field }) => (
                <ToggleField id="checklistNaAllowed" checked={field.value} onChange={field.onChange} label="Allow N/A on checklists" description="Staff can mark a question as not applicable." />
              )}
            />

            <Controller
              control={control}
              name="checklistGalleryAllowed"
              render={({ field }) => (
                <ToggleField id="checklistGalleryAllowed" checked={field.value} onChange={field.onChange} label="Allow gallery photos" description="Staff can add a photo from the gallery, not only take one." />
              )}
            />
          </FormSection>

          <FormSection title="Week off" icon={CalendarOff} description="Days this team does not work.">
            <FormField label="Weekly days off" icon={CalendarOff} hint="For anyone here without a week off of their own." error={errors.weekOffDays?.message}>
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
    </Modal>
  );
};
