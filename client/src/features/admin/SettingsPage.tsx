import { useEffect, type ReactNode } from 'react';
import { useSearchParams, useBlocker } from 'react-router';
import { useForm, FormProvider, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Settings as SettingsIcon, Building2, Upload, Bell, KeyRound, Database, CircleDot, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '../../context/AuthContext';
import { Button, Skeleton, PageHeader, InlineError, SlidingTabs, IconChip, useConfirm } from '../../components';
import { useSettingsQuery, useUpdateSettingsMutation } from './hook';
import { settingsSchema, FIELD_SECTION, type SettingsFields, type SectionKey } from './settings/schema';
import { GeneralSection, TicketsSection, NotificationsSection, SecuritySection, SystemSection } from './settings/sections';
import { SettingsStatus } from './settings/SettingsStatus';
import { statusTiles } from './settings/statusTiles';

interface SectionDef {
  label: string;
  /** Phone tab label when the full one won't fit. */
  short?: string;
  icon: LucideIcon;
  /** One line under the label in the desktop side menu. */
  hint: string;
  adminOnly?: boolean;
  render: (isAdmin: boolean) => ReactNode;
}

const SECTIONS: Record<SectionKey, SectionDef> = {
  general: { label: 'General', hint: 'Name, logo and app links', icon: Building2, render: () => <GeneralSection /> },
  tickets: { label: 'Tickets', hint: 'Due time and uploads', icon: Upload, render: (isAdmin) => <TicketsSection isAdmin={isAdmin} /> },
  notifications: { label: 'Notifications', short: 'Alerts', hint: 'Reminders and alarms', icon: Bell, render: (isAdmin) => <NotificationsSection isAdmin={isAdmin} /> },
  security: { label: 'Security', hint: 'Sessions and sign-in', icon: KeyRound, adminOnly: true, render: () => <SecuritySection /> },
  system: { label: 'Data and maintenance', short: 'Data', hint: 'Retention and maintenance mode', icon: Database, adminOnly: true, render: () => <SystemSection /> },
};

const SECTION_KEYS = Object.keys(SECTIONS) as SectionKey[];

const SUBTITLE = 'Branding, defaults, notifications, sessions and retention. These apply to everyone.';

const toFormValues = (settings: NonNullable<ReturnType<typeof useSettingsQuery>['data']>) => ({
  ...settings,
  maintenanceMessage: settings.maintenanceMessage ?? '',
  androidAppUrl: settings.androidAppUrl ?? '',
  iosAppUrl: settings.iosAppUrl ?? '',
});

interface SectionNavProps {
  keys: SectionKey[];
  active: SectionKey;
  onSelect: (key: SectionKey) => void;
}

/** From 1024px up the sections sit in a side menu, so the form keeps a readable width beside it. */
const SectionNav = ({ keys, active, onSelect }: SectionNavProps) => (
  <nav aria-label="Settings sections" className="sticky top-4 hidden flex-col gap-1 rounded-2xl border border-border/60 bg-surface p-2 lg:flex">
    {keys.map((key) => {
      const { label, hint, icon: Icon } = SECTIONS[key];
      const on = key === active;
      return (
        <button
          key={key}
          type="button"
          aria-current={on ? 'page' : undefined}
          onClick={() => onSelect(key)}
          className={cn(
            'flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985]',
            on ? 'bg-primary-500/10 dark:bg-primary-500/15' : 'hover:bg-surface-hover',
          )}
        >
          <span aria-hidden className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', on ? 'bg-primary-600 text-white dark:bg-primary-400' : 'bg-surface-hover text-text-muted')}>
            <Icon size={16} strokeWidth={2.25} />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className={cn('t-card font-display font-semibold', on ? 'text-primary-800 dark:text-primary-200' : 'text-text')}>{label}</span>
            <span className="t-meta text-text-muted">{hint}</span>
          </span>
        </button>
      );
    })}
  </nav>
);

const PAGE_CLASS = 'flex w-full flex-col gap-6 pt-2.5';

const PageTop = () => <PageHeader icon={SettingsIcon} title="Settings" subtitle={SUBTITLE} />;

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

  const blocker = useBlocker(isDirty);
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

  if (isError && !settings) {
    return (
      <div className={PAGE_CLASS}>
        <PageTop />
        <InlineError message="We couldn't load the settings. Check your connection and try again." onRetry={() => void refetch()} />
      </div>
    );
  }

  if (isPending) {
    return (
      <div className={PAGE_CLASS}>
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 shrink-0 rounded-xl" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3 w-72" />
          </div>
        </div>
        <Skeleton className="h-11 w-full rounded-xl sm:w-96" />
        <div className="flex max-w-3xl flex-col gap-6">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className={PAGE_CLASS}>
      <PageTop />
      {settings && <SettingsStatus tiles={statusTiles(settings, isAdmin)} onOpen={selectSection} />}

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start">
      <div className="lg:hidden">
        <SlidingTabs
          label="Settings sections"
          value={active}
          onChange={selectSection}
          options={visibleKeys.map((key) => ({ value: key, label: SECTIONS[key].label, shortLabel: SECTIONS[key].short, icon: SECTIONS[key].icon }))}
          fill="stack"
        />
      </div>
      <SectionNav keys={visibleKeys} active={active} onSelect={selectSection} />

      <FormProvider {...methods}>
        <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="flex w-full min-w-0 max-w-3xl flex-col gap-6" noValidate>
          {SECTION_KEYS.map((key) => (
            <div key={key} role="tabpanel" hidden={key !== active} className="flex w-full max-w-3xl flex-col gap-6">
              {SECTIONS[key].render(isAdmin)}
            </div>
          ))}

          {mutation.isError && (
            <p role="alert" className="text-center text-sm text-danger">
              {mutation.error instanceof Error ? mutation.error.message : "Couldn't save the settings. Check your connection and try again."}
            </p>
          )}

          {(isDirty || mutation.isPending) && (
            <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary-500/30 bg-surface px-4 py-3 md:bottom-3">
              <IconChip icon={CircleDot} tone="bg-warning" label="Unsaved changes" />
              <div className="flex items-center gap-2">
                <Button type="button" variant="ghost" size="sm" disabled={mutation.isPending} onClick={() => settings && reset(toFormValues(settings))} className="pointer-coarse:h-11">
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
      </div>
    </div>
  );
};
