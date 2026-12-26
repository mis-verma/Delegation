import { useId } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TOGGLE_ITEM, TOGGLE_OFF, TOGGLE_ON, TOGGLE_SIZE_MD, TOGGLE_SIZE_SM, TOGGLE_TRACK, TogglePill } from './toggleStyle';
import { useInstantChoice } from './useInstantChoice';

export interface SlidingTabOption<T extends string> {
  value: T;
  label: string;
  shortLabel?: string;
  icon?: LucideIcon;
  badge?: number;
  badgeTone?: 'primary' | 'danger';
  trailing?: LucideIcon;
  ariaLabel?: string;
  /** Left out below sm, where there is no room for it. */
  wideOnly?: boolean;
}

interface SlidingTabsProps<T extends string> {
  label: string;
  value: T;
  options: readonly SlidingTabOption<T>[];
  onChange: (value: T) => void;
  size?: 'md' | 'sm';
  /** true: always fill the row; 'phone': fill below sm; 'stack': below sm, an even grid with the icon above a short label. */
  fill?: boolean | 'phone' | 'stack';
  pressed?: boolean;
  className?: string;
}

export function SlidingTabs<T extends string>({ label, value, options, onChange, size = 'md', fill = false, pressed = false, className }: SlidingTabsProps<T>) {
  const groupId = useId();
  const small = size === 'sm';
  const [shown, choose] = useInstantChoice(value, onChange);

  return (
    <div role={pressed ? 'group' : 'tablist'} aria-label={label} className={cn(TOGGLE_TRACK, fill === true && 'flex w-full', fill === 'phone' && 'max-sm:flex max-sm:w-full', fill === 'stack' && 'max-sm:grid max-sm:w-full max-sm:auto-cols-fr max-sm:grid-flow-col max-sm:rounded-2xl', className)}>
      {options.map((option) => {
        const active = option.value === shown;
        const Icon = option.icon;
        const Trailing = option.trailing;
        return (
          <button
            key={option.value}
            type="button"
            role={pressed ? undefined : 'tab'}
            aria-selected={pressed ? undefined : active}
            aria-pressed={pressed ? active : undefined}
            aria-label={option.ariaLabel}
            tabIndex={pressed || active ? 0 : -1}
            onClick={() => choose(option.value)}
            className={cn(TOGGLE_ITEM, option.wideOnly && 'max-sm:hidden', small ? TOGGLE_SIZE_SM : TOGGLE_SIZE_MD, fill === true && 'min-w-0 flex-1', fill === 'phone' && 'max-sm:min-w-0 max-sm:flex-1 max-sm:px-0.5', fill === 'stack' && 'max-sm:min-w-0 max-sm:rounded-xl max-sm:px-1 max-sm:py-1.5', active ? TOGGLE_ON : TOGGLE_OFF)}
          >
            {active && <TogglePill id={`${groupId}-pill`} />}
            <span className={cn('relative z-10 flex min-w-0 items-center gap-2', fill === 'stack' && 'max-sm:flex-col max-sm:gap-0.5 max-sm:t-meta')}>
              {Icon && <Icon className={cn('shrink-0', small ? 'size-3.5' : 'size-4', active && 'text-primary-700 dark:text-primary-300')} strokeWidth={2.4} aria-hidden="true" />}
              <span className={cn('min-w-0', (fill === true || fill === 'phone' || fill === 'stack') ? 'truncate max-w-full' : 'whitespace-nowrap')}>
                {option.shortLabel ? (
                  <>
                    <span className="sm:hidden">{option.shortLabel}</span>
                    <span className="max-sm:hidden">{option.label}</span>
                  </>
                ) : option.label}
              </span>
              {option.badge !== undefined && option.badge > 0 && (
                <span
                  className={cn(
                    'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 t-meta font-bold tabular-nums',
                    option.badgeTone === 'danger'
                      ? 'bg-alert text-white'
                      : 'bg-primary-500/10 text-primary-700 dark:text-primary-300',
                  )}
                  aria-hidden="true"
                >
                  {option.badge > 99 ? '99+' : option.badge}
                </span>
              )}
              {Trailing && <Trailing className="size-3.5 shrink-0 opacity-70 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
