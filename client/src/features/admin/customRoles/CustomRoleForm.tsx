import { useMemo } from 'react';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Power, ShieldCheck, Tag } from 'lucide-react';
import { Input, Textarea, Button, Modal, InlineError, ROLE_LOOK, BadgeIconTile, RadioCards } from '../../../components';
import { roleBadgeTone, roleRadioOption } from './roleLookTone';
import { useCreateCustomRoleMutation, useUpdateCustomRoleMutation, useCustomRolesQuery } from '../hook';
import { ROLE_META, ROLE_ORDER } from '../roleBadge';

const ROLE_OPTIONS = ROLE_ORDER.map(roleRadioOption);
import { useDiscardGuard } from '../useDiscardGuard';
import { useFinePointer } from '../../../lib/useMediaQuery';
import { FormField, FormPreview, FormSection, ToggleField, ToggleList } from '../users/FormField';
import type { CustomRole } from '../../../api/customRoles';
import type { Role } from '../../../api/admin';

const buildCustomRoleSchema = (existing: CustomRole[] | undefined, ignoreId: string | undefined) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, 'Role name is required')
      .max(80, 'Keep the name under 80 characters')
      .superRefine((value, ctx) => {
        const taken = (existing ?? []).some((r) => r.id !== ignoreId && r.name.toLowerCase() === value.toLowerCase());
        if (taken) ctx.addIssue({ code: 'custom', message: `A role called ${value} already exists` });
      }),
    baseRole: z.enum(ROLE_ORDER as [Role, ...Role[]]),
    description: z.string().trim().max(255),
    isActive: z.boolean(),
  });

type CustomRoleFields = z.infer<ReturnType<typeof buildCustomRoleSchema>>;

interface CustomRoleFormProps {
  onClose: () => void;
  customRole?: CustomRole;
}

export const CustomRoleForm = ({ onClose, customRole }: CustomRoleFormProps) => {
  const finePointer = useFinePointer();
  const isEditing = !!customRole;
  const createMutation = useCreateCustomRoleMutation();
  const updateMutation = useUpdateCustomRoleMutation();
  const mutation = isEditing ? updateMutation : createMutation;

  const { data: existing } = useCustomRolesQuery();
  const schema = useMemo(() => buildCustomRoleSchema(existing, customRole?.id), [existing, customRole?.id]);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isDirty },
  } = useForm<CustomRoleFields>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: customRole?.name ?? '',
      baseRole: customRole?.baseRole ?? 'USER',
      description: customRole?.description ?? '',
      isActive: customRole?.isActive ?? true,
    },
  });

  const [nameValue, baseRoleValue] = useWatch({ control, name: ['name', 'baseRole'] });
  const isPending = mutation.isPending;
  const requestClose = useDiscardGuard(isDirty, isPending, onClose);

  const onSubmit = (data: CustomRoleFields) => {
    const payload = { name: data.name, baseRole: data.baseRole, description: data.description || undefined, isActive: data.isActive };
    if (isEditing && customRole) {
      updateMutation.mutate({ id: customRole.id, payload }, { onSuccess: onClose });
    } else {
      createMutation.mutate(payload, { onSuccess: onClose });
    }
  };

  const footer = (
    <>
      <Button type="button" variant="outline" size="sm" onClick={requestClose} disabled={isPending}>
        Cancel
      </Button>
      <Button type="submit" form="custom-role-form" variant="primary" size="sm" isLoading={isPending}>
        {isEditing ? 'Save changes' : 'Create role'}
      </Button>
    </>
  );

  return (
    <Modal hideDescriptionOnPhone
      open
      onClose={requestClose}
      icon={<ShieldCheck className="w-5 h-5" />}
      title={isEditing ? 'Edit role' : 'New role'}
      description={isEditing ? "Update this role's name and permissions." : 'Give it a name, then pick which existing role it behaves like.'}
      footer={footer}
      draggable
    >
      <form id="custom-role-form" onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <fieldset disabled={isPending} className="load-in flex flex-col gap-5 disabled:opacity-60">
          <FormPreview
            tone={roleBadgeTone(baseRoleValue)}
            leadShape="square"
            lead={<BadgeIconTile icon={ROLE_LOOK[baseRoleValue].icon} tone={roleBadgeTone(baseRoleValue)} size="md" />}
            title={nameValue?.trim() || 'New role'}
            subtitle={`Acts as ${ROLE_META[baseRoleValue].label}`}
          />

          <FormSection title="Basics" icon={Tag} description="What this role is called.">
            <Input id="name" label="Role name" icon={Tag} placeholder="e.g. Billing Executive" autoFocus={finePointer} error={errors.name?.message} {...register('name')} />
            <Textarea id="description" label="Description (optional)" rows={3} placeholder="What they do" error={errors.description?.message} {...register('description')} />
          </FormSection>

          <FormSection title="Permissions" icon={ShieldCheck} tone="bg-gold-deep" description="Pick the role whose access this one copies.">
            <FormField label="Behaves like" hint={ROLE_META[baseRoleValue].description}>
              <Controller
                control={control}
                name="baseRole"
                render={({ field }) => (
                  <RadioCards label="Behaves like" options={ROLE_OPTIONS} value={field.value} onChange={field.onChange} />
                )}
              />
            </FormField>

            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <ToggleList><ToggleField id="isActive" icon={Power} label="Active" description="Turn off to hide it from the role picker. People already on it keep it." checked={field.value} onChange={field.onChange} /></ToggleList>
              )}
            />
          </FormSection>
        </fieldset>

        {mutation.isError && (
          <InlineError message={mutation.error instanceof Error ? mutation.error.message : `Couldn't ${isEditing ? 'save' : 'create'} this role. Try again.`} />
        )}
      </form>
    </Modal>
  );
};
