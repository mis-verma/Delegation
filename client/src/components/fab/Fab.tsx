import { createPortal } from 'react-dom';
import { Plus, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { haptic } from '../../lib/haptics';
import { useHideOnScroll } from '../../lib/useHideOnScroll';
import { Dropdown } from '../dropdown/Dropdown';

export interface FabAction {
  key: string;
  label: string;
  icon: LucideIcon;
  /** Solid fill for its round icon. */
  tone?: string;
  onClick: () => void;
  description?: string;
  disabled?: boolean;
}

export interface FabProps {
  actions: FabAction[];
  icon?: LucideIcon;
  sheetTitle?: string;
  'aria-label'?: string;
  raised?: boolean;
  /** Show it on desktop too, where the actions open as a menu above the button. */
  allScreens?: boolean;
}

/** One round button for a page's main action. With more than one, a tap opens them as a menu. */
export const Fab = ({ actions, icon, sheetTitle = 'Create', 'aria-label': ariaLabel, raised = false, allScreens = false }: FabProps) => {
  const hidden = useHideOnScroll();
  const primary = actions.at(0);
  const hasMore = actions.length > 1;
  const MainIcon = icon ?? primary?.icon ?? Plus;

  const button = (
    <button
      type="button"
      onClick={() => {
        haptic('tap');
        if (!hasMore) primary?.onClick();
      }}
      disabled={!hasMore && primary?.disabled}
      aria-label={ariaLabel ?? (hasMore ? sheetTitle : primary?.label)}
      className={cn(
        'flex items-center justify-center size-14 rounded-full bg-primary-800 text-white cursor-pointer transition-[background-color,transform] duration-150 ease-out',
        'ring-4 ring-background pointer-fine:hover:bg-primary-700 active:scale-95 focus-visible:outline-none focus-visible:ring-primary-500/40',
        'disabled:opacity-50 disabled:cursor-not-allowed [-webkit-tap-highlight-color:transparent]',
      )}
    >
      <MainIcon className="size-6" strokeWidth={2.5} />
    </button>
  );

  return createPortal(
    <div
      className={cn(
        'app-bottom-chrome app-fab fixed right-4 sm:right-6 z-40 transition-transform duration-200 ease-out motion-reduce:transition-none',
        raised ? 'bottom-[calc(13rem+env(safe-area-inset-bottom))]' : 'bottom-[calc(6.25rem+env(safe-area-inset-bottom))]',
        allScreens ? 'md:bottom-6 md:translate-y-0' : 'md:hidden',
        hidden ? 'max-md:translate-y-[calc(100%+8rem)]' : 'translate-y-0',
      )}
    >
      {hasMore ? (
        <Dropdown
          title={sheetTitle}
          trigger={button}
          items={actions.map(({ label, description, icon: rowIcon, tone = 'bg-primary-600', onClick, disabled }) => ({ label, hint: description, icon: rowIcon, tone, onClick, disabled }))}
        />
      ) : button}
    </div>,
    document.body,
  );
};
