import { useFieldArray, useFormContext } from 'react-hook-form';
import { Plus, X } from 'lucide-react';
import { Button, Input, useConfirm } from '../../../components';
import type { OccupationDraft } from '../../../api/departments';
import { peopleCount } from '../users/userDisplay';

interface OccupationFields {
  occupations: OccupationDraft[];
}

/** The jobs people do in this department, as an editable list. Renaming one keeps the people who have it; empty rows are left out on save. */
export const OccupationsField = ({ peopleWith, hint }: { peopleWith: ReadonlyMap<string, number>; hint: string }) => {
  const confirm = useConfirm();
  const { register, control, getValues, formState: { errors } } = useFormContext<OccupationFields>();
  const { fields, append, remove } = useFieldArray({ control, name: 'occupations', keyName: 'key' });
  const add = () => append({ name: '' }, { focusName: `occupations.${fields.length}.name` });

  const removeAt = async (index: number) => {
    const { id, name } = getValues(`occupations.${index}`);
    const people = (id && peopleWith.get(id)) || 0;
    if (people > 0) {
      const ok = await confirm({
        title: `Remove ${name}?`,
        description: `${peopleCount(people)} ${people === 1 ? 'has' : 'have'} this occupation. Once you save, they will be left without one.`,
        confirmLabel: 'Remove',
        variant: 'danger',
      });
      if (!ok) return;
    }
    remove(index);
  };

  return (
    <div className="flex flex-col gap-3">
      {fields.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {fields.map((field, index) => (
            <li key={field.key} className="flex min-w-0 items-start gap-1">
              <div className="min-w-0 flex-1">
                <Input
                  aria-label={`Occupation ${index + 1}`}
                  placeholder="e.g. Cashier"
                  autoComplete="off"
                  error={errors.occupations?.[index]?.name?.message}
                  {...register(`occupations.${index}.name`)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    if (e.currentTarget.value.trim()) add();
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => void removeAt(index)}
                aria-label={`Remove ${field.name || `occupation ${index + 1}`}`}
                className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-muted outline-none transition-colors duration-150 hover:bg-surface-hover hover:text-danger focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:size-10"
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" variant="outline" size="sm" onClick={add} className="self-start pointer-coarse:min-h-11">
        <Plus aria-hidden />
        Add occupation
      </Button>
      <p className="t-meta font-display text-text-muted">{hint}</p>
    </div>
  );
};
