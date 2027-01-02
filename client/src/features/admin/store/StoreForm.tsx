import { useCallback, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ExternalLink } from 'lucide-react';
import { Input, Modal, InlineError, WeekdayPicker } from '../../../components';
import { useCreateStoreMutation, useUpdateStoreMutation } from '../hook';
import { useAssignableUsersQuery, useStoresQuery } from '../../tickets/hook';
import { AssigneeField } from '../../assignees/AssigneeField';
import { isDuplicateName } from '../orgCounts';
import { useDiscardGuard } from '../useDiscardGuard';
import { useFinePointer } from '../../../lib/useMediaQuery';
import { FormField, FormGroup } from '../../../components/form';
import type { Store } from '../../../api/stores';
import type { AssignableUser } from '../../../api/users';

const buildStoreSchema = (existing: Store[] | undefined, ignoreId: string | undefined) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, 'Store name is required')
      .max(80, 'Keep the name under 80 characters')
      .superRefine((value, ctx) => {
        if (isDuplicateName(existing, value, ignoreId)) {
          ctx.addIssue({ code: 'custom', message: `A store called ${value} already exists` });
        }
      }),
    code: z.string().trim().toUpperCase().max(32, 'Keep the code under 32 characters'),
    address: z.string().trim().max(500, 'Keep the address under 500 characters'),
    weekOffDays: z.array(z.number()).max(6, 'Leave at least one working day'),
    managerId: z.string().nullable(),
  });

type StoreFields = z.infer<ReturnType<typeof buildStoreSchema>>;

const suggestCode = (name: string, taken: Set<string>) => {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(' ').filter(Boolean);
  if (words.length === 0) return '';
  const stem = words.length > 1 ? words.slice(0, 3).map((w) => w[0]).join('') : words[0].slice(0, 2);
  for (let n = 1; n < 100; n++) {
    const code = `${stem}${String(n).padStart(2, '0')}`;
    if (!taken.has(code)) return code;
  }
  return stem;
};

interface StoreFormProps {
  onClose: () => void;
  store?: Store;
  onCreated?: (store: Store) => void;
  prefillName?: string;
  nested?: boolean;
}

export const StoreForm = ({ onClose, store, onCreated, prefillName }: StoreFormProps) => {
  const finePointer = useFinePointer();
  const isEditing = !!store;
  const createMutation = useCreateStoreMutation();
  const updateMutation = useUpdateStoreMutation();
  const mutation = isEditing ? updateMutation : createMutation;

  const { data: stores } = useStoresQuery();
  const { data: people, isPending: peoplePending } = useAssignableUsersQuery();
  const storeNameOf = useCallback((person: AssignableUser) => stores?.find((s) => s.id === person.storeId)?.name ?? 'No store', [stores]);
  const schema = useMemo(() => buildStoreSchema(stores, store?.id), [stores, store?.id]);
  const takenCodes = useMemo(
    () => new Set((stores ?? []).filter((s) => s.id !== store?.id && s.code).map((s) => (s.code ?? '').toUpperCase())),
    [stores, store?.id],
  );

  const initialCode = store?.code || (prefillName ? suggestCode(prefillName, new Set()) : '');
  const [suggestedCode, setSuggestedCode] = useState<string | null>(isEditing ? null : initialCode);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors, isDirty },
  } = useForm<StoreFields>({
    resolver: zodResolver(schema),
    defaultValues: { name: store?.name || prefillName || '', code: initialCode, address: store?.address || '', weekOffDays: store?.weekOffDays ? [...store.weekOffDays] : [], managerId: store?.managerId ?? null },
  });

  const [codeValue, addressValue] = useWatch({ control, name: ['code', 'address'] });
  const codeIsSuggested = !isEditing && !!codeValue && codeValue === suggestedCode;

  const isPending = mutation.isPending;
  const requestClose = useDiscardGuard(isDirty, isPending, onClose);

  const address = addressValue?.trim();

  const nameField = register('name', {
    onChange: (e: { target: { value: string } }) => {
      if (isEditing) return;
      const current = getValues('code');
      if (current && current !== suggestedCode) return;
      const next = suggestCode(e.target.value, takenCodes);
      setSuggestedCode(next);
      setValue('code', next, { shouldDirty: true });
    },
  });

  const onSubmit = (data: StoreFields) => {
    if (isEditing && store) {
      updateMutation.mutate(
        { id: store.id, payload: { name: data.name, code: data.code, address: data.address, weekOffDays: data.weekOffDays, managerId: data.managerId } },
        { onSuccess: onClose }
      );
    } else {
      createMutation.mutate(
        { name: data.name, code: data.code || undefined, address: data.address || undefined, weekOffDays: data.weekOffDays.length > 0 ? data.weekOffDays : undefined, managerId: data.managerId },
        { onSuccess: (created) => { onCreated?.(created); onClose(); } }
      );
    }
  };

  return (
    <Modal
      open
      onClose={requestClose}
      title={isEditing ? 'Edit store' : 'New store'}
      description={isEditing ? "Update this store's name, code and address." : 'Add a place where checklists run.'}
      submit={{ label: isEditing ? 'Save' : 'Create', spokenLabel: isEditing ? 'Save changes' : 'Create store', form: 'store-form', isLoading: isPending }}
      size="lg"
      draggable
    >
      <form id="store-form" onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <fieldset disabled={isPending} className="load-in flex flex-col gap-5 disabled:opacity-60">

          <FormGroup title="Store" note={codeIsSuggested && 'The code came from the name. Type over it to use your own.'}>
            <Input id="name" label="Name" placeholder="e.g. Karol Bagh" autoFocus={finePointer} error={errors.name?.message} {...nameField} />
            <FormField htmlFor="code" label="Code">
              <Input id="code" placeholder="Optional, e.g. KB01" autoCapitalize="characters" error={errors.code?.message} {...register('code')} />
            </FormField>
            <FormField htmlFor="address" label="Address">
              <Input id="address" placeholder="Optional" error={errors.address?.message} {...register('address')} />
              {address && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-fit items-center gap-1.5 min-h-9 t-meta font-display font-semibold text-primary-600 dark:text-primary-400 hover:underline outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 rounded-md"
                >
                  <ExternalLink className="size-3.5" aria-hidden />
                  Check it on Google Maps
                </a>
              )}
            </FormField>
          </FormGroup>

          <FormGroup>
            <FormField stack label="Store manager" hint="Sees, approves and rejects the leave of everyone who works at this store.">
              <Controller
                control={control}
                name="managerId"
                render={({ field }) => (
                  <AssigneeField
                    single
                    hideLabel
                    allowCreate={false}
                    selectedIds={field.value ? [field.value] : []}
                    onChange={(ids) => field.onChange(ids[0] ?? null)}
                    users={people}
                    isLoading={peoplePending}
                    hintFor={storeNameOf}
                    pickerTitle="Who manages this store?"
                  />
                )}
              />
            </FormField>
            <FormField stack label="Weekly days off" error={errors.weekOffDays?.message}>
              <Controller
                control={control}
                name="weekOffDays"
                render={({ field }) => (
                  <WeekdayPicker value={field.value} onChange={field.onChange} tone="off" maxSelected={6} noneText="Tap each day off. It covers anyone here without one of their own." aria-label="Weekly days off for this store" />
                )}
              />
            </FormField>
          </FormGroup>
        </fieldset>

        {mutation.isError && (
          <InlineError
            message={mutation.error instanceof Error ? mutation.error.message : `Couldn't ${isEditing ? 'save this store' : 'create this store'}. Try again.`}
          />
        )}
      </form>
    </Modal>
  );
};
