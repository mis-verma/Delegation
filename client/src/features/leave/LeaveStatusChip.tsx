import type { LucideIcon } from 'lucide-react';
import { Ban, CalendarOff, Clock3, History, Hourglass } from 'lucide-react';
import { IconChip } from '../../components';
import type { LeaveEntry } from '../../api/leave';
import { daysBetween, plural, statusKeyOf, type StatusKey } from './leaveDisplay';

interface ChipLook {
  icon: LucideIcon;
  tone: string;
  label: (entry: LeaveEntry, today: string) => string;
}

const STARTS_IN = (entry: LeaveEntry, today: string) => {
  const diff = daysBetween(today, entry.startDate);
  return diff === 1 ? 'Starts tomorrow' : `Starts in ${diff} days`;
};

const CHIP_LOOK: Record<StatusKey, ChipLook> = {
  now: { icon: CalendarOff, tone: 'bg-priority-medium', label: () => 'On leave now' },
  coming: { icon: Clock3, tone: 'bg-coral-500', label: STARTS_IN },
  recent: { icon: History, tone: 'bg-solid-muted', label: (entry, today) => `Ended ${plural(daysBetween(entry.endDate, today), 'day', 'days')} ago` },
  pending: { icon: Hourglass, tone: 'bg-status-verify', label: () => 'Waiting for HOD' },
  final: { icon: Hourglass, tone: 'bg-status-verify', label: () => 'Waiting for HOD' },
  declined: { icon: Ban, tone: 'bg-alert', label: () => 'Declined' },
};

export const LeaveStatusChip = ({ entry, today, iconOnlyOnMobile }: { entry: LeaveEntry; today: string; iconOnlyOnMobile?: boolean }) => {
  const look = CHIP_LOOK[statusKeyOf(entry, today)];
  return <IconChip icon={look.icon} tone={look.tone} label={look.label(entry, today)} iconOnlyOnMobile={iconOnlyOnMobile} />;
};
