import type { ReactNode } from 'react';
import type { ExplorerBlock } from '../../api/scores';
import { MODULE_LABEL, type ScoreModule } from '../../lib/scoreLabels';
import { MODULE_COLOR } from '../admin/biDashboard/biDashboardData';
import { ModuleHowCalculated } from './HowCalculated';
import { ModuleFigures } from './ModuleFigures';

interface ModuleBlockProps {
  module: ScoreModule;
  block: ExplorerBlock;
  /** Due chip, a score readout, or whatever else the caller wants on the header's right side. */
  headerRight?: ReactNode;
  /** <CountsLine .../>, with whichever fields the caller wants shown. */
  counts: ReactNode;
  /** Drill links or other content under the counts. */
  footer?: ReactNode;
  /** No outline, for a block that already sits inside a panel. */
  bare?: boolean;
}

/** One module's card: title, figures and counts. Shared by the totals card, the row dialog and the mobile totals, so the same metric looks the same everywhere on Scores. */
export const ModuleBlock = ({ module, block, headerRight, counts, footer, bare = false }: ModuleBlockProps) => (
  <div className={bare ? 'flex min-w-0 flex-col gap-3' : 'flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-surface p-3 sm:p-4'}>
    <div className="flex items-baseline justify-between gap-2">
      <h3 className="flex items-center gap-1.5 t-card font-display font-bold text-text">
        <span className="size-2 shrink-0 rounded-full" style={{ background: MODULE_COLOR[module] }} aria-hidden="true" />
        {MODULE_LABEL[module]}
        {block.due > 0 && <ModuleHowCalculated module={module} />}
      </h3>
      {headerRight}
    </div>
    {block.due === 0 ? (
      <p className="t-meta text-text-muted">Nothing due in this period</p>
    ) : (
      <>
        <ModuleFigures completion={block.completion} compliance={block.compliance} onTime={block.onTimeOfFinishedPct} />
        {counts}
        {footer}
      </>
    )}
  </div>
);
