import type { ExhibitionSibling } from '../../../../api/checklistDefinitions';
import { formatRangeDays, rosterEnvelope, rosterFromPayload, rosterToPayload, type ExhibitionDraft } from './exhibitionRange';

export interface ShareTarget {
  id: string;
  name: string;
  /** What it runs on today, and what copying the dates would change for it. */
  notes: string[];
  /** It already follows exhibitions, so new dates are likely wanted there too. */
  suggested: boolean;
}

const rosterKey = (rows: readonly ExhibitionDraft[]) => JSON.stringify(rosterToPayload(rows));

/** "Rohru, 20-27 Dec" for one exhibition, "3 exhibitions, 2-28 Dec" for more. */
export const rosterLabel = (rows: readonly ExhibitionDraft[]): string => {
  const span = rosterEnvelope(rows);
  const what = rows.length === 1 ? rows[0].location.trim() || '1 exhibition' : `${rows.length} exhibitions`;
  return [what, span && formatRangeDays(span.start, span.end)].filter(Boolean).join(', ');
};

export const joinNames = (names: readonly string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** The other checklists these dates could be copied to. Ones that already have the same dates are left out. */
export const shareTargets = (
  rows: readonly ExhibitionDraft[],
  siblings: readonly ExhibitionSibling[],
  storeIds: readonly string[],
  storeName: (id: string) => string,
): ShareTarget[] => {
  const mine = rosterKey(rows);
  return siblings
    .map((sibling) => ({ sibling, theirs: rosterFromPayload(sibling.exhibitionRanges) }))
    .filter(({ theirs }) => rosterKey(theirs) !== mine)
    .map(({ sibling, theirs }) => {
      const elsewhere = sibling.storeIds.filter((id) => !storeIds.includes(id)).map(storeName);
      return {
        id: sibling.id,
        name: sibling.name,
        suggested: theirs.length > 0,
        notes: [
          theirs.length > 0 ? `Now: ${rosterLabel(theirs)}` : 'Not on exhibition dates now. It would run only on these dates',
          elsewhere.length > 0 && `Changes at ${joinNames(elsewhere)} too`,
          !sibling.isActive && 'Switched off',
        ].filter((note): note is string => !!note),
      };
    })
    .sort((a, b) => Number(b.suggested) - Number(a.suggested) || a.name.localeCompare(b.name));
};
