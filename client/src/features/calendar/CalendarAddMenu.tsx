import type { ReactNode } from 'react';
import { Dropdown } from '@/components/dropdown';
import { CALENDAR_CREATE_OPTIONS, CALENDAR_ITEM_DOT_CLASS, CALENDAR_ITEM_ICON, type CalendarCreateKind } from './calendarDisplay';

interface CalendarAddMenuProps {
  trigger: ReactNode;
  onPick: (kind: CalendarCreateKind) => void;
  align?: 'start' | 'center' | 'end';
}

export const CalendarAddMenu = ({ trigger, onPick, align = 'end' }: CalendarAddMenuProps) => (
  <Dropdown
    title="Add to the calendar"
    align={align}
    trigger={trigger}
    items={CALENDAR_CREATE_OPTIONS.map(({ kind, title, hint }) => ({
      label: title, hint, icon: CALENDAR_ITEM_ICON[kind], tone: CALENDAR_ITEM_DOT_CLASS[kind], onClick: () => onPick(kind),
    }))}
  />
);
