import type { SlidingTabOption } from '../../../components';
import { markStateOf, type PointScorable } from '../pointsScore';

export type MarksShow = 'full' | 'cut';

/** The tabs that split an audit into the questions that got their marks and the ones that lost some. */
export const marksOptions = (items: readonly PointScorable[]): SlidingTabOption<MarksShow>[] => {
  const states = items.map(markStateOf);
  const full = states.filter((state) => state === 'full').length;
  const cut = states.filter((state) => state === 'cut').length;
  return [
    { value: 'full', label: `Got marks ${full}`, shortLabel: `Got ${full}` },
    { value: 'cut', label: `Marks cut ${cut}`, shortLabel: `Cut ${cut}` },
  ];
};

export const NO_MARKS_TEXT: Record<MarksShow, string> = {
  full: 'No question has its marks yet.',
  cut: 'No marks cut so far.',
};
