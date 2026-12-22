import { CopyCheck, Download } from 'lucide-react';
import { Button } from '../../../../components';
import { useConfirm } from '@/components/confirmDialog';
import { useApplyExhibitionRosterMutation, useExhibitionSiblingsQuery } from '../../hook';
import { rosterFromPayload, rosterProblem, rosterToPayload, rosterSentence, type ExhibitionDraft } from './exhibitionRange';

interface RosterShareProps {
  storeIds: string[];
  definitionId?: string;
  rows: ExhibitionDraft[];
  activeWeekdays: number[];
  onUse: (rows: ExhibitionDraft[]) => void;
}

const SHOWN_NAMES = 2;

export const RosterShare = ({ storeIds, definitionId, rows, activeWeekdays, onUse }: RosterShareProps) => {
  const confirm = useConfirm();
  const { data } = useExhibitionSiblingsQuery(storeIds, definitionId, true);
  const apply = useApplyExhibitionRosterMutation();
  if (!data || data.definitions.length === 0) return null;

  const others = data.definitions;
  const names = others.slice(0, SHOWN_NAMES).map((d) => d.name).join(', ') + (others.length > SHOWN_NAMES ? ` and ${others.length - SHOWN_NAMES} more` : '');
  const mine = rows.length > 0;
  const problem = mine ? rosterProblem(rows) : null;
  const theirs = rosterFromPayload(data.roster);
  const same = mine && JSON.stringify(rosterToPayload(rows)) === JSON.stringify(rosterToPayload(theirs)) && others.every((d) => d.hasRoster);

  const push = async () => {
    const ok = await confirm({
      title: `Use this roster for ${others.length} other ${others.length === 1 ? 'checklist' : 'checklists'}?`,
      description: `${names}. Their old exhibition dates are replaced. Questions, people and reviewers stay as they are, and today's runs are updated.`,
      confirmLabel: 'Apply to all',
      cancelLabel: 'Cancel',
    });
    if (!ok) return;
    apply.mutate({ storeIds, excludeId: definitionId, exhibitionRanges: rosterToPayload(rows) });
  };

  if (!mine) {
    if (!theirs.length) return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-surface-hover/40 p-3">
        <p className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
          <span className="t-card font-display font-bold text-text">Same as your other checklists</span>
          <span className="t-meta text-text-secondary">{names} already run {rosterSentence(theirs, activeWeekdays)}.</span>
        </p>
        <Button size="sm" onClick={() => onUse(theirs)}>
          <Download size={16} aria-hidden="true" />
          Use the same roster
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-surface-hover/40 p-3">
      <p className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
        <span className="t-card font-display font-bold text-text">{others.length} other {others.length === 1 ? 'checklist runs' : 'checklists run'} on these stores</span>
        <span className="t-meta text-text-secondary">{names}. Apply these dates to them too?</span>
      </p>
      <Button variant="outline" size="sm" disabled={!!problem || apply.isPending || same} onClick={() => void push()} title={problem ?? undefined}>
        <CopyCheck size={16} aria-hidden="true" />
        {same ? 'All use this roster' : apply.isPending ? 'Applying' : 'Apply to all'}
      </Button>
    </div>
  );
};
