import { useMemo } from 'react';
import { Combobox, type ComboboxOption } from '../../../../components';
import type { ChecklistTemplate } from '../../../../api/checklistTemplates';

interface ImportFromTemplateFieldProps {
  templates: ChecklistTemplate[] | undefined;
  onImport: (templateId: string) => void;
}

const TARGET_LABEL: Record<ChecklistTemplate['appliesTo'], string> = {
  TASK: 'Tasks',
  TICKET: 'Tickets',
};

export const ImportFromTemplateField = ({ templates, onImport }: ImportFromTemplateFieldProps) => {
  const options = useMemo<ComboboxOption[]>(
    () =>
      (templates ?? [])
        .filter((t) => t.items.length > 0)
        .map((t) => ({
          value: t.id,
          label: `${t.name} (${t.items.length} step${t.items.length !== 1 ? 's' : ''}, ${TARGET_LABEL[t.appliesTo]})`,
        })),
    [templates],
  );
  if (options.length === 0) return null;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor="import-from-template" className="t-label">Copy from a template <span className="font-normal text-text-muted">(optional)</span></label>
      <div className="w-full @lg/step:max-w-sm">
        <Combobox
          id="import-from-template"
          value=""
          onChange={onImport}
          options={options}
          placeholder="Pick a template to add its steps"
        />
      </div>
    </div>
  );
};
