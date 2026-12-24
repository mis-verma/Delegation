import { useEffect, type ReactNode } from 'react';
import { useSearchParams, useBlocker } from 'react-router';
import { useForm, FormProvider, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Settings as SettingsIcon, Building2, Upload, Bell, KeyRound, Database, CircleDot, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, IconChip, InlineError, PageHeader, PageTabPanel, PageTabs, Skeleton, StatTiles, useConfirm } from '../../components';
import { useSettingsQuery, useUpdateSettingsMutation } from './hook';
import { settingsSchema, FIELD_SECTION, type SettingsFields, type SectionKey } from './settings/schema';
import { GeneralSection, TicketsSection, NotificationsSection, SecuritySection, SystemSection } from './settings/sections';
import { statusTiles } from './settings/statusTiles';

interface SectionDef {
  label: string;
  /** Phone tab label when the full one won't fit. */
  short?: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  render: (isAdmin: boolean) => ReactNode;
}

const SECTIONS: Record<SectionKey, SectionDef> = {
  general: { label: 'General', icon: Building2, render: () => <GeneralSection /> },
  tickets: { label: 'Tickets', icon: Upload, render: (isAdmin) => <TicketsSection isAdmin={isAdmin} /> },
  notifications: { label: 'Notifications', short: 'Alerts', icon: Bell, render: (isAdmin) => <NotificationsSection isAdmin={isAdmin} /> },
  security: { label: 'Security', icon: KeyRound, adminOnly: true, render: () => <SecuritySection /> },
  system: { label: 'Data and maintenance', short: 'Data', icon: Database, adminOnly: true, render: () => <SystemSection /> },
};

/** Two cards side by side once there is room for both. */
const SECTION_GRID = 'grid gap-3 xl:grid-cols-2 xl:gap-4';

const SECTION_KEYS = Object.keys(SECTIONS) as SectionKey[];

const toFormValues = (settings: NonNullable<ReturnType<typeof useSettingsQuery>['data']>) => ({
  ...settings,
  maintenanceMessage: settings.maintenanceMessage ?? '',
  androidAppUrl: settings.androidAppUrl ?? '',
  iosAppUrl: settings.iosAppUrl ?? '',
});

export const SettingsPage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const { data: settings, isPending, isError, refetch } = useSettingsQuery();
  const confirm = useConfirm();
  const mutation = useUpdateSettingsMutation();
  const [searchParams, setSearchParams] = useSearchParams();

  const visibleKeys = SECTION_KEYS.filter((key) => isAdmin || !SECTIONS[key].adminOnly);
  const requested = searchParams.get('section');
  const active = visibleKeys.find((key) => key === requested) ?? visibleKeys[0];

  const selectSection = (key: SectionKey) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('section', key);
        return next;
      },
      { replace: true },
    );
  };

  const methods = useForm<SettingsFields>({ resolver: zodResolver(settingsSchema) });
  const {
    handleSubmit,
    reset,
    formState: { isDirty },
  } = methods;

  useEffect(() => {
    if (settings) reset(toFormValues(settings), { keepDirtyValues: true });
  }, [settings, reset]);

  // Switching tabs only changes the address, so it never asks.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => isDirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    void confirm({
      title: 'Leave without saving?',
      description: 'Your changes to Settings have not been saved.',
      confirmLabel: 'Leave',
      cancelLabel: 'Stay',
      variant: 'danger',
    }).then((leave) => (leave ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm]);
  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const onSubmit = (data: SettingsFields) => {
    const androidAppUrl = data.androidAppUrl.trim() || null;
    const iosAppUrl = data.iosAppUrl.trim() || null;
    if (isAdmin) {
      const checklistAlarmTimes = [...data.checklistAlarmTimes].sort();
      methods.setValue('checklistAlarmTimes', checklistAlarmTimes, { shouldDirty: true });
      mutation.mutate(
        { ...data, checklistAlarmTimes, maintenanceMessage: data.maintenanceMessage.trim() || null, androidAppUrl, iosAppUrl },
        { onSuccess: () => methods.setValue('loginCodeProof', undefined) },
      );
      return;
    }
    mutation.mutate({
      orgName: data.orgName,
      defaultTatHours: data.defaultTatHours,
      notifyTaskDeadlineReminders: data.notifyTaskDeadlineReminders,
      notifyChecklistOverdueReminders: data.notifyChecklistOverdueReminders,
      androidAppUrl,
      iosAppUrl,
    });
  };

  const onInvalid = (errors: FieldErrors<SettingsFields>) => {
    const firstField = (Object.keys(errors) as (keyof SettingsFields)[]).find((name) => visibleKeys.includes(FIELD_SECTION[name]));
    if (firstField) selectSection(FIELD_SECTION[firstField]);
  };

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader icon={SettingsIcon} title="Settings" />

      {isError && !settings && <InlineError message="We couldn't load the settings. Check your connection and try again." onRetry={() => void refetch()} />}

      {(settings || isPending) && <StatTiles items={statusTiles(settings, isAdmin, selectSection)} label="Settings at a glance" isLoading={!settings} />}

      {isPending && (
        <div aria-busy="true" className={SECTION_GRID}>
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      )}

      {settings && (
        <FormProvider {...methods}>
          <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="flex w-full min-w-0 flex-col gap-4" noValidate>
            <PageTabs label="Settings sections" tabs={visibleKeys.map((key) => ({ ...SECTIONS[key], value: key }))} value={active} onChange={selectSection}>
              {SECTION_KEYS.map((key) => (
                <PageTabPanel key={key} value={key} keepMounted className={SECTION_GRID}>
                  {SECTIONS[key].render(isAdmin)}
                </PageTabPanel>
              ))}
            </PageTabs>

            {mutation.isError && (
              <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-danger">
                <AlertCircle className="size-4 shrink-0" aria-hidden />
                {mutation.error instanceof Error ? mutation.error.message : "Couldn't save the settings. Check your connection and try again."}
              </p>
            )}

            {(isDirty || mutation.isPending) && (
              <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary-500/40 bg-surface px-3 py-2 animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none sm:px-4 md:bottom-3">
                <IconChip icon={CircleDot} tone="bg-warning" label="Unsaved changes" />
                <div className="ml-auto flex items-center gap-2">
                  <Button type="button" variant="ghost" size="sm" disabled={mutation.isPending} onClick={() => reset(toFormValues(settings))} className="pointer-coarse:h-11">
                    Discard
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={mutation.isPending} className="pointer-coarse:h-11">
                    Save changes
                  </Button>
                </div>
              </div>
            )}
          </form>
        </FormProvider>
      )}
    </div>
  );
};
