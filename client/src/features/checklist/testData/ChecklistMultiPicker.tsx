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

  const trigger = (
    <button
      type="button"
      // Same face as the Store and Department fields below it (components/combobox), so the form reads as one set.
      className={cn(
        'press-feedback flex w-full min-w-0 items-center gap-2 min-h-10 pointer-coarse:min-h-11 py-1 pl-3 pr-2 rounded-xl border bg-surface text-sm text-left cursor-pointer outline-none transition-colors',
        'focus-visible:ring-4 focus-visible:ring-primary-500/15 focus-visible:border-primary-400',
        open ? 'border-primary-500' : 'border-border/70 hover:border-primary-400/70',
      )}
    >
      <span className={cn('min-w-0 flex-1 line-clamp-2 break-words leading-snug font-medium', picked.length ? 'text-text' : 'text-text-muted')}>
        {picked.length === 0 ? 'Every checklist' : picked.length === 1 ? picked[0].title : `${picked.length} checklists`}
      </span>
      <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full transition-colors duration-200', open ? 'bg-primary-500/15 text-primary-700 dark:text-primary-300' : 'bg-surface-hover text-text-light')}>
        <ChevronDown size={16} strokeWidth={2.4} className={cn('transition-transform duration-200', open && 'rotate-180')} aria-hidden />
      </span>
    </button>
  );

  return (
    <div className="flex flex-col gap-2">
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
      {picked.length > 1 && (
        <p className="t-meta text-text-secondary">{picked.map((c) => c.title).join(', ')}</p>
      )}
    </div>
  );
};
