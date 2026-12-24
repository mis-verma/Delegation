import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PickerShell } from '../../../components/dateTime/PickerShell';
import { OptionList } from '../../../components/dropdown/OptionList';
import { Button } from '../../../components';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import type { CleanupChecklist } from '../../../api/checklistInstances';

interface ChecklistMultiPickerProps {
  checklists: CleanupChecklist[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  isLoading?: boolean;
}

export const ChecklistMultiPicker = ({ checklists, selectedIds, onChange, isLoading = false }: ChecklistMultiPickerProps) => {
  const [open, setOpen] = useState(false);
  const isPhone = useMediaQuery('(max-width: 639px)');
  const picked = checklists.filter((c) => selectedIds.includes(c.id));
  const toggle = (id: string) => onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);

  const label = picked.length === 0 ? 'Every checklist' : picked.length === 1 ? picked[0].title : `${picked.length} checklists`;

  const trigger = (
    <button type="button" aria-label={`Checklist: ${label}`} title={picked.map((c) => c.title).join(', ') || undefined} className="field-box group flex cursor-pointer items-center gap-2 text-left">
      <span className={cn('min-w-0 flex-1 truncate', !picked.length && 'text-text-muted')}>{label}</span>
      <ChevronDown className={cn('size-4 shrink-0 text-text-light transition-transform duration-150', open && 'rotate-180')} aria-hidden />
    </button>
  );

  return (
    <PickerShell
      bare
      open={open}
      onOpenChange={setOpen}
      trigger={trigger}
      title="Pick checklists"
      popoverClassName="w-[min(26rem,calc(100vw-2rem))]"
      sheetFooter={isPhone && (
        <Button variant="primary" onClick={() => setOpen(false)} className="w-full h-11 font-display">
          {selectedIds.length ? `Done, ${selectedIds.length} picked` : 'Done'}
        </Button>
      )}
    >
      <OptionList
        multiple
        searchable
        searchPlaceholder="Search checklists…"
        isLoading={isLoading}
        emptyText="No checklist has any runs yet."
        options={checklists.map((c) => ({ value: c.id, label: c.title, hint: `${c.runs} ${c.runs === 1 ? 'run' : 'runs'} so far` }))}
        selected={selectedIds}
        onToggle={toggle}
        topActions={selectedIds.length ? [{ key: 'clear', label: 'Clear, use every checklist', onSelect: () => onChange([]) }] : undefined}
      />
    </PickerShell>
  );
};
