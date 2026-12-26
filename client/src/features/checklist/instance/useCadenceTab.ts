import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import type { SlidingTabOption } from '../../../components';
import type { ChecklistCadence } from '../../../api/checklistInstances';

export type CadenceTab = 'ALL' | ChecklistCadence;

export const CADENCE_PARAM = 'cadence';
export const CADENCE_TABS: readonly SlidingTabOption<CadenceTab>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'DAILY', label: 'Daily', shortLabel: 'Day' },
  { value: 'WEEKLY', label: 'Weekly', shortLabel: 'Week' },
  { value: 'MONTHLY', label: 'Monthly', shortLabel: 'Month' },
  { value: 'QUARTERLY', label: 'Quarterly', shortLabel: 'Qtr' },
  { value: 'YEARLY', label: 'Yearly', shortLabel: 'Year' },
];
export const isCadenceTab = (value: string | null): value is CadenceTab => CADENCE_TABS.some((t) => t.value === value);

/** "yearly", for a sentence about the tab. */
export const cadenceWord = (cadence: ChecklistCadence): string => cadence.toLowerCase();

/** The cadence tab, kept in the URL so it survives a refresh and moving between My own and My team. */
export const useCadenceTab = (onChange?: () => void): [CadenceTab, ChecklistCadence | undefined, (next: CadenceTab) => void] => {
  const [params, setParams] = useSearchParams();
  const raw = params.get(CADENCE_PARAM);
  const tab: CadenceTab = isCadenceTab(raw) ? raw : 'ALL';
  const setTab = useCallback((next: CadenceTab) => {
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      if (next === 'ALL') out.delete(CADENCE_PARAM);
      else out.set(CADENCE_PARAM, next);
      return out;
    }, { replace: true });
    onChange?.();
  }, [setParams, onChange]);
  return [tab, tab === 'ALL' ? undefined : tab, setTab];
};
