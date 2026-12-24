import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MenuActionContentProps {
  label: ReactNode;
  /** One short line under the label: what it does. */
  hint?: string;
  icon?: LucideIcon;
  /** Solid fill for the round icon. Without it the icon sits on a quiet tile. */
  tone?: string;
  variant?: 'default' | 'destructive';
  /** Phone sheets have room for a larger icon. */
  size?: 'menu' | 'sheet';
}

const TILE_SIZE = { menu: 'size-7', sheet: 'size-9' } as const;

const QUIET_TILE = {
  default: 'bg-surface-hover [&>svg]:text-text-secondary!',
  destructive: 'bg-danger/10 [&>svg]:text-danger!',
} as const;

/** The inside of every action row, in menus and phone sheets alike: a round icon, what it is, what it does. */
export const MenuActionContent = ({ label, hint, icon: Icon, tone, variant = 'default', size = 'menu' }: MenuActionContentProps) => (
  <>
    {Icon && (
      <span className={cn('flex shrink-0 items-center justify-center rounded-full', TILE_SIZE[size], tone ? cn(tone, '[&>svg]:text-white!') : QUIET_TILE[variant])} aria-hidden>
        <Icon className="size-4" />
      </span>
    )}
    <span className="flex min-w-0 flex-1 flex-col text-left">
      <span className={cn('break-words font-display font-semibold', size === 'menu' ? 'text-sm' : 'text-base', variant === 'destructive' ? 'text-danger' : 'text-text')}>{label}</span>
      {hint && <span className="t-meta font-normal text-text-muted">{hint}</span>}
    </span>
  </>
);

export const MENU_ROW = 'px-2 py-1.5';

export const SHEET_ROW =
  'flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left outline-none transition-[background-color,scale] duration-150 ease-out active:scale-[0.985] active:bg-surface-hover pointer-fine:hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-50 [-webkit-tap-highlight-color:transparent]';
