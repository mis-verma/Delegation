import { Bell, Clock, Construction, KeyRound, Radio, type LucideIcon } from 'lucide-react';
import type { StatTileItem } from '../../../components';
import type { SectionKey } from './schema';

interface SavedFlags {
  maintenanceMode: boolean;
  requireAdminLoginCode: boolean;
  notifyChecklistOverdueReminders: boolean;
  notifyTaskDeadlineReminders: boolean;
}

const switchTile = (key: string, label: string, short: string, icon: LucideIcon, on: boolean, onSelect: () => void): StatTileItem => ({
  key, label, short, icon, onSelect, tone: on ? 'success' : 'quiet', value: on ? 'On' : 'Off',
});

/** Saved settings at a glance. Each tile opens the section that changes it. */
export const statusTiles = (settings: SavedFlags | undefined, isAdmin: boolean, open: (section: SectionKey) => void): StatTileItem[] => {
  const paused = !!settings?.maintenanceMode;
  const app: StatTileItem = {
    key: 'app', label: 'App', icon: paused ? Construction : Radio, tone: paused ? 'danger' : 'success', value: paused ? 'Paused' : 'Live', alert: paused, onSelect: () => open('system'),
  };
  return [
    ...(isAdmin ? [app, switchTile('code', 'Admin email code', 'Code', KeyRound, !!settings?.requireAdminLoginCode, () => open('security'))] : []),
    switchTile('checklist', 'Checklist reminders', 'Checklists', Bell, !!settings?.notifyChecklistOverdueReminders, () => open('notifications')),
    switchTile('delegation', 'Delegation reminders', 'Delegations', Clock, !!settings?.notifyTaskDeadlineReminders, () => open('notifications')),
  ];
};
