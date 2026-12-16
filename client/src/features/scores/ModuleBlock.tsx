import type { ReactNode } from 'react';
import type { ExplorerBlock } from '../../api/scores';
import { MODULE_LABEL, type ScoreModule } from '../../lib/scoreLabels';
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
}

/** One module's card: title, figures and counts. Shared by the totals card, the row dialog and the mobile totals, so the same metric looks the same everywhere on Scores. */
export const ModuleBlock = ({ module, block, headerRight, counts, footer }: ModuleBlockProps) => (
  <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-border/60 p-3">
    <div className="flex items-baseline justify-between gap-2">
      <h3 className="flex items-center gap-1 t-card font-display font-bold text-text">
        {MODULE_LABEL[module]}
        {block.due > 0 && <ModuleHowCalculated module={module} />}
      </h3>
      {headerRight}
    </div>
    {block.due === 0 ? (
      <p className="t-meta text-text-muted">Nothing due in this period</p>
    ) : (
      <>
        <ModuleFigures module={module} completion={block.completion} compliance={block.compliance} onTime={block.onTimeOfFinishedPct} />
        {counts}
        {footer}
      </>
    )}
  </div>
);
