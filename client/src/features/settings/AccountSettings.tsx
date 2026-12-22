import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { User as UserIcon, Phone, Mail, KeyRound, Eye, EyeOff, CalendarOff, Smartphone } from 'lucide-react';
import { Input, Button, Skeleton, AvatarUpload, WeekdayPicker, weekdayShortName, RoleChip, InlineError } from '../../components';
import { resolveAvatarUrl } from '../../lib/uploadsBase';
import { GetAppOptions } from '../getApp';
import {
  useMyProfileQuery,
  useUpdateMyProfileMutation,
  useChangeMyPasswordMutation,
  useUploadMyAvatarMutation,
  useRemoveMyAvatarMutation,
} from './hook';
import { SettingsCard } from './SettingsCard';
import { useAuth } from '../../context/AuthContext';

const profileSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().optional(),
  phone: z.string().trim().optional(),
});
type ProfileFields = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });
type PasswordFields = z.infer<typeof passwordSchema>;

const PasswordToggle = ({ shown, onToggle }: { shown: boolean; onToggle: () => void }) => (
  <button
    type="button"
    onClick={onToggle}
    className="flex items-center justify-center rounded-md text-text-light hover:text-text transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
    aria-label={shown ? 'Hide password' : 'Show password'}
  >
    {shown ? <EyeOff size={16} /> : <Eye size={16} />}
  </button>
);

const WeekOffCard = ({ initial, isSaving, onSave, readOnly }: { initial: number[]; isSaving: boolean; onSave: (days: number[]) => void; readOnly: boolean }) => {
  const [days, setDays] = useState<number[]>(initial);
  const dirty = days.join(',') !== initial.join(',');
  return (
    <SettingsCard
      icon={CalendarOff}
      title="Week off"
      aside={<span className="rounded-full border border-border/60 bg-surface-hover/50 px-2 py-0.5 t-meta font-display font-semibold text-text-secondary">{days.length ? days.map(weekdayShortName).join(', ') : 'None'}</span>}
      hint={readOnly ? 'An admin or PC sets your days off. Ask them if they need to change.' : "You won't get daily checklists on these days."}
    >
      <WeekdayPicker value={days} onChange={setDays} tone="off" maxSelected={6} disabled={readOnly} aria-label="Your weekly days off" />
      {!readOnly && (
        <div className="flex justify-end">
          <Button type="button" variant="primary" size="sm" isLoading={isSaving} disabled={!dirty} onClick={() => onSave(days)}>
            Save week off
          </Button>
        </div>
      )}
    </SettingsCard>
  );
};

export const AccountSettings = () => {
  const { user } = useAuth();
  const canEditHrFields = user?.role === 'ADMIN' || user?.role === 'PC';
  const { data: profile, isPending, isError, refetch } = useMyProfileQuery();
  const updateProfileMut = useUpdateMyProfileMutation();
  const uploadAvatarMut = useUploadMyAvatarMutation();
  const removeAvatarMut = useRemoveMyAvatarMutation();
  const changePasswordMut = useChangeMyPasswordMutation();

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const {
    register: registerProfile,
    handleSubmit: handleProfileSubmit,
    reset: resetProfile,
    formState: { errors: profileErrors, isDirty: profileDirty },
  } = useForm<ProfileFields>({ resolver: zodResolver(profileSchema) });

  const initializedRef = useRef(false);
  useEffect(() => {
    if (profile && !initializedRef.current) {
      resetProfile({ firstName: profile.firstName, lastName: profile.lastName ?? '', phone: profile.phone ?? '' });
      initializedRef.current = true;
    }
  }, [profile, resetProfile]);

  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    reset: resetPasswordForm,
    formState: { errors: passwordErrors },
  } = useForm<PasswordFields>({ resolver: zodResolver(passwordSchema) });

  const onProfileSubmit = (data: ProfileFields) =>
    updateProfileMut.mutate(
      { firstName: data.firstName, lastName: data.lastName || undefined, ...(canEditHrFields ? { phone: data.phone || undefined } : {}) },
      {
        onSuccess: (updated) =>
          resetProfile({ firstName: updated.firstName, lastName: updated.lastName ?? '', phone: updated.phone ?? '' }),
      },
    );

  const onPasswordSubmit = (data: PasswordFields) =>
    changePasswordMut.mutate(
      { currentPassword: data.currentPassword, newPassword: data.newPassword },
      { onSuccess: () => resetPasswordForm() },
    );

  if (isError && !profile) {
    return (
      <div className="w-full">
        <InlineError message="Couldn't load your profile." onRetry={() => void refetch()} />
      </div>
    );
  }

  if (isPending || !profile) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full">
        <Skeleton className="h-96 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  const weekOff = profile.weekOffDays ?? [];
  const summary = [
    { key: 'email', label: 'Email', value: profile.email, icon: Mail },
    { key: 'phone', label: 'Phone', value: profile.phone || 'Not set', icon: Phone },
    { key: 'off', label: 'Week off', value: weekOff.length ? weekOff.map(weekdayShortName).join(', ') : 'None', icon: CalendarOff },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start w-full">
      <section aria-label="Your profile" className="flex flex-col gap-4 p-4 sm:p-5 rounded-2xl border border-border/60 bg-surface sm:flex-row sm:items-center sm:gap-6 lg:col-span-2">
        <AvatarUpload
          name={`${profile.firstName} ${profile.lastName ?? ''}`}
          src={resolveAvatarUrl(profile.avatarUrl)}
          isUploading={uploadAvatarMut.isPending}
          isRemoving={removeAvatarMut.isPending}
          onUpload={(file) => uploadAvatarMut.mutate(file)}
          onRemove={() => removeAvatarMut.mutate()}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <p className="min-w-0 t-title font-display font-bold text-text line-clamp-2 leading-snug">{profile.firstName} {profile.lastName ?? ''}</p>
            <RoleChip role={profile.role} />
          </div>
          <dl className="grid grid-cols-1 gap-2 border-t border-border/50 pt-3 sm:grid-cols-3">
            {summary.map(({ key, label, value, icon: Icon }) => (
              <div key={key} className="flex min-w-0 items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-500/10 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300">
                  <Icon size={16} aria-hidden />
                </span>
                <div className="flex min-w-0 flex-col">
                  <dt className="t-meta font-display font-medium text-text-muted">{label}</dt>
                  <dd className="truncate t-card font-display font-semibold text-text" title={value}>{value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="flex flex-col gap-6">
        <form onSubmit={handleProfileSubmit(onProfileSubmit)} noValidate>
          <SettingsCard icon={UserIcon} title="Personal details" hint="Your name and phone show up next to your work across the app.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input id="firstName" label="First name" icon={UserIcon} error={profileErrors.firstName?.message} {...registerProfile('firstName')} />
              <Input id="lastName" label="Last name (optional)" icon={UserIcon} error={profileErrors.lastName?.message} {...registerProfile('lastName')} />
            </div>
            <div className="flex flex-col gap-1">
              <Input id="email" label="Email address" icon={Mail} value={profile.email} readOnly disabled />
              <p className="t-meta text-text-muted px-1">Contact an admin to change your email address.</p>
            </div>
            <div className="flex flex-col gap-1">
              <Input id="phone" label={canEditHrFields ? 'Phone (optional)' : 'Phone'} icon={Phone} error={profileErrors.phone?.message} disabled={!canEditHrFields} {...registerProfile('phone')} />
              {!canEditHrFields && <p className="t-meta text-text-muted px-1">Your phone links your WhatsApp account. Contact an admin or PC to change it.</p>}
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" isLoading={updateProfileMut.isPending} disabled={!profileDirty}>Save changes</Button>
            </div>
          </SettingsCard>
        </form>

        <SettingsCard icon={Smartphone} title="Get the app" hint="The app is the same KaryaOS, just faster to open and with alerts on your phone.">
          <GetAppOptions />
        </SettingsCard>
      </div>

      <div className="flex flex-col gap-6">
        <WeekOffCard
          key={weekOff.join(',')}
          initial={weekOff}
          readOnly={!canEditHrFields}
          isSaving={updateProfileMut.isPending}
          onSave={(weekOffDays) => updateProfileMut.mutate({ weekOffDays })}
        />

        <form onSubmit={handlePasswordSubmit(onPasswordSubmit)} noValidate>
          <SettingsCard icon={KeyRound} title="Password" hint="Changing your password signs you out of every device. You will need to sign back in with the new one.">
            <Input
              id="currentPassword"
              label="Current password"
              type={showCurrent ? 'text' : 'password'}
              autoComplete="current-password"
              error={passwordErrors.currentPassword?.message}
              suffix={<PasswordToggle shown={showCurrent} onToggle={() => setShowCurrent((v) => !v)} />}
              {...registerPassword('currentPassword')}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(['newPassword', 'confirmPassword'] as const).map((field) => (
                <Input
                  key={field}
                  id={field}
                  label={field === 'newPassword' ? 'New password' : 'Confirm new password'}
                  placeholder={field === 'newPassword' ? 'Min. 8 characters' : undefined}
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  error={passwordErrors[field]?.message}
                  suffix={<PasswordToggle shown={showNew} onToggle={() => setShowNew((v) => !v)} />}
                  {...registerPassword(field)}
                />
              ))}
            </div>
            {changePasswordMut.isError && (
              <p role="alert" className="t-meta text-danger text-center">
                {changePasswordMut.error instanceof Error ? changePasswordMut.error.message : 'Failed to change password.'}
              </p>
            )}
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" isLoading={changePasswordMut.isPending}>Change password</Button>
            </div>
          </SettingsCard>
        </form>
      </div>
    </div>
  );
};
