import type { LucideIcon } from 'lucide-react';
import { StateChip } from '../stateChip';
import { Pencil, Copy, Trash2, MoreVertical } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Loader } from '../loaders/Loader';
import { Switch } from '../switch';
import { Dropdown, type DropdownAction } from '../dropdown';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const ENTITY_CARD_CLASS =
  'group relative flex flex-col justify-between p-4 sm:p-5 bg-surface rounded-2xl border border-border/40 dark:border-t-white/10 transition-colors duration-150 hover:border-border-hover';

export const PANEL_CLASS = 'bg-surface rounded-2xl border border-border/40 dark:border-t-white/10';

interface EntityIconTileProps {
  icon: LucideIcon;
  tone?: 'primary' | 'coral';
  className?: string;
  iconClassName?: string;
}

export const EntityIconTile = ({ icon: Icon, tone = 'primary', className, iconClassName = 'size-5' }: EntityIconTileProps) => (
  <div
    className={cn(
      'flex items-center justify-center size-10 rounded-xl shrink-0 text-white transition-all duration-300 group-hover:scale-105',
      tone === 'coral'
        ? 'bg-coral-400 border border-coral-700/20 dark:from-coral-500 dark:to-coral-700'
        : 'bg-primary-800 border border-primary-800/20 dark:from-primary-600 dark:to-primary-900',
      className
    )}
  >
    <Icon className={iconClassName} strokeWidth={2.25} />
  </div>
);

interface StatusPillProps {
  active: boolean;
  isUpdating: boolean;
  onToggle: () => void;
  ariaLabel: string;
  inactiveLabel?: string;
}

export const StatusPill = ({ active, isUpdating, onToggle, ariaLabel, inactiveLabel = 'Inactive' }: StatusPillProps) => (
  <label className="flex items-center gap-2 min-h-11 sm:min-h-9 pointer-coarse:min-h-11 shrink-0 cursor-pointer">
    {/* Phones: the switch alone shows the state; the word chip is a second copy of it. */}
    <StateChip active={active} label={active ? 'Active' : inactiveLabel} className="max-sm:hidden" />
    {isUpdating ? (
      <span className="flex h-6 w-11 items-center justify-center">
        <Loader size="sm" variant="slate" className="size-4" />
      </span>
    ) : (
      <Switch checked={active} onChange={() => onToggle()} />
    )}
    <span className="sr-only">{ariaLabel}</span>
  </label>
);

export type EntityStatusFilterValue = 'all' | 'active' | 'inactive';

interface EntityCardActionsProps {
  onEdit: () => void;
  onDelete?: () => void;
  isDeleting: boolean;
  editLabel: string;
  deleteLabel?: string;
  onDuplicate?: () => void;
  duplicateLabel?: string;
  extraItems?: DropdownAction[];
}

interface CardMenuProps {
  /** Names the thing the menu acts on, for screen readers and the phone sheet. */
  name: string;
  items: DropdownAction[];
  busy?: boolean;
  disabled?: boolean;
}

/** The three-dot menu of a card or row. */
export const CardMenu = ({ name, items, busy = false, disabled = false }: CardMenuProps) => (
  <Dropdown
    align="end"
    items={items}
    trigger={
      <button
        type="button"
        disabled={busy || disabled}
        aria-label={`More actions: ${name}`}
        className="flex items-center justify-center size-11 sm:size-9 pointer-coarse:size-11 shrink-0 rounded-lg text-text-muted hover:text-text hover:bg-surface-hover transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {busy ? <Loader size="sm" variant="rose" className="size-4" /> : <MoreVertical className="size-4" aria-hidden />}
      </button>
    }
  />
);

export const EntityCardActions = ({ onEdit, onDelete, isDeleting, editLabel, deleteLabel, onDuplicate, duplicateLabel, extraItems = [] }: EntityCardActionsProps) => (
  <CardMenu
    name={editLabel}
    busy={isDeleting}
    items={[
      { label: editLabel, icon: Pencil, onClick: onEdit },
      ...(onDuplicate ? [{ label: duplicateLabel ?? 'Duplicate', icon: Copy, onClick: onDuplicate }] : []),
      ...extraItems,
      ...(onDelete ? [{ label: deleteLabel ?? 'Delete', icon: Trash2, variant: 'destructive' as const, separatorBefore: true, onClick: onDelete }] : []),
    ]}
  />
);
