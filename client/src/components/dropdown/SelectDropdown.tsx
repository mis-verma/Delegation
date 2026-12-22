import { useState, type ReactNode } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '../ui/dropdown-menu';
import { PickerShell } from '../dateTime/PickerShell';
import { OptionList } from './OptionList';
import { useMediaQuery } from '../../lib/useMediaQuery';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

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
  align?: 'start' | 'center' | 'end';
  triggerClassName?: string;
  contentClassName?: string;
  'aria-label'?: string;
  label?: string;
}

const TRIGGER_CLASS = "field-box group flex items-center justify-between gap-2 cursor-pointer";

export function SelectDropdown<Value extends string>({
  value,
  onChange,
  options,
  disabled = false,
  align = 'start',
  triggerClassName,
  contentClassName,
  label,
  ...rest
}: SelectDropdownProps<Value>) {
  const isPhone = useMediaQuery('(max-width: 639px)');
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  const [triggerEl, setTriggerEl] = useState<HTMLButtonElement | null>(null);

  const triggerButton = (
    <button
      ref={setTriggerEl}
      type="button"
      disabled={disabled}
      aria-label={rest['aria-label']}
      className={cn(TRIGGER_CLASS, triggerClassName)}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        {selected?.lead}
        <span className="truncate">{selected?.label ?? '—'}</span>
      </span>
      <ChevronDown size={16} className="shrink-0 text-text-muted transition-transform duration-150 group-data-[state=open]:rotate-180" aria-hidden />
    </button>
  );

  if (isPhone) {
    return (
      <PickerShell
        bare
        open={open}
        onOpenChange={(next) => { if (!disabled) setOpen(next); }}
        trigger={triggerButton}
        title={label ?? rest['aria-label'] ?? 'Choose an option'}
      >
        <OptionList
          options={options}
          selected={[value]}
          onToggle={(v) => { onChange(v as Value); setOpen(false); }}
        />
      </PickerShell>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{triggerButton}</DropdownMenuTrigger>
      
      <DropdownMenuContent
        align={align}
        className={cn(
          'min-w-[10rem] p-1.5 rounded-xl border border-border bg-surface animate-in fade-in-80 zoom-in-95 duration-200',
          contentClassName
        )}
        collisionBoundary={triggerEl?.closest('[data-slot="dialog-content"]') ?? undefined}
        collisionPadding={16}
      >
        {options.map((opt) => {
          const isSelected = opt.value === value;
          return (
            <DropdownMenuItem
              key={opt.value}
              onSelect={() => onChange(opt.value)}
              className={cn(
                "flex items-center justify-between gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer outline-none active:scale-[0.98]",
                isSelected
                  ? "text-primary-700 bg-gradient-to-r from-primary-500/15 to-primary-500/5 dark:text-primary-300"
                  : "text-text focus:bg-surface-hover"
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                {opt.lead}
                <span className="truncate">{opt.label}</span>
              </span>
              {isSelected && (
                <span className="flex items-center justify-center size-4 rounded-full bg-primary-800 text-white shrink-0"><Check size={10} strokeWidth={3.5} /></span>
              )}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}