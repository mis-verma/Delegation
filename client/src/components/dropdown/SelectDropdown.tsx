import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PickerShell } from '../dateTime/PickerShell';
import { OptionList } from './OptionList';

export interface SelectDropdownOption<Value extends string> {
  value: Value;
  label: string;
  lead?: ReactNode;
}

interface SelectDropdownProps<Value extends string> {
  value: Value;
  onChange: (value: Value) => void;
  options: SelectDropdownOption<Value>[];
  disabled?: boolean;
  triggerClassName?: string;
  'aria-label'?: string;
  label?: string;
}

/** Pick one from a short, fixed set. */
export function SelectDropdown<Value extends string>({ value, onChange, options, disabled = false, triggerClassName, label, 'aria-label': ariaLabel }: SelectDropdownProps<Value>) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  const title = label ?? ariaLabel ?? 'Choose an option';

  return (
    <PickerShell
      bare
      list
      open={open}
      onOpenChange={(next) => { if (!disabled) setOpen(next); }}
      title={title}
      popoverClassName="w-max min-w-[max(10rem,var(--radix-popover-trigger-width))] max-w-[max(22rem,var(--radix-popover-trigger-width))]"
      trigger={(
        <button type="button" disabled={disabled} aria-label={ariaLabel} className={cn('field-box group flex items-center justify-between gap-2 cursor-pointer', triggerClassName)}>
          <span className="flex min-w-0 items-center gap-2.5">
            {selected?.lead}
            <span className="truncate">{selected?.label ?? '-'}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-text-muted transition-transform duration-150 group-aria-expanded:rotate-180" aria-hidden />
        </button>
      )}
    >
      <OptionList
        label={title}
        options={options}
        selected={[value]}
        onToggle={(v) => {
          setOpen(false);
          if (v !== value) onChange(v as Value);
        }}
      />
    </PickerShell>
  );
}
