import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconChip } from '../iconChip';
import { PRIORITY_SELECTED_CLASS, type PriorityLevel } from './priorityChipMeta';

export interface PrioritySelectOption<V extends string> {
  value: V;
  label: string;
  solid: string;
  icon: LucideIcon;
  level: PriorityLevel;
}

interface PrioritySelectProps<V extends string> {
  value: V;
  onChange: (value: V) => void;
  options: PrioritySelectOption<V>[];
  disabled?: boolean;
  fullWidth?: boolean;
  triggerClassName?: string;
}

export function PrioritySelect<V extends string>({ value, onChange, options, disabled = false }: PrioritySelectProps<V>) {
  // Three across in a narrow panel: smaller text first, then no icon, so "Medium" is never cut.
  const three = options.length === 3;
  const current = options.find((o) => o.value === value) ?? options[0];
  if (disabled) return <IconChip disc icon={current.icon} tone={current.solid} label={current.label} />;
  return (
    // The width query has to sit on a parent: an element can't measure itself.
    <div className="@container w-full">
      <div role="radiogroup" aria-label="Priority" className={cn('grid', three ? 'grid-cols-3 gap-1 @min-[17rem]:gap-1.5' : 'grid-cols-2 gap-1.5 @min-[24rem]:grid-cols-4')}>
        {options.map(({ value: v, label, solid, level, icon: Icon }) => {
          const on = v === value;
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(v)}
              className={cn(
                'flex min-w-0 items-center justify-center gap-1 h-8 pointer-coarse:h-11 px-1 rounded-lg border text-sm font-medium transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.97] [-webkit-tap-highlight-color:transparent]',
                three && '@max-[17rem]:px-0.5 @max-[17rem]:text-xs',
                on ? PRIORITY_SELECTED_CLASS[level] : 'border-border/60 bg-surface text-text-secondary hover:border-border-hover',
              )}
            >
              <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-white', three && '@max-[14.5rem]:hidden', on ? 'bg-white/20' : solid)} aria-hidden="true">
                <Icon className="size-3 text-white!" strokeWidth={2.75} />
              </span>
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
