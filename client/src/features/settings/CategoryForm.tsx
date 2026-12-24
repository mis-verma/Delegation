import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ChevronDown, CirclePower, Clock, ListTree, Route, SlidersHorizontal, Tag, Users } from 'lucide-react';
import { Button, ColorIconTile, Input, Modal, UserMultiSelect, badgeTone } from '../../components';
import { Collapse } from '../../components/collapse';
import { cn } from '@/lib/utils';
import type { Category } from '@/api/categories';
import { categoryIconOf } from '../../lib/labelIcons';
import { DepartmentField } from '../departments/DepartmentField';
import { IconGrid } from '../tags/LabelStylePicker';
import { PRIORITY_CONFIG } from '../tickets/ticketDisplay';
import { FormField, FormPreview, FormSection, ToggleField, ToggleList } from '../admin/users/FormField';
import { ChoicePills, DueWithin } from './ChoicePills';
import { PRIORITIES, PRIORITY_CHOICES, hoursField, hoursText } from './categoryChoices';
import { SubcategoriesEditor } from './SubcategoriesEditor';
import { useCategoriesQuery, useCategoryDefaults, useCreateCategoryMutation, useDepartmentsQuery, useUpdateCategoryMutation } from './hook';
import { useDraftSubcategories, useSavedSubcategories, type SubcategoryStore } from './useSubcategories';

const schema = z.object({
  name: z.string().trim().min(1, 'Give the category a name').max(191, 'Keep the name under 191 letters'),
  icon: z.string().nullable(),
  departmentId: z.string().min(1, 'Pick the team that handles it'),
  assigneeIds: z.array(z.string()),
  priority: z.enum(['', ...PRIORITIES]),
  tatHours: hoursField,
  isActive: z.boolean(),
});

type Fields = z.infer<typeof schema>;

const PRIORITY_OPTIONS = [{ value: '' as const, label: 'Not set' }, ...PRIORITY_CHOICES];
const optional = (text: string) => <>{text} <span className="font-normal">(optional)</span></>;

interface CategoryFormProps {
  onClose: () => void;
  category?: Category;
  /** Starts a new category from this one. */
  copyOf?: Category;
  onCreated?: (category: Category) => void;
}

const EditCategory = ({ category, ...props }: CategoryFormProps & { category: Category }) => {
  const { data: categories } = useCategoriesQuery();
  const live = categories?.find((c) => c.id === category.id) ?? category;
  return <CategoryFields {...props} category={category} subcategories={useSavedSubcategories(category.id, live.subcategories)} />;
};

const NewCategory = (props: CategoryFormProps) => (
  <CategoryFields {...props} subcategories={useDraftSubcategories(props.copyOf?.subcategories ?? [])} />
);

export const CategoryForm = ({ category, ...props }: CategoryFormProps) =>
  category ? <EditCategory {...props} category={category} /> : <NewCategory {...props} />;

const CategoryFields = ({ onClose, category, copyOf, onCreated, subcategories }: CategoryFormProps & { subcategories: SubcategoryStore }) => {
  const isEditing = !!category;
  const source = category ?? copyOf;
  const createMutation = useCreateCategoryMutation();
  const updateMutation = useUpdateCategoryMutation();
  const mutation = isEditing ? updateMutation : createMutation;
  const { data: departments, isPending: departmentsLoading } = useDepartmentsQuery();
  const defaults = useCategoryDefaults();
  const [showIcons, setShowIcons] = useState(false);

  const { register, handleSubmit, control, setValue, reset, formState: { errors, isDirty } } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: category?.name ?? (copyOf ? `${copyOf.name} copy` : ''),
      icon: source?.icon ?? null,
      departmentId: source?.departmentId?.id ?? defaults.departmentId,
      assigneeIds: source?.assigneeIds?.map((u) => u.id) ?? [],
      priority: (source ? source.priority : defaults.priority) ?? '',
      tatHours: String((source ? source.tatHours : defaults.tatHours) ?? ''),
      isActive: category?.isActive ?? true,
    },
  });

  // The shared defaults can arrive after the form opens. They fill only what has not been touched.
  const { ready, departmentId: teamDefault, priority: priorityDefault, tatHours: hoursDefault } = defaults;
  const fillsDefaults = !source && ready;
  useEffect(() => {
    if (!fillsDefaults) return;
    reset(
      { name: '', icon: null, departmentId: teamDefault, assigneeIds: [], priority: priorityDefault ?? '', tatHours: String(hoursDefault ?? ''), isActive: true },
      { keepDirtyValues: true },
    );
  }, [fillsDefaults, teamDefault, priorityDefault, hoursDefault, reset]);

  const values = useWatch({ control }) as Fields;
  const name = values.name.trim();
  const teamName = departments?.find((d) => d.id === values.departmentId)?.name;
  const people = values.assigneeIds.length;
  const standard = defaults.standardHours ? `Default, ${hoursText(defaults.standardHours)}` : 'Default';
  const hours = Number(values.tatHours);
  const change = { shouldDirty: true, shouldValidate: true };

  const onSubmit = (data: Fields) => {
    const payload = {
      ...data,
      priority: data.priority || null,
      tatHours: data.tatHours ? Number(data.tatHours) : null,
    };
    if (category) {
      updateMutation.mutate({ id: category.id, payload }, { onSuccess: onClose });
      return;
    }
    createMutation.mutate(
      {
        ...payload,
        subcategories: subcategories.items.map(({ name: subName, priority, tatHours, assigneeId, departmentId, isActive }) => ({ name: subName, priority, tatHours, assigneeId, departmentId, isActive })),
      },
      { onSuccess: (created) => { onCreated?.(created); onClose(); } },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      icon={<Tag className="size-5" />}
      title={isEditing ? 'Edit category' : copyOf ? 'Copy category' : 'New category'}
      description="Picking it on a ticket fills in the team, the people and the due time."
      hideDescriptionOnPhone
      dirty={(isDirty || (!isEditing && subcategories.items.length > (copyOf?.subcategories.length ?? 0))) && !mutation.isPending}
      draggable
      footer={
        <>
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={mutation.isPending} className="max-sm:h-11">Cancel</Button>
          <Button type="submit" form="category-form" variant="primary" size="sm" isLoading={mutation.isPending} className="max-sm:h-11">
            {isEditing ? 'Save changes' : 'Create category'}
          </Button>
        </>
      }
    >
      <form
        id="category-form"
        onSubmit={handleSubmit(onSubmit)}
        className="load-in @container flex flex-col gap-5"
        noValidate
      >
        <FormPreview
          tone={badgeTone(values.departmentId || null)}
          leadShape="square"
          lead={<ColorIconTile icon={categoryIconOf({ name, icon: values.icon })} name={name} className="size-11" />}
          title={name || 'New category'}
          subtitle={teamName ?? 'No team yet'}
          facts={[
            { icon: Users, label: people ? `${people} ${people === 1 ? 'person' : 'people'}` : 'Team head picks' },
            { icon: Clock, label: hours > 0 ? `Due in ${hoursText(hours)}` : standard },
            !!values.priority && { icon: PRIORITY_CONFIG[values.priority].icon, label: `${PRIORITY_CONFIG[values.priority].label} priority` },
            subcategories.items.length > 0 && { icon: ListTree, label: `${subcategories.items.length} ${subcategories.items.length === 1 ? 'subcategory' : 'subcategories'}` },
          ]}
        />

        <FormSection title="Basics" icon={Tag} description="What people pick on a ticket.">
          <div className="flex flex-col gap-2">
            <Input id="category-name" label="Name" placeholder="e.g. Fan not working" autoComplete="off" autoFocus={!isEditing} error={errors.name?.message} {...register('name')} />
            <button
              type="button"
              aria-expanded={showIcons}
              onClick={() => setShowIcons((open) => !open)}
              className="flex min-h-9 w-fit cursor-pointer items-center gap-1.5 rounded-md t-meta font-display font-semibold text-primary-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:min-h-11 dark:text-primary-300"
            >
              {values.icon ? 'Change the icon' : 'Pick an icon'}
              <ChevronDown className={cn('size-4 transition-transform duration-150 ease-out', showIcons && 'rotate-180')} aria-hidden />
            </button>
            <Collapse open={showIcons}>
              <div className="flex flex-col gap-2">
                <IconGrid label="Category icon" icon={values.icon ?? ''} solid="bg-primary-600" onIcon={(key) => setValue('icon', key === values.icon ? null : key, change)} />
                <p className="t-meta text-text-muted">{values.icon ? 'Tap it again to go back to the icon that matches the name.' : 'Until you pick one, the icon follows the name.'}</p>
              </div>
            </Collapse>
          </div>
          {isEditing && (
            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <ToggleList><ToggleField id="category-active" icon={CirclePower} label="On for new tickets" description="Turn off to hide it. Old tickets keep it." checked={field.value} onChange={field.onChange} /></ToggleList>
              )}
            />
          )}
        </FormSection>

        <FormSection title="Goes to" icon={Route} tone="bg-status-approve" description="Which team and people handle it.">
          <FormField htmlFor="category-department" label="Team" error={errors.departmentId?.message}>
            <Controller
              control={control}
              name="departmentId"
              render={({ field }) => (
                <DepartmentField
                  id="category-department"
                  value={field.value}
                  onChange={(id) => {
                    field.onChange(id);
                    // People belong to one team, so the old team's people do not follow.
                    if (id !== field.value) setValue('assigneeIds', [], change);
                  }}
                  departments={departments}
                  isLoading={departmentsLoading}
                  className={errors.departmentId ? 'border-danger/60' : undefined}
                />
              )}
            />
          </FormField>
          <FormField label={optional('People')} hint="The first one gets the ticket. Leave empty and the team head picks.">
            <Controller
              control={control}
              name="assigneeIds"
              render={({ field }) => <UserMultiSelect growOnPhone departmentId={values.departmentId || undefined} selected={field.value} onChange={field.onChange} emptyHint="Nobody is in this team yet." />}
            />
          </FormField>
        </FormSection>

        <FormSection title="Priority and due time" icon={SlidersHorizontal} tone="bg-gold-deep" description="Filled in on new tickets. The person raising one can still change them.">
          <FormField label={optional('Priority')}>
            <ChoicePills label="Priority" value={values.priority} options={PRIORITY_OPTIONS} onChange={(p) => setValue('priority', p, change)} />
          </FormField>
          <FormField label="Due within">
            <DueWithin id="category-hours" value={values.tatHours} onChange={(v) => setValue('tatHours', v, change)} emptyLabel={standard} error={errors.tatHours?.message} />
          </FormField>
        </FormSection>

        <FormSection title="Subcategories" icon={ListTree} tone="bg-coral-600" description="When there are some, people must pick one on the ticket.">
          <SubcategoriesEditor store={subcategories} categoryDepartmentId={values.departmentId || undefined} />
        </FormSection>
      </form>
    </Modal>
  );
};
