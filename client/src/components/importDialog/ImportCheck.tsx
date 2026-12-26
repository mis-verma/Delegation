import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ImportCheckProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
}

/** The tick box on every import row. Wrap it in a label so the whole area can be tapped. */
export const ImportCheck = ({ checked, onChange, disabled, label }: ImportCheckProps) => (
  <>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={label} className="peer sr-only" />
    <span
      aria-hidden="true"
      className={cn(
        'flex size-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500/40 peer-disabled:opacity-50',
        checked ? 'border-primary-600 bg-primary-600 text-white' : 'border-border-hover text-transparent',
      )}
    >
      <Check size={12} strokeWidth={3} className={cn('transition-transform duration-200 ease-out', !checked && 'scale-50')} />
    </span>
  </>
);
