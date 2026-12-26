import { useState } from 'react';
import { Modal, SlidingTabs, type SlidingTabOption } from '../../../components';
import { cn } from '@/lib/utils';
import { ChecklistBuilder } from './builder/ChecklistBuilder';
import { ChecklistScoreBreakdown } from '../instance/ChecklistScoreBreakdown';
import { isPointsScored } from '../pointsScore';
import { smallInverseRateToneClass, smallRateToneClass, plural } from '../checklistDisplay';
import { longScheduleLabel } from './scheduleLabel';
import type { ChecklistDefinition } from '../../../api/checklistDefinitions';

type QuickTab = 'scores' | 'edit';

const TABS: SlidingTabOption<QuickTab>[] = [
  { value: 'scores', label: 'Scores' },
  { value: 'edit', label: 'Edit' },
];

interface ChecklistQuickViewProps {
  definition: ChecklistDefinition | null;
  initialTab?: QuickTab;
  onClose: () => void;
}

const StatTile = ({ label, tip, value, tone }: { label: string; tip: string; value: number | null; tone?: string }) => (
  <div title={tip} className="flex min-w-0 flex-col gap-1 rounded-xl border border-border/60 bg-surface px-3 py-3 text-center">
    <dd className={cn('order-1 t-stat font-display tabular-nums', value === null ? 'text-text-muted' : tone ?? 'text-text')}>
      {value === null ? 'None' : `${value}%`}
    </dd>
    <dt className="order-2 t-meta text-text-muted">{label}</dt>
  </div>
);

const ScoresPanel = ({ definition }: { definition: ChecklistDefinition }) => (
  <div className="flex min-w-0 flex-col gap-4">
    <dl aria-label="Scores" className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
      <StatTile label="Done now" tip="How much of the current run is done" value={definition.currentRate} tone={definition.currentRate === 100 ? 'text-success' : undefined} />
      <StatTile label="Done overall" tip="Across every run so far" value={definition.completionRate} tone={definition.completionRate === null ? undefined : smallRateToneClass(definition.completionRate)} />
      <StatTile label="Photos passed" tip="Photos that passed the check" value={definition.qualityRate} />
      <StatTile label="Flagged" tip="Answers that raised an issue" value={definition.issueRate} tone={definition.issueRate ? smallInverseRateToneClass(definition.issueRate) : undefined} />
    </dl>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 px-4 py-3">
      <p className="min-w-0 text-sm text-text-secondary">
        {longScheduleLabel(definition)} · {plural(definition.storeIds.length, 'store')} · {plural(definition.items.length, 'question')}
      </p>
      {!isPointsScored(definition) && <ChecklistScoreBreakdown definitionId={definition.id} title={definition.name} />}
    </div>
  </div>
);

const QuickViewModal = ({ definition, open, initialTab, onClose }: { definition: ChecklistDefinition; open: boolean; initialTab: QuickTab; onClose: () => void }) => {
  const [tab, setTab] = useState<QuickTab>(initialTab);
  // Once opened, the editor stays behind the Scores tab, so switching never drops what was typed.
  const [editing, setEditing] = useState(initialTab === 'edit');
  const [dirty, setDirty] = useState(false);
  const show = (next: QuickTab) => {
    setTab(next);
    if (next === 'edit') setEditing(true);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dirty={dirty}
      title={definition.name}
      description={`Scores and edit for ${definition.name}`}
      header={(
        <div className="flex min-h-9 items-center justify-between gap-3">
          <p aria-hidden="true" title={definition.name} className="line-clamp-2 min-w-0 t-section font-display font-bold leading-snug text-text">{definition.name}</p>
          <SlidingTabs<QuickTab> label="Checklist view" value={tab} options={TABS} onChange={show} size="sm" className="shrink-0 max-sm:hidden" />
        </div>
      )}
      size="3xl"
      contentClassName="h-[90dvh] sm:h-[min(90dvh,54rem)]"
      bodyClassName="gap-0 overflow-hidden p-0 sm:pb-0"
    >
      <div className="shrink-0 px-4 pt-3 sm:hidden">
        <SlidingTabs<QuickTab> label="Checklist view" value={tab} options={TABS} onChange={show} size="sm" fill />
      </div>
      {tab === 'scores' && (
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          <ScoresPanel definition={definition} />
        </div>
      )}
      {editing && (
        <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', tab !== 'edit' && 'hidden')}>
          <ChecklistBuilder definitionId={definition.id} onDone={onClose} embedded onDirtyChange={setDirty} />
        </div>
      )}
    </Modal>
  );
};

/** Keeps the last checklist while the popup slides away, and starts afresh each time it opens. */
export const ChecklistQuickView = ({ definition, initialTab = 'scores', onClose }: ChecklistQuickViewProps) => {
  const open = definition !== null;
  const [shown, setShown] = useState({ definition, open, turn: 0 });
  if (shown.open !== open || (definition && shown.definition !== definition)) {
    setShown({ definition: definition ?? shown.definition, open, turn: open && !shown.open ? shown.turn + 1 : shown.turn });
  }
  return shown.definition && <QuickViewModal key={shown.turn} definition={shown.definition} open={open} initialTab={initialTab} onClose={onClose} />;
};
