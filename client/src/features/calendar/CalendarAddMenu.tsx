import type { ReactNode } from 'react';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { MENU_ROW, MenuActionContent } from '@/components/dropdown/MenuActionContent';
import { CALENDAR_CREATE_OPTIONS, CALENDAR_ITEM_DOT_CLASS, CALENDAR_ITEM_ICON, type CalendarCreateKind } from './calendarDisplay';

interface CalendarAddMenuProps {
  trigger: ReactNode;
  onPick: (kind: CalendarCreateKind) => void;
  align?: 'start' | 'center' | 'end';
}

export const CalendarAddMenu = ({ trigger, onPick, align = 'end' }: CalendarAddMenuProps) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
    <DropdownMenuContent align={align} sideOffset={8} className="w-72 max-w-[calc(100vw-2rem)]">
      {CALENDAR_CREATE_OPTIONS.map(({ kind, title, hint }) => (
        <DropdownMenuItem key={kind} onClick={() => onPick(kind)} className={MENU_ROW}>
          <MenuActionContent label={title} hint={hint} icon={CALENDAR_ITEM_ICON[kind]} tone={CALENDAR_ITEM_DOT_CLASS[kind]} />
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);
