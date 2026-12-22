export interface StatusPhoneItem<K extends string> {
  key: K;
  label: string;
  /** Colour of the number, given its count. */
  tone: (count: number) => string;
  labelTone?: string;
  /** A figure to read among filter tiles: it does not press. */
  fixed?: boolean;
}

export const plainTone = () => 'text-text';
export const doneTone = () => 'text-success';
export const alertTone = (count: number) => (count > 0 ? 'text-danger' : 'text-text');

export type WorkFilterKey = 'pending' | 'completed' | 'due' | 'delayed';

/** The phone strip Delegation, Tickets and To-Do share, in the same order as their cards from 640px up. */
export const workPhoneItems = (dueLabel = 'On time'): readonly StatusPhoneItem<WorkFilterKey>[] => [
  { key: 'pending', label: 'Pending', tone: plainTone },
  { key: 'completed', label: 'Done', tone: doneTone, labelTone: 'text-success' },
  { key: 'due', label: dueLabel, tone: plainTone },
  { key: 'delayed', label: 'Delayed', tone: alertTone },
];
