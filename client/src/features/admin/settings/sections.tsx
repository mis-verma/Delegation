import { useState, type ComponentProps, type ReactNode } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { Construction, Bell, Check, Clock, ListChecks, KeyRound, Camera, Building2, Database, Upload, Smartphone, ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input, Textarea } from '../../../components';
import { useSettingsQuery, useUploadLogoMutation, useRemoveLogoMutation } from '../hook';
import { resolveLogoUrl } from '../../../lib/uploadsBase';
import { SettingsCard } from '../../settings/SettingsCard';
import { LogoUpload } from './LogoUpload';
import { SwitchRow } from './SwitchRow';
import { AdminCodeCheck } from './AdminCodeCheck';
import { AlarmTimesField } from './AlarmTimesField';
import { IMAGE_TYPE_OPTIONS, type SettingsFields } from './schema';

type NumericField =
  | 'defaultTatHours'
  | 'maxUploadSizeMb'
  | 'maxUploadFiles'
  | 'autoCloseDays'
  | 'accessTokenExpiresMinutes'
  | 'refreshTokenExpiresDays'
  | 'auditRetentionDays'
  | 'checklistAuditRetentionDays'
  | 'notificationRetentionDays'
  | 'inboundMessageRetentionDays';

type SwitchField = 'notifyTaskDeadlineReminders' | 'notifyChecklistOverdueReminders' | 'liveOnlyAttachments' | 'requireAdminLoginCode' | 'maintenanceMode';

interface AdminOnlyProps {
  show: boolean;
  children: ReactNode;
}

export const AdminOnly = ({ show, children }: AdminOnlyProps) => <div className={show ? 'contents' : 'hidden'}>{children}</div>;

interface SectionProps {
  isAdmin: boolean;
}

const NumberField = ({ name, label, suffix }: { name: NumericField; label: string; suffix?: string }) => {
  const { register, formState: { errors } } = useFormContext<SettingsFields>();
  return (
    <Input
      id={name}
      label={label}
      type="number"
      step="1"
      suffix={suffix ? <span className="t-meta text-text-light">{suffix}</span> : undefined}
      error={errors[name]?.message}
      {...register(name, { valueAsNumber: true })}
    />
  );
};

interface SwitchFieldProps extends Omit<ComponentProps<typeof SwitchRow>, 'id' | 'checked' | 'onChange'> {
  name: SwitchField;
}

const SwitchFieldRow = ({ name, ...rest }: SwitchFieldProps) => {
  const { control } = useFormContext<SettingsFields>();
  return <Controller control={control} name={name} render={({ field }) => <SwitchRow {...rest} id={name} checked={field.value} onChange={field.onChange} />} />;
};

const Divider = () => <div className="h-px w-full bg-border" />;

const TwoColumns = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>;

export const GeneralSection = () => {
  const { register, formState: { errors } } = useFormContext<SettingsFields>();
  const { data: settings } = useSettingsQuery();
  const uploadLogoMutation = useUploadLogoMutation();
  const removeLogoMutation = useRemoveLogoMutation();
  const [logoOverride, setLogoOverride] = useState<string | null | undefined>(undefined);
  const logoUrl = logoOverride === undefined ? (settings?.logoUrl ?? null) : logoOverride;

  return (
    <>
      <SettingsCard icon={Building2} title="Branding" hint="Shown in the header, footer, login screen, and as the sender name on emails.">
        <LogoUpload
          src={resolveLogoUrl(logoUrl)}
          isUploading={uploadLogoMutation.isPending}
          isRemoving={removeLogoMutation.isPending}
          onUpload={(file) => uploadLogoMutation.mutate(file, { onSuccess: (updated) => setLogoOverride(updated.logoUrl) })}
          onRemove={() => removeLogoMutation.mutate(undefined, { onSuccess: (updated) => setLogoOverride(updated.logoUrl) })}
        />
        <Input id="orgName" label="Organization name" placeholder="Karya" error={errors.orgName?.message} {...register('orgName')} />
      </SettingsCard>

      <SettingsCard icon={Smartphone} title="Mobile app" hint="Shown on everyone's profile under Get the app, and on the page people open from the app link. Leave a box empty to hide that button.">
        <Input id="androidAppUrl" label="Android app download link" placeholder="https://..." inputMode="url" error={errors.androidAppUrl?.message} {...register('androidAppUrl')} />
        <Input id="iosAppUrl" label="iPhone App Store link" placeholder="https://apps.apple.com/..." inputMode="url" error={errors.iosAppUrl?.message} {...register('iosAppUrl')} />
      </SettingsCard>

    </>
  );
};

export const TicketsSection = ({ isAdmin }: SectionProps) => {
  const { control, formState: { errors } } = useFormContext<SettingsFields>();
  return (
    <SettingsCard icon={Upload} title="Tickets and uploads" hint="The default due time for a new ticket, and the limits on what people can attach.">
      <NumberField name="defaultTatHours" label="Default ticket TAT (hours)" suffix="hours" />

      <AdminOnly show={isAdmin}>
        <TwoColumns>
          <NumberField name="maxUploadSizeMb" label="Max upload size per file" suffix="MB" />
          <NumberField name="maxUploadFiles" label="Max files per upload" />
        </TwoColumns>

        <Controller
          control={control}
          name="allowedImageTypes"
          render={({ field }) => (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-display font-semibold text-text-secondary">Allowed image types</span>
              <div role="group" aria-label="Allowed image types" className="grid grid-cols-3 gap-2 sm:gap-3">
                {IMAGE_TYPE_OPTIONS.map((opt) => {
                  const checked = field.value?.includes(opt.value) ?? false;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => field.onChange(checked ? (field.value ?? []).filter((v: string) => v !== opt.value) : [...(field.value ?? []), opt.value])}
                      className={cn(
                        'relative flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border p-2 outline-none transition-[border-color,background-color] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985]',
                        checked ? 'border-primary-500 bg-primary-500/10 dark:bg-primary-500/15' : 'border-border/60 bg-surface hover:border-border-hover',
                      )}
                    >
                      <span aria-hidden className={cn('flex size-9 items-center justify-center rounded-lg', checked ? 'bg-primary-600 text-white dark:bg-primary-400' : 'bg-surface-hover text-text-muted')}>
                        <ImageIcon size={16} strokeWidth={2.25} />
                      </span>
                      <span className={cn('t-card font-display font-bold', checked ? 'text-primary-800 dark:text-primary-200' : 'text-text-secondary')}>{opt.label}</span>
                      <span aria-hidden className={cn('absolute top-2 right-2 flex size-4 items-center justify-center rounded-full', checked ? 'bg-primary-600 text-white dark:bg-primary-400' : 'border border-border-hover')}>
                        {checked && <Check size={10} strokeWidth={3.5} />}
                      </span>
                    </button>
                  );
                })}
              </div>
              {errors.allowedImageTypes && <span className="t-meta font-medium text-danger">{errors.allowedImageTypes.message}</span>}
            </div>
          )}
        />

        <NumberField name="autoCloseDays" label="Close waiting approvals after" suffix="days" />
        <p className="t-meta text-text-muted">A ticket or delegation that was handed in and nobody approved closes by itself after this many days. Set 0 to turn it off.</p>
      </AdminOnly>
    </SettingsCard>
  );
};

export const NotificationsSection = ({ isAdmin }: SectionProps) => (
  <SettingsCard icon={Bell} title="Notification defaults">
    <SwitchFieldRow name="notifyTaskDeadlineReminders" icon={Clock} tone="bg-primary-700 dark:bg-primary-400" label="Delegation deadline reminders" description="Notify assignees as a delegation's due date approaches." />
    <AdminOnly show={isAdmin}>
      <Divider />
      <SwitchFieldRow
        name="liveOnlyAttachments"
        icon={Camera}
        tone="bg-coral-500"
        label="Live camera only for ticket photos"
        description="Ticket and delegation photos must be taken with the camera. The Gallery button is hidden."
      />
    </AdminOnly>
    <Divider />
    <SwitchFieldRow name="notifyChecklistOverdueReminders" icon={ListChecks} tone="bg-success" label="Checklist overdue reminders" description="Notify assignees and store PCs when a checklist runs past its deadline." />
    <AdminOnly show={isAdmin}>
      <Divider />
      <AlarmTimesField />
    </AdminOnly>
  </SettingsCard>
);

export const SecuritySection = () => {
  const { control, setValue } = useFormContext<SettingsFields>();
  const { data: settings } = useSettingsQuery();
  const emailConfigured = Boolean(settings?.emailConfigured);
  const requireCode = useWatch({ control, name: 'requireAdminLoginCode' });
  const alreadyOn = Boolean(settings?.requireAdminLoginCode);
  const [checking, setChecking] = useState(false);

  const changeRequireCode = (next: boolean) => {
    if (next && !alreadyOn) {
      setChecking(true);
      return;
    }
    setValue('requireAdminLoginCode', next, { shouldDirty: true });
    setValue('loginCodeProof', undefined, { shouldDirty: true });
  };
  return (
    <SettingsCard
      icon={KeyRound}
      title="Session and sign-in"
      hint={'The app silently renews itself every access-token window, so people won\'t notice it. "Stay signed in for" is the one that matters day to day: how long someone can close the app and come back without logging in again. It only applies going forward; already-open sessions keep their current timing until they next refresh.'}
    >
      <TwoColumns>
        <NumberField name="accessTokenExpiresMinutes" label="Access token lifetime" suffix="min" />
        <NumberField name="refreshTokenExpiresDays" label="Stay signed in for" suffix="days" />
      </TwoColumns>
      <Divider />
      <SwitchRow
        id="requireAdminLoginCode"
        icon={KeyRound}
        tone="bg-primary-800 dark:bg-primary-400"
        label="Email code for Admin sign-in"
        description={emailConfigured ? 'Admins enter a 6-digit code from their email after the password. A device can be trusted for 30 days.' : 'Email is not set up on the server, so codes cannot be sent. Add the mail settings first.'}
        checked={requireCode}
        onChange={changeRequireCode}
        disabled={!emailConfigured && !requireCode}
      />
      <AdminCodeCheck
        open={checking}
        onCancel={() => setChecking(false)}
        onVerified={(code) => {
          setValue('requireAdminLoginCode', true, { shouldDirty: true });
          setValue('loginCodeProof', code, { shouldDirty: true });
          setChecking(false);
        }}
      />
    </SettingsCard>
  );
};

export const SystemSection = () => {
  const { register, control, formState: { errors } } = useFormContext<SettingsFields>();
  const maintenanceMode = useWatch({ control, name: 'maintenanceMode' });
  return (
    <>
      <SettingsCard
        icon={Database}
        title="Data retention"
        hint="How long each type of record is kept before a nightly sweep deletes it. Set any of these to 0 to keep that record forever, the right choice if you must retain audit history indefinitely."
      >
        <TwoColumns>
          <NumberField name="auditRetentionDays" label="Audit log" suffix="days" />
          <NumberField name="checklistAuditRetentionDays" label="Checklist answer history" suffix="days" />
          <NumberField name="notificationRetentionDays" label="Notifications" suffix="days" />
          <NumberField name="inboundMessageRetentionDays" label="Inbound messages" suffix="days" />
        </TwoColumns>
      </SettingsCard>

      <SettingsCard icon={Construction} title="Maintenance" tone="warning">
        <SwitchFieldRow name="maintenanceMode" icon={Construction} tone="bg-warning" label="Maintenance mode" description="Takes the app down for everyone except admins and PC." />
        {maintenanceMode && (
          <Textarea
            id="maintenanceMessage"
            label="Message shown to users (optional)"
            placeholder="We're rolling out some improvements right now. Back shortly."
            rows={2}
            error={errors.maintenanceMessage?.message}
            {...register('maintenanceMessage')}
          />
        )}
      </SettingsCard>
    </>
  );
};
