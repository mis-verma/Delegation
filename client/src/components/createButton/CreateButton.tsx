import { ChevronDown, Plus, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '../button';
import { MENU_ROW, MenuActionContent } from '../dropdown/MenuActionContent';

export interface CreateMenuItem {
  key: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  tone?: string;
  onSelect: () => void;
}

export interface CreateButtonProps {
  label: string;
  onClick: () => void;
  menu?: readonly CreateMenuItem[];
  menuLabel?: string;
  onPreload?: () => void;
  className?: string;
}

const HEIGHT = 'h-9 pointer-coarse:h-11';

export const CreateButton = ({ label, onClick, menu, menuLabel = 'More ways to create', onPreload, className }: CreateButtonProps) => {
  const split = !!menu && menu.length > 0;
  return (
    <div className={cn('inline-flex shrink-0 items-stretch', className)}>
      <Button
        variant="primary"
        size="sm"
        onClick={onClick}
        onMouseEnter={onPreload}
        onFocus={onPreload}
        aria-label={label}
        className={cn('group gap-1.5 font-display font-semibold max-sm:w-11 max-sm:px-0', HEIGHT, split ? 'rounded-r-none' : 'sm:px-3.5')}
      >
        <Plus className="size-4 shrink-0 transition-transform duration-300 group-hover:rotate-90" strokeWidth={2.5} aria-hidden="true" />
        <span className="max-sm:sr-only">{label}</span>
      </Button>
      {split && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="primary"
              size="sm"
              aria-label={menuLabel}
              className={cn('group rounded-l-none border-l border-l-white/25 px-2 max-sm:w-9', HEIGHT)}
            >
              <ChevronDown className="size-4 transition-transform duration-150 ease-out group-data-[state=open]:rotate-180" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="w-72">
            {menu.map(({ key, label: itemLabel, hint, icon, tone, onSelect }) => (
              <DropdownMenuItem key={key} onClick={onSelect} className={MENU_ROW}>
                <MenuActionContent label={itemLabel} hint={hint} icon={icon} tone={tone} />
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
};
