import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SlidingTabs } from '../slidingTabs';

interface PhoneScopeSwitchProps<T extends string> {
  options: Array<{ value: T; label: string; shortLabel?: string; icon?: LucideIcon }>;
  value: T;
  allValue: T;
  onChange: (next: T) => void;
}

export const PhoneScopeSwitch = <T extends string>({ options, value, allValue, onChange }: PhoneScopeSwitchProps<T>) => {
  const choose = (next: T) => onChange(next === value ? allValue : next);
  return (
    <>
      <div role="group" aria-label="Show" className="flex min-w-0 basis-full gap-2 sm:hidden">
        {options.map(({ value: v, label, shortLabel, icon: Icon }) => {
          const on = v === value;
          return (
            <button
              key={v}
              type="button"
              aria-pressed={on}
              aria-label={label}
              onClick={() => choose(v)}
              className={cn(
                'flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 t-meta font-display font-bold transition-all duration-200 ease-out cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.97] [-webkit-tap-highlight-color:transparent]',
                on ? 'border-primary-500/60 bg-primary-500/10 text-primary-700 ring-1 ring-primary-500/30 dark:text-primary-300' : 'border-border/60 bg-surface text-text-secondary hover:border-border-hover',
              )}
            >
              {Icon && <Icon className="size-4 shrink-0" strokeWidth={2.4} aria-hidden="true" />}
              <span className="truncate">{shortLabel ?? label}</span>
            </button>
          );
        })}
      </div>
      <SlidingTabs
        label="Show"
        pressed
        size="sm"
        className="max-sm:hidden sm:w-auto sm:flex-none sm:shrink-0"
        value={value}
        options={options}
        onChange={choose}
      />
    </>
  );
};
