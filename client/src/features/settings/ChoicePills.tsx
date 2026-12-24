import { Clock, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '../../components';

export interface PillChoice<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

interface ChoicePillsProps<T extends string> {
  label: string;
  value: T;
  options: readonly PillChoice<T>[];
  onChange: (value: T) => void;
}

/** One choice out of a few short words, all in sight at once. */
export const ChoicePills = <T extends string>({ label, value, options, onChange }: ChoicePillsProps<T>) => (
  <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
    {options.map(({ value: key, label: text, icon: Icon }) => {
      const on = key === value;
      return (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={on}
          onClick={() => onChange(key)}
          className={cn(
            'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 t-meta font-display font-semibold outline-none transition-[background-color,border-color,color,scale] duration-150 ease-out active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-coarse:h-11',
            on ? 'border-primary-500/50 bg-primary-500/10 text-primary-700 dark:text-primary-300' : 'border-border bg-surface text-text-secondary hover:border-border-hover hover:text-text',
          )}
        >
          {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
          {text}
        </button>
      );
    })}
  </div>
);

const PRESETS: readonly PillChoice<string>[] = [
  { value: '4', label: '4 hours' },
  { value: '8', label: '8 hours' },
  { value: '24', label: '1 day' },
  { value: '48', label: '2 days' },
  { value: '72', label: '3 days' },
];

interface DueWithinProps {
  id: string;
  /** Hours as typed; empty means no due time of its own. */
  value: string;
  onChange: (value: string) => void;
  /** What an empty due time falls back to, like "Default, 1 day". */
  emptyLabel: string;
  /** Choices shown before the empty one, such as "Keep as is". */
  before?: readonly PillChoice<string>[];
  error?: string;
}

export const DueWithin = ({ id, value, onChange, emptyLabel, before = [], error }: DueWithinProps) => {
  const options = [...before, { value: '', label: emptyLabel }, ...PRESETS];
  const typed = before.some((o) => o.value === value) ? '' : value;
  return (
    <div className="flex flex-col gap-2">
      <ChoicePills label="Due within" value={value} options={options} onChange={onChange} />
      <Input
        id={id}
        icon={Clock}
        inputMode="numeric"
        autoComplete="off"
        placeholder="Or type hours, like 36"
        aria-label="Due within, in hours"
        suffix={<span className="t-meta text-text-light">hours</span>}
        value={typed}
        onChange={(e) => onChange(e.target.value.trim())}
        error={error}
      />
    </div>
  );
};
