import { useState, type ComponentProps, type ReactNode } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { AlarmClock, AlertCircle, Bell, Building2, Camera, Clock, Construction, Database, KeyRound, ListChecks, ShieldCheck, Smartphone, Upload } from 'lucide-react';
import { Input, Textarea, ToggleChip } from '../../../components';
import { useSettingsQuery, useUploadLogoMutation, useRemoveLogoMutation } from '../hook';
import { resolveLogoUrl } from '../../../lib/uploadsBase';
import { SettingsCard } from '../../settings/SettingsCard';
import { LogoUpload } from './LogoUpload';
import { AdminCodeCheck } from './AdminCodeCheck';
import { ToggleField, ToggleList } from '../users/FormField';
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

interface SwitchFieldProps extends Omit<ComponentProps<typeof ToggleField>, 'id' | 'checked' | 'onChange'> {
  name: SwitchField;
}

const SwitchFieldRow = ({ name, ...rest }: SwitchFieldProps) => {
  const { control } = useFormContext<SettingsFields>();
  return <Controller control={control} name={name} render={({ field }) => <ToggleField {...rest} id={name} checked={field.value} onChange={field.onChange} />} />;
};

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
      <SettingsCard icon={Building2} title="Branding" hint="Shown in the header, on the login screen and as the sender of emails.">
        <LogoUpload
          src={resolveLogoUrl(logoUrl)}
          isUploading={uploadLogoMutation.isPending}
          isRemoving={removeLogoMutation.isPending}
          onUpload={(file) => uploadLogoMutation.mutate(file, { onSuccess: (updated) => setLogoOverride(updated.logoUrl) })}
          onRemove={() => removeLogoMutation.mutate(undefined, { onSuccess: (updated) => setLogoOverride(updated.logoUrl) })}
        />
        <Input id="orgName" label="Organization name" placeholder="Karya" error={errors.orgName?.message} {...register('orgName')} />
      </SettingsCard>

      <SettingsCard icon={Smartphone} title="Mobile app" hint="Shown on everyone's profile under Get the app. Leave a box empty to hide that button.">
        <Input id="androidAppUrl" label="Android app download link" placeholder="https://..." inputMode="url" error={errors.androidAppUrl?.message} {...register('androidAppUrl')} />
        <Input id="iosAppUrl" label="iPhone App Store link" placeholder="https://apps.apple.com/..." inputMode="url" error={errors.iosAppUrl?.message} {...register('iosAppUrl')} />
      </SettingsCard>
    </>
  );
};

export const TicketsSection = ({ isAdmin }: SectionProps) => {
  const { control, formState: { errors } } = useFormContext<SettingsFields>();
  return (
    <>
      <SettingsCard icon={Clock} title="Due times" hint={isAdmin ? 'A ticket or delegation handed in and never approved closes by itself after those days. 0 turns it off.' : undefined}>
        <TwoColumns>
          <NumberField name="defaultTatHours" label="New ticket is due after" suffix="hours" />
          <AdminOnly show={isAdmin}>
            <NumberField name="autoCloseDays" label="Close waiting approvals after" suffix="days" />
          </AdminOnly>
        </TwoColumns>
      </SettingsCard>

      <AdminOnly show={isAdmin}>
        <SettingsCard icon={Upload} title="Photos and files">
          <TwoColumns>
            <NumberField name="maxUploadSizeMb" label="Largest file" suffix="MB" />
            <NumberField name="maxUploadFiles" label="Files in one upload" />
          </TwoColumns>
          <Controller
            control={control}
            name="allowedImageTypes"
            render={({ field: { value = [], onChange } }) => (
              <div className="flex flex-col gap-1.5">
                <span className="t-label">Image types people can add</span>
                <div role="group" aria-label="Image types people can add" className="flex flex-wrap gap-2">
                  {IMAGE_TYPE_OPTIONS.map((opt) => {
                    const on = value.includes(opt.value);
                    return (
                      <ToggleChip key={opt.value} on={on} onClick={() => onChange(on ? value.filter((v) => v !== opt.value) : [...value, opt.value])}>
                        {opt.label}
                      </ToggleChip>
                    );
                  })}
                </div>
                {errors.allowedImageTypes && (
                  <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-danger">
                    <AlertCircle className="size-4 shrink-0" aria-hidden />
                    {errors.allowedImageTypes.message}
                  </p>
                )}
              </div>
            )}
          />
          <ToggleList>
            <SwitchFieldRow name="liveOnlyAttachments" icon={Camera} label="Camera only" description="Ticket and delegation photos must be taken live. The Gallery button is hidden." />
          </ToggleList>
        </SettingsCard>
      </AdminOnly>
    </>
  );
};

export const NotificationsSection = ({ isAdmin }: SectionProps) => (
  <>
    <SettingsCard icon={Bell} title="Reminders">
      <ToggleList>
        <SwitchFieldRow name="notifyTaskDeadlineReminders" icon={Clock} label="Delegation deadlines" description="Tells the assignee as the due date gets close." />
        <SwitchFieldRow name="notifyChecklistOverdueReminders" icon={ListChecks} label="Late checklists" description="Tells the assignee and store PCs when a checklist runs past its deadline." />
      </ToggleList>
    </SettingsCard>
    <AdminOnly show={isAdmin}>
      <SettingsCard icon={AlarmClock} title="Checklist alarm times" hint="Phones ring at these times for every open checklist, in departments with Checklist alarms turned on.">
        <AlarmTimesField />
      </SettingsCard>
    </AdminOnly>
  </>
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
    <>
      <SettingsCard icon={KeyRound} title="Sessions" hint="How long someone can close the app and come back without logging in again. Open sessions keep their timing until they next refresh.">
        <TwoColumns>
          <NumberField name="refreshTokenExpiresDays" label="Stay signed in for" suffix="days" />
          <NumberField name="accessTokenExpiresMinutes" label="Access token lifetime" suffix="min" />
        </TwoColumns>
      </SettingsCard>
      <SettingsCard icon={ShieldCheck} title="Admin sign-in">
        <ToggleList>
          <ToggleField
            id="requireAdminLoginCode"
            icon={KeyRound}
            label="Email code"
            description={emailConfigured ? 'Admins also enter a 6-digit code from their email. A device can be trusted for 30 days.' : 'Email is not set up on the server, so codes cannot be sent. Add the mail settings first.'}
            checked={requireCode}
            onChange={changeRequireCode}
            disabled={!emailConfigured && !requireCode}
          />
        </ToggleList>
      </SettingsCard>
      <AdminCodeCheck
        open={checking}
        onCancel={() => setChecking(false)}
        onVerified={(code) => {
          setValue('requireAdminLoginCode', true, { shouldDirty: true });
          setValue('loginCodeProof', code, { shouldDirty: true });
          setChecking(false);
        }}
      />
    </>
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
        hint="Older records are deleted each night. Set 0 to keep them forever."
      >
        <TwoColumns>
          <NumberField name="auditRetentionDays" label="Audit log" suffix="days" />
          <NumberField name="checklistAuditRetentionDays" label="Checklist answer history" suffix="days" />
          <NumberField name="notificationRetentionDays" label="Notifications" suffix="days" />
          <NumberField name="inboundMessageRetentionDays" label="Inbound messages" suffix="days" />
        </TwoColumns>
      </SettingsCard>

      <SettingsCard icon={Construction} title="Maintenance" tone="warning">
        <ToggleList>
          <SwitchFieldRow name="maintenanceMode" icon={Construction} label="Maintenance mode" description="Takes the app down for everyone except admins and PC." />
        </ToggleList>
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
