import { useQueryClient } from '@tanstack/react-query';
import type { ExplorerResponse, ExplorerRow } from '../../../api/scores';
import { onlyModule, sectionOf, type ScoreReport } from '../../scores/scoreExport';
import { scoreExplorerQuery } from '../../scores/useScoreExplorer';
import { MODULES_FOR, type BiModule } from './biDashboardData';
import type { BiScope, DayWindow } from './useBiDashboard';

interface ScoreReportInput {
  win: DayWindow | null;
  scope: BiScope;
  module: BiModule;
  total: ExplorerRow | undefined;
  /** The lists on the page, in the order the report shows them. */
  lists: readonly (ExplorerResponse | undefined)[];
}

/** Builds the page's report on demand. The checklists are not on the page, so they load only when someone asks for the file. */
export const useScoreReport = ({ win, scope, module, total, lists }: ScoreReportInput) => {
  const queryClient = useQueryClient();
  return async (): Promise<ScoreReport | undefined> => {
    if (!win || !total) return undefined;
    const only = module === 'all' ? undefined : module;
    const { storeId, departmentId, personId } = scope;
    const checklists = !only || only === 'checklist'
      ? await queryClient.fetchQuery(scoreExplorerQuery({
          from: win.from,
          to: win.to,
          view: 'checklist',
          ...(personId ? { parentId: personId } : { storeId: storeId || undefined, departmentId: departmentId || undefined }),
        }))
      : undefined;
    return {
      total: only ? onlyModule(total, only) : total,
      modules: MODULES_FOR[module],
      sections: [...lists, checklists].filter((data) => data !== undefined).map((data) => sectionOf(data, only)),
    };
  };
};
