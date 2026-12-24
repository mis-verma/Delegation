import type { FormerPerson } from '../../../api/checklistInstances';

const DAY_MS = 86_400_000;

/** A person as the shared list tools need them. */
export type FormerPersonRow = FormerPerson & { name: string; isActive: true };

export const toRow = (person: FormerPerson): FormerPersonRow => ({
  ...person,
  name: `${person.firstName} ${person.lastName ?? ''}`.trim(),
  isActive: true,
});

export const leftAgo = (iso: string, now = Date.now()) => {
  const days = Math.max(0, Math.floor((now - Date.parse(iso)) / DAY_MS));
  if (days === 0) return 'Left today';
  if (days === 1) return 'Left yesterday';
  if (days < 14) return `Left ${days} days ago`;
  if (days < 60) return `Left ${Math.round(days / 7)} weeks ago`;
  if (days < 730) return `Left ${Math.round(days / 30)} months ago`;
  return `Left ${Math.round(days / 365)} years ago`;
};

export const filledText = ({ runsAssigned, runsWorked }: Pick<FormerPerson, 'runsAssigned' | 'runsWorked'>) =>
  runsAssigned === 0 ? 'No checklists' : `Filled ${runsWorked} of ${runsAssigned}`;
