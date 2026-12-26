import { DepartmentField } from '../../departments/DepartmentField';
import { byShortName, departmentPath } from '../../departments/departmentOptions';
import { occupationAfterMove, occupationOptions } from '../../departments/occupations';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserPlus, UserPen, ClipboardCheck, ShieldCheck, Building2, Store, KeyRound, User, Mail, Phone, BriefcaseBusiness, CalendarOff, Copy, Wand2, Pencil, Shirt, Network, AlertCircle, IdCard, CheckCheck, ListChecks } from 'lucide-react';
import { Input, Button, Modal, Combobox, Avatar, AvatarUpload, WeekdayPicker, InlineError, useConfirm, ROLE_LOOK, RadioCards, Segmented, badgeTone, formatWeekdays, type RadioCardOption } from '../../../components';
import {
  useAddOccupationMutation,
  useCreateUserMutation,
  useUpdateUserMutation,
  useDepartmentsQuery,
  useUsersQuery,
  useUploadUserAvatarMutation,
  useRemoveUserAvatarMutation,
} from '../hook';
import { cn } from '@/lib/utils';
import { useStoresQuery } from '../../tickets/hook';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import { ApiError } from '../../../api/http';
import { DepartmentForm } from '../department/DepartmentForm';
import { StoreForm } from '../store/StoreForm';
import { DressTypeFormDialog } from '../dressTypes/DressTypeFormDialog';
import { useDressTypesQuery } from '../dressTypes/hook';
import type { AdminUser, Role, UpdateUserPayload } from '../../../api/admin';
import { ROLE_META, ROLE_ORDER, isDepartmentHead } from '../roleBadge';
import { useCustomRolesQuery } from '../hook';
import type { Department } from '../../../api/departments';
import type { CustomRole } from '../../../api/customRoles';
import { useAuth } from '../../../context/AuthContext';
import { FormField, FormPreview, FormSection, ToggleField, ToggleList } from './FormField';
import { roleRadioOption } from '../customRoles/roleLookTone';
import { PasswordSharedPanel, PasswordVisibilityToggle, ResetPasswordSection } from './PasswordPanels';
import { MIN_PASSWORD_LENGTH, copyText, generatePassword } from './passwordTools';
import { fullName } from './userDisplay';

const buildUserSchema = (isEditing: boolean) =>
  z
    .object({
      firstName: z.string().trim().min(1, 'First name is required'),
      lastName: z.string().trim().optional(),
      email: z.string().trim().toLowerCase().email('Enter a valid email address'),
      phone: z
        .string()
        .trim()
        .refine((v) => !v || /^\d{10,15}$/.test(v.replace(/[\s\-().[\]{}]/g, '').replace(/^\+/, '')), 'Enter a valid phone number (10 to 15 digits)')
        .optional(),
      password: z.string().optional(),
      employeeId: z.string().trim().refine((v) => !v || /^[A-Za-z0-9][A-Za-z0-9-]{0,31}$/.test(v), 'Use letters, numbers and dashes only, up to 32 characters').optional(),
      role: z.enum(['ADMIN', 'APPROVAL_MANAGER', 'SENIOR', 'MANAGER', 'AGENT', 'USER', 'PC', 'OWNER'] as const),
      customRoleId: z.string(),
      departmentId: z.string().optional(),
      occupationId: z.string(),
      storeId: z.string().optional(),
      gender: z.enum(['', 'FEMALE', 'MALE']),
      dressTypeId: z.string(),
      reportsToId: z.string(),
      weekOffDays: z.array(z.number()).max(6, 'Leave at least one working day'),
      canCompleteAll: z.boolean(),
      checklistQuestionView: z.boolean(),
    })
    .superRefine((data, ctx) => {
      if (isEditing) return;
      const pw = data.password ?? '';
      const message =
        pw.length < MIN_PASSWORD_LENGTH ? `Use at least ${MIN_PASSWORD_LENGTH} characters`
        : pw.length > 72 ? 'Use at most 72 characters'
        : !/[A-Z]/.test(pw) ? 'Add a capital letter'
        : !/[0-9]/.test(pw) ? 'Add a number'
        : null;
      if (message) ctx.addIssue({ code: 'custom', path: ['password'], message });
    });

type UserFields = z.infer<ReturnType<typeof buildUserSchema>>;

interface UserFormProps {
  onClose: () => void;
  user?: AdminUser;
  onCreated?: (user: AdminUser) => void;
  prefill?: { firstName?: string; lastName?: string; departmentId?: string };
}

const isDuplicateEmail = (err: unknown) =>
  err instanceof ApiError ? err.status === 409 : err instanceof Error && /already/i.test(err.message);

const EditPickedButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    aria-label={label}
    className="flex items-center justify-center size-11 sm:size-10 shrink-0 rounded-lg border border-border bg-surface text-text-muted hover:text-text hover:border-border-hover transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
  >
    <Pencil size={16} aria-hidden />
  </button>
);

const CUSTOM_PREFIX = 'custom:';

/** Built-in roles and the custom ones in one radio group; a custom role's value carries its id. */
const RolePicker = ({
  role,
  customRoleId,
  customRoles,
  roleChoices,
  onRoleChange,
  onPickCustomRole,
}: {
  role: Role;
  customRoleId: string;
  customRoles: CustomRole[];
  roleChoices: Role[];
  onRoleChange: (role: Role) => void;
  onPickCustomRole: (customRole: CustomRole) => void;
}) => {
  const custom = customRoles.filter((r) => r.isActive || r.id === customRoleId);
  const options: RadioCardOption<string>[] = [
    ...roleChoices.map(roleRadioOption),
    ...custom.map((r) => ({ value: `${CUSTOM_PREFIX}${r.id}`, label: r.name, description: `Acts as ${ROLE_META[r.baseRole].label}`, icon: ROLE_LOOK[r.baseRole].icon, tone: ROLE_LOOK[r.baseRole].tone })),
  ];
  const pick = (value: string) => {
    const picked = custom.find((r) => `${CUSTOM_PREFIX}${r.id}` === value);
    if (picked) onPickCustomRole(picked);
    else onRoleChange(value as Role);
  };
  return <RadioCards label="Role" options={options} value={customRoleId ? `${CUSTOM_PREFIX}${customRoleId}` : role} onChange={pick} />;
};

const GENDER_CHOICES = [
  { value: '', label: 'Not set' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'MALE', label: 'Male' },
] as const satisfies readonly { value: UserFields['gender']; label: string }[];

export const UserForm = ({ onClose, user, onCreated, prefill }: UserFormProps) => {
  const isEditing = Boolean(user);
  const confirm = useConfirm();
  const { user: me } = useAuth();
  const isPcEditing = isEditing && me?.role === 'PC';
  const canSetQuestionView = isEditing && (me?.role === 'ADMIN' || me?.role === 'PC');
  const roleChoices = ROLE_ORDER.filter((r) => !(me?.role === 'PC' && (r === 'ADMIN' || r === 'OWNER')));
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl ?? null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ user: AdminUser; password: string; codeSent: boolean } | null>(null);
  const [emailCode, setEmailCode] = useState(true);

  const createMutation = useCreateUserMutation();
  const updateMutation = useUpdateUserMutation();
  const mutation = isEditing ? updateMutation : createMutation;
  const uploadAvatarMutation = useUploadUserAvatarMutation();
  const removeAvatarMutation = useRemoveUserAvatarMutation();

  const { data: departments, isPending: isDepartmentsLoading } = useDepartmentsQuery();
  const { data: stores, isPending: isStoresLoading } = useStoresQuery();
  const { data: customRoles } = useCustomRolesQuery();

  const schema = useMemo(() => buildUserSchema(isEditing), [isEditing]);

  const [creatingDepartment, setCreatingDepartment] = useState<{ name: string; parent?: Department } | null>(null);
  const addOccupation = useAddOccupationMutation();
  const [creatingStore, setCreatingStore] = useState<string | null>(null);
  const [editingDepartmentId, setEditingDepartmentId] = useState<string | null>(null);
  const [editingStoreId, setEditingStoreId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    setError,
    setFocus,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<UserFields>({
    resolver: zodResolver(schema),
    defaultValues: {
      firstName: user?.firstName ?? prefill?.firstName ?? '',
      lastName: user?.lastName ?? prefill?.lastName ?? '',
      email: user?.email ?? '',
      phone: user?.phone ?? '',
      employeeId: user?.employeeId ?? '',
      role: user?.role ?? 'USER',
      customRoleId: user?.customRoleId ?? '',
      departmentId: user?.departmentId ?? prefill?.departmentId ?? '',
      occupationId: user?.occupationId ?? '',
      storeId: user?.storeId ?? '',
      gender: user?.gender ?? '',
      dressTypeId: user?.dressTypeId ?? '',
      reportsToId: user?.reportsToId ?? '',
      weekOffDays: user?.weekOffDays ? [...user.weekOffDays] : [],
      canCompleteAll: user?.canCompleteAll ?? false,
      checklistQuestionView: user?.checklistQuestionView ?? false,
      password: '',
    },
  });

  const [role, customRoleId, departmentId, storeId, passwordValue, genderValue, dressTypeValue, firstNameValue, lastNameValue, emailValue, weekOffValue, occupationId] = useWatch({
    control,
    name: ['role', 'customRoleId', 'departmentId', 'storeId', 'password', 'gender', 'dressTypeId', 'firstName', 'lastName', 'email', 'weekOffDays', 'occupationId'],
  });
  const pickedCustomRole = customRoleId ? customRoles?.find((r) => r.id === customRoleId) : undefined;
  const isPending = mutation.isPending || isSubmitting;

  const inheritedOff = useMemo(() => {
    const fromStore = stores?.find((s) => s.id === storeId);
    if (fromStore?.weekOffDays?.length) return { days: fromStore.weekOffDays, from: fromStore.name };
    const fromDepartment = departments?.find((d) => d.id === departmentId);
    if (fromDepartment?.weekOffDays?.length) return { days: fromDepartment.weekOffDays, from: fromDepartment.name };
    return null;
  }, [stores, departments, storeId, departmentId]);

  const { data: dressTypes, isLoading: isDressTypesLoading } = useDressTypesQuery();
  const dressTypeOptions = useMemo(
    () =>
      (dressTypes ?? [])
        .filter((t) => t.id === dressTypeValue || (t.isActive && (!genderValue || !t.gender || t.gender === genderValue)))
        .map((t) => ({ value: t.id, label: t.gender ? `${t.name} (${t.gender === 'FEMALE' ? 'Women' : 'Men'})` : t.name })),
    [dressTypes, genderValue, dressTypeValue],
  );
  const [creatingDressType, setCreatingDressType] = useState<string | null>(null);

  const { data: allUsers, isLoading: isUsersLoading } = useUsersQuery();
  const reportsToOptions = useMemo(
    () =>
      (allUsers ?? [])
        .filter((u) => u.id !== user?.id && u.reportsToId !== user?.id && (u.id === user?.reportsToId || (u.isActive && (isDepartmentHead(u.role) || u.role === 'PC' || u.role === 'ADMIN'))))
        .map((u) => ({ value: u.id, label: `${fullName(u)} (${ROLE_META[u.role].label})` })),
    [allUsers, user?.id, user?.reportsToId],
  );

  /** The head of the department, or without one, the head of the department around it or the one it reports to. */
  const headOf = (id: string | undefined): AdminUser | null => {
    if (!id) return null;
    const head = allUsers?.find((u) => u.isActive && u.id !== user?.id && isDepartmentHead(u.role) && u.departmentId === id);
    const department = departments?.find((d) => d.id === id);
    return head ?? headOf(department?.parentId ?? department?.reportsToId ?? undefined);
  };
  const departmentHead = headOf(departmentId);
  const headDepartmentName = departments?.find((d) => d.id === departmentHead?.departmentId)?.name;
  const reportsToId = useWatch({ control, name: 'reportsToId' });
  const reportsToPerson = (allUsers ?? []).find((u) => u.id === reportsToId) ?? null;
  const [overrideReportsTo, setOverrideReportsTo] = useState(false);
  const autoPicked = !!reportsToPerson && !!departmentHead && reportsToPerson.id === departmentHead.id;
  const showHeadSummary = !overrideReportsTo && !!reportsToPerson;

  const requestClose = async () => {
    if (isPending) return;
    if (isDirty && !created) {
      const discard = await confirm({
        title: 'Discard changes?',
        description: 'You have changes that are not saved. If you close now, they will be lost.',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        variant: 'danger',
      });
      if (!discard) return;
    }
    onClose();
  };

  const requestCloseCreated = async () => {
    const leave = await confirm({
      title: 'Close without sharing the password?',
      description: 'This is the only time the temporary password is shown. If you have not copied it, you will need to reset it.',
      confirmLabel: 'Close',
      cancelLabel: 'Go back',
      variant: 'danger',
    });
    if (leave) onClose();
  };

  const autoFilledHead = useRef<string | null>(null);

  const fillHeadFor = (id: string) => {
    const head = headOf(id);
    const current = getValues('reportsToId');
    if (current && current !== autoFilledHead.current) return;
    setValue('reportsToId', head?.id ?? '', { shouldDirty: true });
    autoFilledHead.current = head?.id ?? null;
  };

  const seededHead = useRef(false);
  useEffect(() => {
    if (seededHead.current || isEditing || !allUsers || !departmentId || getValues('reportsToId')) return;
    seededHead.current = true;
    fillHeadFor(departmentId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allUsers, departmentId, isEditing]);

  const keepOccupationIn = (id: string) => setValue('occupationId', occupationAfterMove(departments ?? [], getValues('occupationId'), id), { shouldDirty: true });

  const handleDepartmentChange = (id: string, apply: (value: string) => void, departmentStore = departments?.find((d) => d.id === id)?.storeId) => {
    apply(id);
    fillHeadFor(id);
    keepOccupationIn(id);
    if (departmentStore) setValue('storeId', departmentStore, { shouldDirty: true });
  };

  /** Moving someone from Rohru to Solan takes them to the same department and sub-department in Solan, or as far as Solan has them. */
  const handleStoreChange = (id: string, apply: (value: string) => void) => {
    apply(id);
    const current = departments?.find((d) => d.id === getValues('departmentId'));
    if (!id || !current?.storeId || current.storeId === id) return;
    const main = departments?.find((d) => d.id === current.parentId);
    const sameThere = (wanted: Department | undefined) =>
      wanted && departments?.find((d) => d.isActive && d.storeId === id && departmentPath(d).toLowerCase() === departmentPath(wanted).toLowerCase());
    const next = sameThere(current) ?? sameThere(main);
    setValue('departmentId', next?.id ?? '', { shouldDirty: true, shouldValidate: true });
    fillHeadFor(next?.id ?? '');
    keepOccupationIn(next?.id ?? '');
  };

  /** A typed name is added straight away; without one, the department opens on its list. */
  const createOccupation = (name: string) => {
    if (!departmentId) return;
    if (!name) setEditingDepartmentId(departmentId);
    else addOccupation.mutate({ departmentId, name }, { onSuccess: (added) => setValue('occupationId', added.id, { shouldDirty: true }) });
  };

  const onSubmit = async (data: UserFields) => {
    setSubmitError(null);
    const departmentPayload = data.departmentId || undefined;
    const storePayload = data.storeId || undefined;
    const phone = data.phone?.trim() || undefined;
    const dressTypeId = data.dressTypeId || null;
    const reportsToId = data.reportsToId || null;

    if (isEditing && user) {
      const payload: UpdateUserPayload = {};
      if (data.firstName !== user.firstName) payload.firstName = data.firstName;
      if ((data.lastName ?? '') !== (user.lastName ?? '')) payload.lastName = data.lastName ?? '';
      if (data.email.trim().toLowerCase() !== user.email.toLowerCase()) payload.email = data.email;
      if ((phone ?? null) !== ((user.phone?.trim() || null))) payload.phone = phone ?? '';
      if (!isPcEditing && data.role !== user.role) payload.role = data.role;
      if (!isPcEditing && (data.customRoleId || null) !== (user.customRoleId ?? null)) payload.customRoleId = data.customRoleId || null;
      if ((departmentPayload ?? null) !== (user.departmentId ?? null)) payload.departmentId = departmentPayload ?? null;
      if ((data.occupationId || null) !== (user.occupationId ?? null)) payload.occupationId = data.occupationId || null;
      if ((storePayload ?? null) !== (user.storeId ?? null)) payload.storeId = storePayload ?? null;
      if ((data.gender || null) !== (user.gender ?? null)) payload.gender = data.gender || null;
      if (dressTypeId !== (user.dressTypeId ?? null)) payload.dressTypeId = dressTypeId;
      if (reportsToId !== (user.reportsToId ?? null)) payload.reportsToId = reportsToId;
      if (JSON.stringify([...data.weekOffDays].sort()) !== JSON.stringify([...(user.weekOffDays ?? [])].sort())) payload.weekOffDays = data.weekOffDays;
      const employeeId = data.employeeId?.trim().toUpperCase() ?? '';
      if (me?.role === 'ADMIN' && employeeId && employeeId !== (user.employeeId ?? '')) payload.employeeId = employeeId;
      if (me?.role === 'ADMIN' && data.canCompleteAll !== (user.canCompleteAll ?? false)) payload.canCompleteAll = data.canCompleteAll;
      if (canSetQuestionView && data.checklistQuestionView !== (user.checklistQuestionView ?? false)) payload.checklistQuestionView = data.checklistQuestionView;

      if (Object.keys(payload).length === 0) {
        onClose();
        return;
      }
      if (payload.role || payload.customRoleId !== undefined) {
        const fromLabel = user.customRoleId ? (customRoles?.find((r) => r.id === user.customRoleId)?.name ?? ROLE_META[user.role].label) : ROLE_META[user.role].label;
        const toCustomRole = payload.customRoleId ? customRoles?.find((r) => r.id === payload.customRoleId) : undefined;
        const toLabel = toCustomRole ? toCustomRole.name : ROLE_META[payload.role ?? user.role].label;
        const ok = await confirm({
          title: `Change ${fullName(user)} to ${toLabel}?`,
          description: `They go from ${fromLabel} to ${toLabel}. What they can see and do changes right away.`,
          confirmLabel: 'Change role',
        });
        if (!ok) return;
      }
      updateMutation.mutate({ id: user.id, payload }, { onSuccess: onClose, onError: handleSaveError });
      return;
    }

    if (!data.password) return;
    const password = data.password;

    createMutation.mutate(
      {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone,
        password,
        role: data.role,
        customRoleId: data.customRoleId || undefined,
        departmentId: departmentPayload,
        occupationId: data.occupationId || undefined,
        storeId: storePayload,
        gender: data.gender || undefined,
        dressTypeId: dressTypeId ?? undefined,
        reportsToId: reportsToId ?? undefined,
        weekOffDays: data.weekOffDays.length > 0 ? data.weekOffDays : undefined,
        sendSetupCode: emailCode,
      },
      {
        onSuccess: (createdUser) => {
          onCreated?.(createdUser);
          setCreated({ user: createdUser, password, codeSent: createdUser.setupCodeSent });
        },
        onError: handleSaveError,
      },
    );
  };

  function handleSaveError(err: unknown) {
    if (err instanceof Error && /employee id/i.test(err.message)) {
      setError('employeeId', { type: 'server', message: err.message });
      setFocus('employeeId');
      return;
    }
    if (isDuplicateEmail(err) && err instanceof Error && /phone/i.test(err.message)) {
      setError('phone', { type: 'server', message: 'Someone already uses this phone number' });
      setFocus('phone');
      return;
    }
    if (isDuplicateEmail(err)) {
      setError('email', { type: 'server', message: 'Someone already uses this email' });
      setFocus('email');
      return;
    }
    setSubmitError(err instanceof Error ? err.message : `Could not ${isEditing ? 'save' : 'create'} this user.`);
  }

  const picked = departments?.find((d) => d.id === departmentId);
  const departmentName = picked?.name;
  const mainDepartment = picked?.parentId ? departments?.find((d) => d.id === picked.parentId) : picked;
  const mainId = mainDepartment?.id ?? '';
  const subDepartmentOptions = useMemo(
    () => (departments ?? [])
      .filter((d) => !!mainId && d.parentId === mainId && (d.isActive || d.id === departmentId))
      .sort(byShortName)
      .map((d) => ({ value: d.id, label: d.shortName })),
    [departments, mainId, departmentId],
  );
  const occupationChoices = useMemo(() => occupationOptions(departments ?? [], departmentId), [departments, departmentId]);
  const occupationName = occupationChoices.find((o) => o.value === occupationId)?.label;
  const departmentStoreId = picked?.storeId ?? null;
  const departmentStoreName = departmentStoreId ? stores?.find((s) => s.id === departmentStoreId)?.name : undefined;

  const departmentsHere = useMemo(
    () => departments?.filter((d) => !d.parentId && (d.id === mainId || (d.isActive && (!storeId || !d.storeId || d.storeId === storeId)))),
    [departments, storeId, mainId],
  );
  const storeName = stores?.find((s) => s.id === storeId)?.name;
  const previewName = [firstNameValue, lastNameValue].map((v) => v?.trim()).filter(Boolean).join(' ');

  const departmentWarning =
    isDepartmentHead(role) && !departmentId
      ? `${ROLE_META[role].label}s need a department so they can see their team’s work.`
      : null;
  const storeWarning =
    departmentStoreId && storeId && departmentStoreId !== storeId
      ? `${departmentName ?? 'This department'} belongs to ${departmentStoreName ?? 'another store'}, so this is a different store.`
      : null;

  const footer = created ? undefined : (
    <>
      <Button type="button" variant="outline" size="sm" onClick={requestClose} disabled={isPending}>
        Cancel
      </Button>
      <Button type="submit" form="user-form" variant="primary" size="sm" isLoading={isPending}>
        {isEditing ? 'Save changes' : 'Create user'}
      </Button>
    </>
  );

  const modalTitle = created ? 'User created' : isEditing ? 'Edit user' : 'New user';
  const modalDescription = created
    ? `${fullName(created.user)} can now sign in.`
    : isEditing
      ? 'Update their details, role and where they work.'
      : 'Create an account and choose what they can see.';

  return (
    <Modal hideDescriptionOnPhone={!created}
      open
      onClose={created ? requestCloseCreated : requestClose}
      icon={isEditing ? <UserPen className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
      title={modalTitle}
      description={modalDescription}
      footer={footer}
      size="lg"
      draggable
    >
      {created ? (
        <PasswordSharedPanel password={created.password} email={created.user.email} codeSent={created.codeSent} onDone={onClose} />
      ) : (
        <>
          <form id="user-form" onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <fieldset disabled={isPending} className="load-in flex flex-col gap-5 disabled:opacity-60">
              <FormPreview
                tone={badgeTone(departmentName ? departmentId : null)}
                lead={
                  isEditing && user ? (
                    <AvatarUpload
                      compact
                      name={fullName(user)}
                      src={resolveAvatarUrl(avatarUrl)}
                      isUploading={uploadAvatarMutation.isPending}
                      isRemoving={removeAvatarMutation.isPending}
                      onUpload={(file) => uploadAvatarMutation.mutate({ id: user.id, file }, { onSuccess: (updated) => setAvatarUrl(updated.avatarUrl) })}
                      onRemove={() => removeAvatarMutation.mutate(user.id, { onSuccess: (updated) => setAvatarUrl(updated.avatarUrl) })}
                    />
                  ) : (
                    <Avatar name={previewName || 'New person'} size="lg" />
                  )
                }
                title={previewName || 'New person'}
                subtitle={emailValue?.trim() || 'Email not added yet'}
                facts={[
                  { icon: ROLE_LOOK[role].icon, label: pickedCustomRole?.name ?? ROLE_META[role].label },
                  departmentName ? { icon: Building2, label: departmentName } : isDepartmentHead(role) && { icon: AlertCircle, label: 'No department', warn: true },
                  !!occupationName && { icon: BriefcaseBusiness, label: occupationName },
                  !!storeName && departmentStoreId !== storeId && { icon: Store, label: storeName },
                  weekOffValue.length > 0
                    ? { icon: CalendarOff, label: `Off ${formatWeekdays(weekOffValue)}` }
                    : inheritedOff && { icon: CalendarOff, label: `Off ${formatWeekdays(inheritedOff.days)} (${inheritedOff.from})` },
                ]}
              />

              <FormSection title="Basics" icon={User} description="Who they are and how to reach them.">
                <div className="grid grid-cols-2 items-end gap-3">
                  <Input id="firstName" label="First name" icon={User} autoComplete="off" error={errors.firstName?.message} {...register('firstName')} />
                  <Input id="lastName" label="Last name (optional)" autoComplete="off" error={errors.lastName?.message} {...register('lastName')} />
                </div>

                <Input id="email" label="Email address" type="email" icon={Mail} autoComplete="off" error={errors.email?.message} {...register('email')} />

                <div className={cn('grid grid-cols-1 gap-4 sm:gap-3', isEditing && 'sm:grid-cols-2')}>
                  <Input id="phone" label="Phone (optional)" type="tel" inputMode="tel" icon={Phone} autoComplete="off" error={errors.phone?.message} {...register('phone')} />
                  {isEditing && (
                    <Input
                      id="employeeId"
                      label="Employee ID"
                      icon={IdCard}
                      autoComplete="off"
                      readOnly={me?.role !== 'ADMIN'}
                      placeholder={user?.employeeId ? undefined : 'Given automatically'}
                      error={errors.employeeId?.message}
                      {...register('employeeId')}
                    />
                  )}
                </div>
                {!isEditing && (
                  <p className="flex items-center gap-1.5 t-meta text-text-muted"><IdCard className="size-4 shrink-0" aria-hidden />An employee ID is given automatically.</p>
                )}
              </FormSection>

              {!isPcEditing && (
              <FormSection title="Access" icon={ShieldCheck} tone="bg-gold-deep" description="How they sign in and what they can see.">
                {!isEditing && (
                  <div className="flex flex-col gap-2">
                    <Controller
                      control={control}
                      name="password"
                      render={({ field }) => (
                        <Input
                          id="password"
                          label="Password"
                          type={showPassword ? 'text' : 'password'}
                          placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                          icon={KeyRound}
                          autoComplete="new-password"
                          error={errors.password?.message}
                          suffix={<PasswordVisibilityToggle shown={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
                          value={field.value ?? ''}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          ref={field.ref}
                        />
                      )}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setValue('password', generatePassword(), { shouldDirty: true, shouldValidate: true });
                          setShowPassword(true);
                        }}
                      >
                        <Wand2 aria-hidden />
                        Generate
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => copyText(passwordValue ?? '')}
                        disabled={!passwordValue}
                      >
                        <Copy aria-hidden />
                        Copy
                      </Button>
                    </div>
                    <ToggleList>
                      <ToggleField
                        id="send-setup-code"
                        icon={Mail}
                        label="Email them a code to set their own password"
                        description="A 6-digit code, good for 24 hours. The password above works too."
                        checked={emailCode}
                        onChange={setEmailCode}
                      />
                    </ToggleList>
                  </div>
                )}

                <FormField label="Role" hint={pickedCustomRole ? pickedCustomRole.description ?? undefined : ROLE_META[role].description}>
                  <Controller
                    control={control}
                    name="role"
                    render={({ field }) => (
                      <RolePicker
                        role={field.value}
                        customRoleId={customRoleId}
                        customRoles={customRoles ?? []}
                        roleChoices={roleChoices}
                        onRoleChange={(next) => {
                          field.onChange(next);
                          if (customRoleId) setValue('customRoleId', '', { shouldDirty: true });
                        }}
                        onPickCustomRole={(cr) => {
                          field.onChange(cr.baseRole);
                          setValue('customRoleId', cr.id, { shouldDirty: true });
                        }}
                      />
                    )}
                  />
                </FormField>

                {isEditing && me?.role === 'ADMIN' && (
                  <Controller
                    control={control}
                    name="canCompleteAll"
                    render={({ field }) => (
                      <ToggleList>
                        <ToggleField
                          id="can-complete-all"
                          icon={CheckCheck}
                          label="Can use Complete all"
                          description="Close every open question on checklists they review, with a reason."
                          checked={field.value}
                          onChange={field.onChange}
                        />
                      </ToggleList>
                    )}
                  />
                )}
              </FormSection>
              )}

              <FormSection title="Placement" icon={Building2} tone="bg-status-approve" description="Their store, department, sub-department and occupation, and who they report to.">
                <FormField htmlFor="storeId" label="Store" warning={storeWarning}>
                  <Controller
                    control={control}
                    name="storeId"
                    render={({ field }) => (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 min-w-0">
                          <Combobox
                            label="Store"
                            id="storeId"
                            icon={Store}
                            value={field.value ?? ''}
                            onChange={(id) => handleStoreChange(id, field.onChange)}
                            isLoading={isStoresLoading}
                            placeholder="Search stores..."
                            emptyOptionLabel="No store"
                            options={(stores ?? []).map((s) => ({ value: s.id, label: s.name }))}
                            onCreateNew={(query) => setCreatingStore(query)}
                            createNewLabel="Create new store"
                          />
                        </div>
                        {field.value && (
                          <EditPickedButton label={`Edit ${stores?.find((s) => s.id === field.value)?.name ?? 'store'}`} onClick={() => setEditingStoreId(field.value ?? null)} />
                        )}
                      </div>
                    )}
                  />
                </FormField>

                <FormField htmlFor="departmentId" label="Department" warning={departmentWarning}>
                  <Controller
                    control={control}
                    name="departmentId"
                    render={({ field }) => (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 min-w-0">
                          <DepartmentField
                            id="departmentId"
                            value={mainId || (field.value ?? '')}
                            onChange={(id) => handleDepartmentChange(id, field.onChange)}
                            departments={departmentsHere}
                            isLoading={isDepartmentsLoading}
                            noneLabel="No department"
                            onCreateNew={() => setCreatingDepartment({ name: '' })}
                          />
                        </div>
                        {mainDepartment && (
                          <EditPickedButton label={`Edit ${mainDepartment.name}`} onClick={() => setEditingDepartmentId(mainId)} />
                        )}
                      </div>
                    )}
                  />
                </FormField>

                {mainDepartment && (
                  <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 sm:gap-3">
                    <FormField htmlFor="subDepartmentId" label="Sub-department (optional)">
                      <Controller
                        control={control}
                        name="departmentId"
                        render={({ field }) => (
                          <Combobox
                            id="subDepartmentId"
                            label="Sub-department"
                            icon={Network}
                            value={picked?.parentId ? picked.id : ''}
                            onChange={(id) => handleDepartmentChange(id || mainId, field.onChange)}
                            placeholder="Search sub-departments..."
                            emptyOptionLabel="No sub-department"
                            options={subDepartmentOptions}
                            onCreateNew={(name) => setCreatingDepartment({ name, parent: mainDepartment })}
                            createNewLabel="Create new sub-department"
                          />
                        )}
                      />
                    </FormField>
                    <FormField htmlFor="occupationId" label="Occupation (optional)">
                      <Controller
                        control={control}
                        name="occupationId"
                        render={({ field }) => (
                          <Combobox
                            id="occupationId"
                            label="Occupation"
                            icon={BriefcaseBusiness}
                            value={field.value}
                            onChange={field.onChange}
                            isLoading={addOccupation.isPending}
                            placeholder="Search occupations..."
                            emptyOptionLabel="No occupation"
                            options={occupationChoices}
                            onCreateNew={createOccupation}
                            createNewLabel="Create new occupation"
                            searchable
                            searchPlaceholder="Search, or type a new one…"
                          />
                        )}
                      />
                    </FormField>
                  </div>
                )}

                <FormField
                  htmlFor="reportsToId"
                  label="Reports to"
                  hint={
                    autoPicked
                      ? `Set from ${headDepartmentName}. A late approval in their area is flagged to this person as well.`
                      : departmentId && !departmentHead && !reportsToPerson
                        ? `${departmentName} has no head yet, so pick someone or leave it empty.`
                        : 'Their own head. A late approval in their area is flagged to this person as well.'
                  }
                >
                  {showHeadSummary ? (
                    <div className="flex items-center gap-2 rounded-xl border border-border px-3 py-2">
                      <Avatar name={fullName(reportsToPerson!)} src={resolveAvatarUrl(reportsToPerson!.avatarUrl)} size="sm" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate t-card font-display font-semibold text-text">{fullName(reportsToPerson!)}</span>
                        <span className="truncate t-meta text-text-muted">{ROLE_META[reportsToPerson!.role].label}{autoPicked ? ` · ${headDepartmentName} head` : ''}</span>
                      </span>
                      <Button type="button" variant="outline" size="sm" onClick={() => setOverrideReportsTo(true)}>
                        Change
                      </Button>
                    </div>
                  ) : (
                    <Controller
                      control={control}
                      name="reportsToId"
                      render={({ field }) => (
                        <Combobox
                          id="reportsToId"
                          icon={Network}
                          value={field.value}
                          onChange={(value) => {
                            field.onChange(value);
                            autoFilledHead.current = null;
                          }}
                          label="Reports to"
                          isLoading={isUsersLoading}
                          placeholder="Nobody"
                          emptyOptionLabel="Nobody"
                          options={reportsToOptions}
                        />
                      )}
                    />
                  )}
                </FormField>
              </FormSection>

              <FormSection title="Checklist settings" icon={ClipboardCheck} tone="bg-success-strong" description="Used by audits and daily checklists.">
                {canSetQuestionView && (
                  <Controller
                    control={control}
                    name="checklistQuestionView"
                    render={({ field }) => (
                      <ToggleList>
                        <ToggleField
                          id="checklist-question-view"
                          icon={ListChecks}
                          label="Show questions, not checklist names"
                          description="Suits people who fill many checklists."
                          checked={field.value}
                          onChange={field.onChange}
                        />
                      </ToggleList>
                    )}
                  />
                )}
                <FormField label="Gender (optional)" hint="Used to pick the right uniform checklist in audits.">
                  <Controller
                    control={control}
                    name="gender"
                    render={({ field }) => (
                      <Segmented
                        label="Gender"
                        options={GENDER_CHOICES}
                        className="w-full [&>button]:flex-1"
                        value={field.value}
                        onChange={(value) => {
                          field.onChange(value);
                          const picked = dressTypes?.find((t) => t.id === getValues('dressTypeId'));
                          if (picked?.gender && value && picked.gender !== value) {
                            setValue('dressTypeId', '', { shouldDirty: true });
                          }
                        }}
                      />
                    )}
                  />
                </FormField>

                <FormField
                  htmlFor="dressTypeId"
                  label="Dress type (optional)"
                  hint="A team check looks at them against this type's list. No type uses their gender's list."
                >
                  <Controller
                    control={control}
                    name="dressTypeId"
                    render={({ field }) => (
                      <Combobox
                        label="Dress type"
                        id="dressTypeId"
                        icon={Shirt}
                        value={field.value}
                        onChange={field.onChange}
                        isLoading={isDressTypesLoading}
                        placeholder="No type"
                        emptyOptionLabel="No type"
                        options={dressTypeOptions}
                        onCreateNew={(query) => setCreatingDressType(query)}
                        createNewLabel="Create new type"
                      />
                    )}
                  />
                </FormField>

                <FormField
                  label="Week off"
                  hint={inheritedOff && weekOffValue.length === 0 ? `No week off set here, so they follow ${inheritedOff.from}: off ${formatWeekdays(inheritedOff.days)}. Pick days to override it.` : 'No daily checklists for them on these days.'}
                  error={errors.weekOffDays?.message}
                >
                  <Controller
                    control={control}
                    name="weekOffDays"
                    render={({ field }) => (
                      <WeekdayPicker value={field.value} onChange={field.onChange} tone="off" maxSelected={6} aria-label="Weekly days off" />
                    )}
                  />
                </FormField>
              </FormSection>
            </fieldset>

            {submitError && <InlineError message={submitError} />}
          </form>

          {isEditing && user && <ResetPasswordSection userId={user.id} email={user.email} />}
        </>
      )}

      {creatingDepartment !== null && (
        <DepartmentForm
          nested
          onClose={() => setCreatingDepartment(null)}
          prefillName={creatingDepartment.name}
          parent={creatingDepartment.parent}
          prefillStoreId={storeId}
          onCreated={(createdDept) => handleDepartmentChange(createdDept.id, (value) => setValue('departmentId', value, { shouldValidate: true, shouldDirty: true }), createdDept.storeId)}
        />
      )}

      {editingDepartmentId && departments?.find((d) => d.id === editingDepartmentId) && (
        <DepartmentForm nested department={departments.find((d) => d.id === editingDepartmentId)} onClose={() => setEditingDepartmentId(null)} />
      )}

      {editingStoreId && stores?.find((s) => s.id === editingStoreId) && (
        <StoreForm nested store={stores.find((s) => s.id === editingStoreId)} onClose={() => setEditingStoreId(null)} />
      )}

      {creatingDressType !== null && (
        <DressTypeFormDialog
          nested
          prefillName={creatingDressType}
          onClose={() => setCreatingDressType(null)}
          onCreated={(created) => setValue('dressTypeId', created.id, { shouldValidate: true, shouldDirty: true })}
        />
      )}

      {creatingStore !== null && (
        <StoreForm
          nested
          onClose={() => setCreatingStore(null)}
          prefillName={creatingStore}
          onCreated={(createdStore) => setValue('storeId', createdStore.id, { shouldValidate: true, shouldDirty: true })}
        />
      )}
    </Modal>
  );
};
