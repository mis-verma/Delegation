import { Fragment, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import { MENU_ROW, MenuActionContent, SHEET_ROW, type MenuActionContentProps } from './MenuActionContent';
import { PickerShell } from '../dateTime/PickerShell';
import { PICKER_SHEET_QUERY } from '../dateTime/calendarCore';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { haptic } from '../../lib/haptics';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '../ui/dropdown-menu';

export interface DropdownAction extends Pick<MenuActionContentProps, 'hint' | 'icon' | 'tone' | 'variant'> {
  label: string;
  to?: string;
  onClick?: () => void;
  separatorBefore?: boolean;
  disabled?: boolean;
  /** Heads the rows from this one on. */
  heading?: string;
}

interface DropdownProps {
  trigger: ReactNode;
  items: DropdownAction[];
  align?: 'start' | 'center' | 'end';
  title?: string;
}

const ActionContent = ({ item: { label, hint, icon, tone, variant }, size }: { item: DropdownAction; size: MenuActionContentProps['size'] }) => (
  <MenuActionContent label={label} hint={hint} icon={icon} tone={tone} variant={variant} size={size} />
);

const SheetRow = ({ item, onDone }: { item: DropdownAction; onDone: () => void }) => {
  const rowClass = cn(SHEET_ROW, item.variant === 'destructive' && 'active:bg-danger/10');
  const run = () => {
    haptic('tap');
    onDone();
    item.onClick?.();
  };
  const content = <ActionContent item={item} size="sheet" />;
  return item.to
    ? <NavLink to={item.to} onClick={run} className={rowClass}>{content}</NavLink>
    : <button type="button" onClick={run} disabled={item.disabled} className={rowClass}>{content}</button>;
};

/** A short list of actions: a menu beside its button, or a bottom sheet on phones. */
export const Dropdown = ({ trigger, items, align = 'end', title = 'Actions' }: DropdownProps) => {
  const asSheet = useMediaQuery(PICKER_SHEET_QUERY);
  const [open, setOpen] = useState(false);

  if (asSheet) {
    return (
      <PickerShell bare open={open} onOpenChange={setOpen} trigger={trigger} title={title}>
        <ul className="flex flex-col gap-0.5">
          {items.map((item, index) => (
            <li key={`${item.label}-${index}`} className={cn(item.separatorBefore && 'mt-1.5 border-t border-border/60 pt-1.5')}>
              {item.heading && <p className={cn('px-2 pb-1 t-meta font-display font-semibold text-text-muted', index > 0 && 'pt-1.5')}>{item.heading}</p>}
              <SheetRow item={item} onDone={() => setOpen(false)} />
            </li>
          ))}
        </ul>
      </PickerShell>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild className="focus:outline-none">{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align={align} className={items.some((item) => item.hint) ? 'w-72' : 'w-56'}>
        {items.map((item, index) => {
          const content = <ActionContent item={item} size="menu" />;
          return (
            <Fragment key={`${item.label}-${index}`}>
              {item.separatorBefore && <DropdownMenuSeparator className="bg-border/60" />}
              {item.heading && <DropdownMenuLabel className="px-2 pb-1 t-meta font-display font-semibold text-text-muted">{item.heading}</DropdownMenuLabel>}
              <DropdownMenuItem disabled={item.disabled} asChild={!!item.to} onClick={item.onClick} variant={item.variant} className={MENU_ROW}>
                {item.to ? <NavLink to={item.to}>{content}</NavLink> : content}
              </DropdownMenuItem>
            </Fragment>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
