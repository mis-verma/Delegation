import { alertTone, doneTone, plainTone, type StatusPhoneItem } from '../../dashboard/statusPhoneItems';
import type { MyChecklistsQuickFilterKey } from './MyChecklistsQuickStats';

/** The same four figures as the cards, in Delegation's one-row phone strip. Shared with the Overall / My team list. */
export const CHECKLIST_PHONE_ITEMS: readonly StatusPhoneItem<MyChecklistsQuickFilterKey>[] = [
  { key: 'pending', label: 'Not done', tone: plainTone },
  { key: 'completed', label: 'Done', tone: doneTone, labelTone: 'text-success' },
  { key: 'due', label: 'In time', tone: plainTone },
  { key: 'overdue', label: 'Missed', tone: alertTone },
];
