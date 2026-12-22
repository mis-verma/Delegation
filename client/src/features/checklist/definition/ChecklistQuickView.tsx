import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../../components/ui/dialog';
import { SlidingTabs, type SlidingTabOption } from '../../../components';
import { cn } from '@/lib/utils';
import { ChecklistBuilder } from './builder/ChecklistBuilder';
import { ChecklistScoreBreakdown } from '../instance/ChecklistScoreBreakdown';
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
      <ChecklistScoreBreakdown definitionId={definition.id} title={definition.name} />
    </div>
  </div>
);

const QuickBody = ({ definition, initialTab, onClose }: { definition: ChecklistDefinition; initialTab: QuickTab; onClose: () => void }) => {
  const [tab, setTab] = useState<QuickTab>(initialTab);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-none flex-wrap items-center gap-3 border-b border-border/60 px-4 py-3 sm:px-5 sm:pr-16">
        <div className="min-w-0 flex-1 max-sm:pr-10">
          <DialogTitle className="line-clamp-2 t-section font-display font-bold leading-snug text-text" title={definition.name}>
            {definition.name}
          </DialogTitle>
          <DialogDescription className="sr-only">Scores and edit for {definition.name}</DialogDescription>
        </div>
        <SlidingTabs<QuickTab> label="Checklist view" value={tab} options={TABS} onChange={setTab} size="sm" fill="phone" />
      </div>
      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
        {tab === 'scores' ? (
          <div className="p-4 sm:p-5">
            <ScoresPanel definition={definition} />
          </div>
        ) : (
          <ChecklistBuilder definitionId={definition.id} onDone={onClose} embedded />
        )}
      </div>
    </div>
  );
};

export const ChecklistQuickView = ({ definition, initialTab = 'scores', onClose }: ChecklistQuickViewProps) => (
  <Dialog open={definition !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="flex h-[92dvh] w-full min-w-0 sm:w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:p-0 sm:h-[min(90dvh,54rem)] sm:max-w-5xl">
      {definition && <QuickBody key={definition.id} definition={definition} initialTab={initialTab} onClose={onClose} />}
    </DialogContent>
  </Dialog>
);
