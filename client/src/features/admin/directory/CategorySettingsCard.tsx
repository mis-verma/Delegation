import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Crown, Tag } from 'lucide-react';
import type { Settings } from '../../../api/settings';
import { DepartmentField } from '../../departments/DepartmentField';
import { SettingsCard } from '../../settings/SettingsCard';
import { ChoicePills, DueWithin } from '../../settings/ChoicePills';
import { PRIORITIES, PRIORITY_CHOICES, hoursField, hoursText } from '../../settings/categoryChoices';
import { useDepartmentsQuery, useUpdateSettingsMutation } from '../hook';
import { FormField, ToggleField, ToggleList } from '../users/FormField';
import { SettingsSave } from './SettingsSave';

const schema = z.object({
  departmentId: z.string(),
  priority: z.enum(['', ...PRIORITIES]),
  tatHours: hoursField,
  headWhenBlank: z.boolean(),
});

type Fields = z.infer<typeof schema>;

const PRIORITY_OPTIONS = [{ value: '' as const, label: 'Not set' }, ...PRIORITY_CHOICES];

const fieldsOf = (s: Settings): Fields => ({
  departmentId: s.categoryDepartmentId ?? '',
  priority: s.categoryPriority ?? '',
  tatHours: s.categoryTatHours ? String(s.categoryTatHours) : '',
  headWhenBlank: s.categoryHeadWhenBlank ?? true,
});

export const CategorySettingsCard = ({ settings, className }: { settings: Settings; className?: string }) => {
  const { data: departments, isPending: departmentsLoading } = useDepartmentsQuery();
  const mutation = useUpdateSettingsMutation();
  const { control, handleSubmit, reset, formState: { errors, isDirty } } = useForm<Fields>({ resolver: zodResolver(schema), defaultValues: fieldsOf(settings) });

  useEffect(() => reset(fieldsOf(settings), { keepDirtyValues: true }), [settings, reset]);

  const save = (data: Fields) => mutation.mutate(
    {
      categoryDepartmentId: data.departmentId || null,
      categoryPriority: data.priority || null,
      categoryTatHours: data.tatHours ? Number(data.tatHours) : null,
      categoryHeadWhenBlank: data.headWhenBlank,
    },
    { onSuccess: (updated) => reset(fieldsOf(updated)) },
  );

  return (
    <form onSubmit={handleSubmit(save)} noValidate className={className}>
      <SettingsCard icon={Tag} title="New ticket categories">
        <p className="t-meta font-display leading-relaxed text-text-muted">What a new category starts with, for everyone who adds one or imports a file. Each category can still have its own.</p>
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 xl:grid-cols-2">
          <div className="flex flex-col gap-4">
            <FormField htmlFor="categoryTeam" label="Team">
              <Controller
                control={control}
                name="departmentId"
                render={({ field }) => <DepartmentField id="categoryTeam" value={field.value} onChange={field.onChange} departments={departments} isLoading={departmentsLoading} noneLabel="Ask each time" />}
              />
            </FormField>
            <FormField label="Priority">
              <Controller control={control} name="priority" render={({ field }) => <ChoicePills label="Priority" value={field.value} options={PRIORITY_OPTIONS} onChange={field.onChange} />} />
            </FormField>
          </div>
          <FormField label="Due within">
            <Controller
              control={control}
              name="tatHours"
              render={({ field }) => <DueWithin id="categoryHours" value={field.value} onChange={field.onChange} emptyLabel={`Default, ${hoursText(settings.defaultTatHours)}`} error={errors.tatHours?.message} />}
            />
          </FormField>
        </div>
        <ToggleList>
          <Controller
            control={control}
            name="headWhenBlank"
            render={({ field }) => (
              <ToggleField id="categoryHeadWhenBlank" icon={Crown} label="Team head gets the blank ones" description="When an imported row names nobody, the head of its team is put on it." checked={field.value} onChange={field.onChange} />
            )}
          />
        </ToggleList>
        <SettingsSave dirty={isDirty} saving={mutation.isPending} onUndo={() => reset(fieldsOf(settings))} />
      </SettingsCard>
    </form>
  );
};
