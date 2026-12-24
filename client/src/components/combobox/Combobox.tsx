import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, Plus, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Loader } from '../loaders/Loader';
import { PickerShell } from '../dateTime/PickerShell';
import { OptionList } from '../dropdown/OptionList';

export interface ComboboxOption {
  value: string;
  label: string;
  hint?: string;
  group?: string;
  /** Shown once picked, where the group heading is out of sight. */
  pickedLabel?: string;
  keywords?: readonly string[];
  lead?: ReactNode;
}

interface ComboboxProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: ComboboxOption[];
  placeholder?: string;
  emptyOptionLabel?: string;
  isLoading?: boolean;
  disabled?: boolean;
  className?: string;
  onCreateNew?: (query: string) => void;
  createNewLabel?: string;
  label?: string;
  searchPlaceholder?: string;
  /** Shows the search box however short the list is, for lists where typing a new one is the usual way in. */
  searchable?: boolean;
  /** Sits inside the field, at its start, unless the chosen option brings its own picture. */
  icon?: LucideIcon;
}

/** Pick one from a list that comes from the data. Long lists get a search box. */
export const Combobox = ({
  id, value, onChange, options, placeholder = 'Search...', emptyOptionLabel, isLoading, disabled, className, onCreateNew, createNewLabel = 'Create new', label, searchPlaceholder, searchable, icon: Icon,
}: ComboboxProps) => {
  const [open, setOpen] = useState(false);
  const allOptions = useMemo<ComboboxOption[]>(
    () => (emptyOptionLabel !== undefined ? [{ value: '', label: emptyOptionLabel }, ...options] : options),
    [options, emptyOptionLabel],
  );
  const selected = allOptions.find((o) => o.value === value);
  const text = isLoading ? 'Loading...' : selected?.pickedLabel || selected?.label || placeholder;
  const fieldName = label
    ?? (placeholder.replace(/^Search\s+/i, '').replace(/[….]+$/, '').trim().replace(/^./, (c) => c.toUpperCase()) || 'Choose an option');

  return (
    <PickerShell
      bare
      list
      open={open}
      onOpenChange={(next) => { if (!next || !(disabled || isLoading)) setOpen(next); }}
      title={fieldName}
      trigger={(
        <button type="button" id={id} disabled={disabled || isLoading} className={cn('group/combo field-box flex items-center gap-2 cursor-pointer', className)}>
          {!isLoading && selected?.value && selected.lead ? selected.lead : Icon && (
            <Icon className="size-4 shrink-0 text-text-light transition-colors duration-150 group-aria-expanded/combo:text-primary-600 dark:group-aria-expanded/combo:text-primary-300" aria-hidden />
          )}
          <span className={cn('min-w-0 flex-1 line-clamp-2 break-words text-left leading-snug', selected?.label ? 'text-text' : 'font-normal text-text-light')}>{text}</span>
          {isLoading
            ? <Loader size="sm" variant="slate" className="h-3.5 w-3.5 shrink-0" />
            : <ChevronDown className="size-4 shrink-0 text-text-muted transition-transform duration-150 group-aria-expanded/combo:rotate-180" aria-hidden />}
        </button>
      )}
    >
      <OptionList
        label={fieldName}
        options={allOptions}
        selected={[value]}
        searchable={searchable || allOptions.some((o) => !!o.keywords?.length) || undefined}
        searchPlaceholder={searchPlaceholder ?? 'Type to search…'}
        emptyText="Nothing to choose from"
        onToggle={(v) => {
          setOpen(false);
          onChange(v);
        }}
        actions={onCreateNew ? [{
          key: 'create',
          icon: Plus,
          tone: 'primary',
          label: (query) => (!query ? createNewLabel : allOptions.some((o) => o.label.trim().toLowerCase() === query.toLowerCase()) ? null : `${createNewLabel} "${query}"`),
          onSelect: (query) => {
            setOpen(false);
            onCreateNew(query);
          },
        }] : undefined}
      />
    </PickerShell>
  );
};
