import { useState } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '../../../components';
import { PickerShell } from '../../../components/dateTime/PickerShell';
import { OptionList, type ListOption } from '../../../components/dropdown/OptionList';
import { useMediaQuery } from '../../../lib/useMediaQuery';

interface FilterPickerProps {
  icon: LucideIcon;
  title: string;
  allLabel: string;
  noun: { one: string; many: string };
  options: ListOption[];
  selected: string[];
  onChange: (values: string[]) => void;
  multiple?: boolean;
  isLoading?: boolean;
  emptyText: string;
}

/** A searchable list behind one trigger; nothing picked means every option. */
export const FilterPicker = ({ icon: Icon, title, allLabel, noun, options, selected, onChange, multiple = false, isLoading = false, emptyText }: FilterPickerProps) => {
  const [open, setOpen] = useState(false);
  const isPhone = useMediaQuery('(max-width: 639px)');
  const picked = options.filter((o) => selected.includes(o.value));
  const summary = picked.length === 0 ? allLabel : picked.length === 1 ? picked[0].label : `${picked.length} ${noun.many}`;

  const toggle = (value: string) => {
    if (!multiple) {
      onChange(selected[0] === value ? [] : [value]);
      setOpen(false);
      return;
    }
    onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);
  };

  const trigger = (
    <button
      type="button"
      aria-label={`${title}: ${summary}`}
      className="flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2 rounded-xl border border-border/70 bg-surface px-3 text-left outline-none transition-colors duration-150 hover:border-primary-400/70 focus-visible:border-primary-400 focus-visible:ring-4 focus-visible:ring-primary-500/15 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <Icon className="size-4 shrink-0 text-text-light" aria-hidden="true" />
      <span className={cn('min-w-0 flex-1 truncate text-sm font-medium', picked.length ? 'text-text' : 'text-text-muted')} title={summary}>
        {summary}
      </span>
      <ChevronDown className="size-4 shrink-0 text-text-light" aria-hidden="true" />
    </button>
  );

  return (
    <PickerShell
      bare
      list
      open={open}
      onOpenChange={setOpen}
      trigger={trigger}
      title={title}
      popoverClassName="w-[min(26rem,calc(100vw-2rem))]"
      sheetFooter={isPhone && multiple && (
        <Button variant="primary" onClick={() => setOpen(false)} className="h-11 w-full font-display">
          {selected.length ? `Done, ${selected.length} ${selected.length === 1 ? noun.one : noun.many}` : 'Done'}
        </Button>
      )}
    >
      <OptionList
        multiple={multiple}
        searchable
        searchPlaceholder={`Search ${noun.many}…`}
        isLoading={isLoading}
        emptyText={emptyText}
        options={options}
        selected={selected}
        onToggle={toggle}
        topActions={selected.length ? [{ key: 'all', label: allLabel, onSelect: () => { onChange([]); if (!multiple) setOpen(false); } }] : undefined}
      />
    </PickerShell>
  );
};
