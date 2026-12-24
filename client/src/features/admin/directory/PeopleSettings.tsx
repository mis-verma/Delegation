import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { IdCard } from 'lucide-react';
import { InlineError, Input, LoadIn, Skeleton } from '../../../components';
import type { Settings } from '../../../api/settings';
import { SettingsCard } from '../../settings/SettingsCard';
import { useSettingsQuery, useUpdateSettingsMutation } from '../hook';
import { CategorySettingsCard } from './CategorySettingsCard';
import { SettingsSave } from './SettingsSave';

const PREFIX = /^[A-Za-z0-9]{1,12}$/;
const schema = z.object({ employeeIdPrefix: z.string().trim().regex(PREFIX, 'Use 1 to 12 letters or numbers') });
type Fields = z.infer<typeof schema>;

const GRID = 'grid grid-cols-1 items-stretch gap-3 lg:grid-cols-3 [&_section]:h-full';
const WIDE = 'lg:col-span-2';

const EmployeeIdCard = ({ settings }: { settings: Settings }) => {
  const mutation = useUpdateSettingsMutation();
  const saved = settings.employeeIdPrefix;
  const { register, handleSubmit, control, reset, formState: { errors, isDirty } } = useForm<Fields>({ resolver: zodResolver(schema), defaultValues: { employeeIdPrefix: saved } });

  useEffect(() => reset({ employeeIdPrefix: saved }, { keepDirtyValues: true }), [saved, reset]);

  const typed = useWatch({ control, name: 'employeeIdPrefix' }).trim();
  const example = PREFIX.test(typed) ? typed.toUpperCase() : 'EMP';
  const save = (data: Fields) => mutation.mutate(
    { employeeIdPrefix: data.employeeIdPrefix.toUpperCase() },
    { onSuccess: (updated) => reset({ employeeIdPrefix: updated.employeeIdPrefix }) },
  );

  return (
    <form onSubmit={handleSubmit(save)} noValidate>
      <SettingsCard icon={IdCard} title="Employee IDs">
        <p className="t-meta font-display leading-relaxed text-text-muted">Everyone gets an ID when they are added. A new prefix is used from then on; IDs already given stay as they are.</p>
        <Input id="employeeIdPrefix" label="ID prefix" placeholder="EMP" autoComplete="off" error={errors.employeeIdPrefix?.message} {...register('employeeIdPrefix')} />
        <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-hover/60 px-4 py-3">
          <span className="t-meta font-display text-text-muted">The next person looks like</span>
          <span className="min-w-0 break-all text-right t-card font-display font-bold tabular-nums text-text">{example}-0001</span>
        </div>
        <SettingsSave dirty={isDirty} saving={mutation.isPending} onUndo={() => reset({ employeeIdPrefix: saved })} />
      </SettingsCard>
    </form>
  );
};

const SettingsSkeleton = () => (
  <div className={GRID} role="status" aria-label="Loading">
    <Skeleton className="h-80 rounded-2xl" />
    <Skeleton className={`h-80 rounded-2xl ${WIDE}`} />
  </div>
);

export const PeopleSettings = () => {
  const { data: settings, isPending, refetch } = useSettingsQuery();
  if (isPending) return <SettingsSkeleton />;
  if (!settings) return <InlineError message="Could not load the people settings. Check your connection and try again." onRetry={() => void refetch()} />;
  return (
    <LoadIn className={GRID}>
      <EmployeeIdCard settings={settings} />
      <CategorySettingsCard settings={settings} className={WIDE} />
    </LoadIn>
  );
};
