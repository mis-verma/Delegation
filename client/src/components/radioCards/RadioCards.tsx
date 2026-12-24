import { useRef, type KeyboardEvent } from 'react';
import { Check, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface RadioCardOption<T extends string> {
  value: T;
  label: string;
  /** One line under the label; phones leave it out to keep the grid short. */
  description?: string;
  icon?: LucideIcon;
  /** Solid fill class for the icon tile, such as a role's colour. */
  tone?: string;
  disabled?: boolean;
}

interface RadioCardsProps<T extends string> {
  label: string;
  options: readonly RadioCardOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  className?: string;
}

const KEY_STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

const CARD_CLASS =
  'relative flex min-h-14 min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-left outline-none transition-[border-color,background-color,box-shadow] duration-150 ease-out active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-primary-500/50 disabled:cursor-not-allowed disabled:opacity-50 sm:gap-3 sm:p-3';

const CARD_STATE = {
  on: 'border-primary-500 bg-primary-500/6 ring-1 ring-inset ring-primary-500 dark:bg-primary-500/12',
  off: 'border-border bg-surface hover:border-border-hover hover:bg-surface-hover/50',
} as const;

const CHECK_STATE = {
  on: 'border-primary-600 bg-primary-600 text-white dark:border-primary-500 dark:bg-primary-500',
  off: 'border-border-hover bg-surface text-transparent',
} as const;

/** One choice from a few, each a card with an icon, a name and what it means. Arrow keys move the choice. */
export const RadioCards = <T extends string>({ label, options, value, onChange, className }: RadioCardsProps<T>) => {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const focusIndex = Math.max(0, options.findIndex((o) => o.value === value));

  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const step = KEY_STEP[e.key];
    if (!step) return;
    e.preventDefault();
    const count = options.length;
    let next = index;
    do next = (next + step + count) % count;
    while (options[next].disabled && next !== index);
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div className="@container">
      <div role="radiogroup" aria-label={label} className={cn('grid grid-cols-2 gap-2 @[34rem]:gap-3', className)}>
        {options.map((o, i) => {
          const state = o.value === value ? 'on' : 'off';
          const Icon = o.icon;
          return (
            <button
              key={o.value}
              ref={(el) => { refs.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={state === 'on'}
              tabIndex={i === focusIndex ? 0 : -1}
              disabled={o.disabled}
              onClick={() => onChange(o.value)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(CARD_CLASS, CARD_STATE[state])}
            >
              {Icon && (
                <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg text-white sm:size-9', o.tone ?? 'bg-primary-600')} aria-hidden>
                  <Icon className="size-4" strokeWidth={2.25} />
                </span>
              )}
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className={cn('t-meta font-display font-bold leading-snug break-words sm:t-card', state === 'on' ? 'text-text' : 'text-text-secondary')}>{o.label}</span>
                {o.description && <span className="t-meta leading-snug text-text-muted line-clamp-1 max-sm:hidden">{o.description}</span>}
              </span>
              <span className={cn('hidden size-5 shrink-0 items-center justify-center self-start rounded-full border-2 transition-colors duration-150 ease-out', CHECK_STATE[state], '@[18rem]:flex')} aria-hidden>
                <Check className="size-3" strokeWidth={3.5} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
