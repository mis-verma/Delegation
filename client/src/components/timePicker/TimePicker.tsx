import { useState } from 'react';
import { Clock, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '../button';
import { ClockPicker } from '../dateTime/ClockPicker';
import { PickerShell } from '../dateTime/PickerShell';
import { formatClock, withClock } from '../dateTime/calendarCore';

interface TimePickerProps {
  /** A 24-hour time such as "18:30", or an empty string. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  disabled?: boolean;
  prefix?: string;
  label?: string;
}

/** Any day does: only the clock part is read back. */
const ANY_DAY = new Date(2000, 0, 1);

const toDate = (value: string): Date | null => {
  const [hour, minute] = value.split(':').map(Number);
  return value && Number.isFinite(hour) && Number.isFinite(minute) ? withClock(ANY_DAY, hour, minute) : null;
};

const toValue = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function TimePicker({ value, onChange, placeholder = 'Select a time', className, triggerClassName, disabled = false, prefix, label }: TimePickerProps) {
  const [open, setOpen] = useState(false);
  const picked = toDate(value);
  const text = picked && formatClock(picked);

  return (
    <PickerShell
      open={open}
      onOpenChange={(next) => { if (!disabled) setOpen(next); }}
      wrapperClassName={className}
      title={label ?? prefix ?? 'Choose a time'}
      popoverClassName="w-44"
      sheetFooter={
        <Button variant="primary" onClick={() => setOpen(false)} disabled={!text} className="h-11 w-full font-display">
          {text ? `Set ${text}` : 'Pick a time'}
        </Button>
      }
      trigger={
        <button
          type="button"
          disabled={disabled}
          className={cn('field-box flex items-center gap-2 text-left cursor-pointer', text && !disabled && 'pr-10 pointer-coarse:pr-12', triggerClassName)}
        >
          <Clock size={16} className="shrink-0 text-text-muted" aria-hidden />
          <span className={cn('truncate', text ? 'text-text' : 'text-text-light font-normal')}>
            {prefix && <span className="font-medium text-text-muted">{prefix} </span>}
            {text ?? placeholder}
          </span>
        </button>
      }
      triggerAside={text && !disabled && (
        <button
          type="button"
          aria-label="Clear time"
          onClick={(e) => { e.stopPropagation(); onChange(''); }}
          className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-text-muted transition-colors duration-150 cursor-pointer outline-none hover:bg-surface-hover hover:text-danger focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
        >
          <X size={16} />
        </button>
      )}
    >
      <ClockPicker value={picked} onChange={(next) => onChange(toValue(next))} fallbackDay={ANY_DAY} className="h-72" />
    </PickerShell>
  );
}
