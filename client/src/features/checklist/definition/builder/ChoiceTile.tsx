import type { KeyboardEvent } from 'react';
import { Check, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onRadioKeyDown } from './radioGroupKeys';

interface ChoiceTileProps {
  on: boolean;
  label: string;
  hint?: string;
  icon: LucideIcon;
  /** Solid fill of the round icon while the tile is not chosen. */
  tone: string;
  onClick: () => void;
  role?: 'radio' | 'checkbox';
  tabIndex?: number;
  onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void;
}

/** The app's one picker look: a plain box with a coloured round icon, solid with a tick once chosen. */
export const ChoiceTile = ({ on, label, hint, icon, tone, onClick, role = 'checkbox', tabIndex, onKeyDown }: ChoiceTileProps) => {
  const Icon = on ? Check : icon;
  return (
    <button
      type="button"
      role={role}
      aria-checked={on}
      tabIndex={tabIndex}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={cn(
        'flex min-h-12 w-full min-w-0 cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left outline-none transition-colors duration-150 ease-out active:scale-[0.985]',
        'focus-visible:ring-2 focus-visible:ring-primary-500/40 focus-visible:ring-offset-1 focus-visible:ring-offset-surface',
        on ? 'border-transparent bg-primary-700 text-white hover:bg-primary-800 dark:bg-primary-600 dark:hover:bg-primary-700' : 'border-border/60 bg-surface text-text hover:border-border-hover',
      )}
    >
      <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-white', on ? 'bg-white/20' : tone)} aria-hidden="true">
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-sm font-display font-semibold leading-snug">{label}</span>
        {hint && <span className={cn('line-clamp-2 t-meta leading-snug', on ? 'text-white/80' : 'text-text-muted')}>{hint}</span>}
      </span>
    </button>
  );
};

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
  icon: LucideIcon;
}

interface ChoiceTilesProps<T extends string> {
  label: string;
  options: readonly ChoiceOption<T>[];
  value: T;
  tone: string;
  onChange: (value: T) => void;
  className?: string;
}

/** Pick one of a few. Arrow keys move the choice. */
export const ChoiceTiles = <T extends string>({ label, options, value, tone, onChange, className }: ChoiceTilesProps<T>) => (
  <div role="radiogroup" aria-label={label} className={cn('grid gap-2', className)}>
    {options.map((option, index) => (
      <ChoiceTile
        key={option.value}
        role="radio"
        on={option.value === value}
        label={option.label}
        hint={option.hint}
        icon={option.icon}
        tone={tone}
        tabIndex={option.value === value ? 0 : -1}
        onClick={() => onChange(option.value)}
        onKeyDown={(e) => onRadioKeyDown(e, index, options.length, (next) => onChange(options[next].value))}
      />
    ))}
  </div>
);
