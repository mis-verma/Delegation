import { ListChecks } from 'lucide-react';
import { InlineError } from '../../../components';
import type { ChecklistInstance, WeeklyCell, WeeklyReport } from '../../../api/checklistInstances';
import { splitRunTitle } from '../../checklist/checklistDisplay';
import { STATE } from '../../checklist/instance/fillMatrixState';
import { useStoresQuery } from '../../checklist/hook';
import { fullDayOf } from '../attentionDisplay';
import { useNow } from '../useAttention';
import { DayPopupShell } from './DayPopupShell';
import { DayRunCard } from './DayRunCard';
import { DayRunRow } from './DayRunRow';
import type { DayPopupPlace } from './useDayPopup';
import { DayRunsSkeleton } from './DayRunsSkeleton';
import { runFactsOf, runsByNeed } from './dayRuns';
import { useDayRuns } from './useDayRuns';

interface ChecklistDayPopupProps {
  place: DayPopupPlace;
  row: WeeklyReport['rows'][number];
  cell: WeeklyCell;
  today: string;
  /** The runs this cell counts, so a department filter holds in the popup too. */
  runIds?: ReadonlySet<string>;
  /** The days the arrows go to. Left out at either end. */
  prevDay?: string;
  nextDay?: string;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
}

export const ChecklistDayPopup = ({ place, row, cell, today, runIds, prevDay, nextDay, onPrev, onNext, onClose }: ChecklistDayPopupProps) => {
  const now = useNow();
  const stores = useStoresQuery();
  const storeNameOf = (id: string) => stores.data?.find((s) => s.id === id)?.name ?? row.storeName;
  const nameOf = (run: ChecklistInstance) => splitRunTitle(run.title).place ?? storeNameOf(run.storeId);
  const runs = useDayRuns({ definitionId: row.definitionId }, cell.date, [prevDay, nextDay]);
  // A person's own row shows that person's copy only; the checklist's row shows everyone's.
  const inCell = (id: string) => (cell.runId ? id === cell.runId : !runIds?.size || runIds.has(id));
  const list = runsByNeed((runs.data ?? []).filter((r) => inCell(r.id)));
  const only = list.length === 1 ? list[0] : undefined;
  const filled = list.filter((r) => runFactsOf(r, now).filled).length;

  return (
    <DayPopupShell
      place={place}
      title={row.name}
      subtitle={`${cell.date === today ? 'Today' : fullDayOf(cell.date)} · ${list.length > 1 ? `${filled} of ${list.length} filled` : STATE[cell.state].label}`}
      lead={<span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white" aria-hidden="true"><ListChecks size={16} /></span>}
      onPrev={onPrev}
      onNext={onNext}
      onClose={onClose}
    >
      {runs.isPending ? (
        <DayRunsSkeleton />
      ) : runs.isError ? (
        <InlineError message="Couldn't load the answers." onRetry={() => void runs.refetch()} />
      ) : only ? (
        <DayRunCard key={only.id} run={only} title={nameOf(only)} now={now} collapsible={false} defaultOpen />
      ) : list.length === 0 ? (
        <p className="t-meta font-medium text-text-muted">No checklist was saved for this day.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">
          {list.map((run) => <DayRunRow key={run.id} run={run} name={nameOf(run)} now={now} />)}
        </ul>
      )}
    </DayPopupShell>
  );
};
