import { useMemo, useState, type ReactNode } from 'react';
import { CopyCheck, Download } from 'lucide-react';
import { Button, Modal } from '../../../../components';
import { useApplyExhibitionRosterMutation, useExhibitionSiblingsQuery, useStoresQuery } from '../../hook';
import { plural } from '../../checklistDisplay';
import { rosterFromPayload, rosterProblem, rosterToPayload, type ExhibitionDraft } from './exhibitionRange';
import { joinNames, rosterLabel, shareTargets, type ShareTarget } from './rosterShare';
import { TickRow } from './TickRow';

interface RosterShareProps {
  storeIds: string[];
  definitionId?: string;
  rows: ExhibitionDraft[];
  onUse: (rows: ExhibitionDraft[]) => void;
}

const NAMED_STORES = 2;

const ShareRow = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-surface-hover/40 p-3">
    <p className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
      <span className="t-card font-display font-bold text-text">{title}</span>
      <span className="t-meta text-text-secondary">{text}</span>
    </p>
    {children}
  </div>
);

interface SharePickerProps {
  open: boolean;
  onClose: () => void;
  where: string;
  dates: string;
  targets: ShareTarget[];
  picked: ReadonlySet<string>;
  onPick: (picked: ReadonlySet<string>) => void;
  onCopy: () => void;
  isCopying: boolean;
}

const SharePicker = ({ open, onClose, where, dates, targets, picked, onPick, onCopy, isCopying }: SharePickerProps) => {
  const allPicked = targets.length > 0 && picked.size === targets.length;
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    onPick(next);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Copy dates to other checklists"
      description={dates}
      footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={onCopy} disabled={picked.size === 0} isLoading={isCopying} className="tabular-nums">
            {picked.size === 0 ? 'Copy dates' : `Copy to ${plural(picked.size, 'checklist')}`}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-text-secondary">
          Only the checklists you tick change, and only their exhibition dates. They change right away, today’s runs included. The checklist you are editing still needs its own Save.
        </p>
        <div role="group" aria-label={`Other checklists at ${where}`} className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">
          {targets.length > 1 && (
            <TickRow
              checked={allPicked}
              mixed={picked.size > 0 && !allPicked}
              onChange={() => onPick(new Set(allPicked ? [] : targets.map((t) => t.id)))}
              className="bg-surface-hover/50"
            >
              <span className="min-w-0 flex-1 t-card font-display font-bold text-text">All at {where}</span>
              <span className="t-meta tabular-nums text-text-muted">{picked.size} of {targets.length}</span>
            </TickRow>
          )}
          {targets.map((target) => (
            <TickRow key={target.id} checked={picked.has(target.id)} onChange={() => toggle(target.id)}>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-medium leading-snug text-text">{target.name}</span>
                <span className="t-meta text-text-muted">{target.notes.join('. ')}.</span>
              </span>
            </TickRow>
          ))}
        </div>
      </div>
    </Modal>
  );
};

/** Exhibition dates shared between the checklists of the same stores: take theirs, or copy these to the ones you pick. */
export const RosterShare = ({ storeIds, definitionId, rows, onUse }: RosterShareProps) => {
  const { data } = useExhibitionSiblingsQuery(storeIds, definitionId, true);
  const { data: stores } = useStoresQuery();
  const apply = useApplyExhibitionRosterMutation();
  const [choosing, setChoosing] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());

  const storeNames = useMemo(() => new Map((stores ?? []).map((s) => [s.id, s.name])), [stores]);
  const siblings = data?.definitions;
  const targets = useMemo(
    () => (siblings && rows.length > 0 ? shareTargets(rows, siblings, storeIds, (id) => storeNames.get(id) ?? 'another store') : []),
    [siblings, rows, storeIds, storeNames],
  );

  if (!data) return null;
  const known = storeIds.map((id) => storeNames.get(id)).filter((name): name is string => !!name);
  const where = known.length > 0 && storeIds.length <= NAMED_STORES ? joinNames(known) : 'these stores';

  if (rows.length === 0) {
    const theirs = rosterFromPayload(data.roster);
    if (theirs.length === 0) return null;
    return (
      <ShareRow title={`Exhibition dates already set at ${where}`} text={rosterLabel(theirs)}>
        <Button variant="outline" size="sm" onClick={() => onUse(theirs)}>
          <Download size={16} aria-hidden="true" />
          Use these dates
        </Button>
      </ShareRow>
    );
  }

  if (targets.length === 0 || rosterProblem(rows)) return null;

  const openPicker = () => {
    setPicked(new Set(targets.filter((t) => t.suggested).map((t) => t.id)));
    setChoosing(true);
  };
  const copy = () => {
    apply.mutate(
      { storeIds, excludeId: definitionId, definitionIds: targets.filter((t) => picked.has(t.id)).map((t) => t.id), exhibitionRanges: rosterToPayload(rows) },
      { onSuccess: () => setChoosing(false) },
    );
  };

  return (
    <>
      <ShareRow
        title={`Use these dates in other ${where} checklists?`}
        text={`${plural(targets.length, 'checklist')} there ${targets.length === 1 ? 'does' : 'do'} not have them. Nothing changes until you pick which.`}
      >
        <Button variant="outline" size="sm" onClick={openPicker}>
          <CopyCheck size={16} aria-hidden="true" />
          Pick checklists
        </Button>
      </ShareRow>
      <SharePicker
        open={choosing}
        onClose={() => setChoosing(false)}
        where={where}
        dates={rosterLabel(rows)}
        targets={targets}
        picked={picked}
        onPick={setPicked}
        onCopy={copy}
        isCopying={apply.isPending}
      />
    </>
  );
};
