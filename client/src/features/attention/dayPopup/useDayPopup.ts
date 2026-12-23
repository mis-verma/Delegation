import { useCallback, useState, type RefObject } from 'react';
import { findDayCell } from './dayCell';

type Selection = {
  row: string;
  date: string;
  /** The cell that was pressed. The popup stays beside it while the arrows walk through the days, so they never slide out from under the pointer. */
  anchor: HTMLElement;
  /** The cell being shown now. Focus goes back to it. */
  cell: HTMLElement;
  open: boolean;
};

/** Which cell of a grid is open. The last one is kept after closing, so the popup keeps its content while it fades out. */
export const useDayPopup = (gridRef: RefObject<HTMLElement | null>) => {
  const [selection, setSelection] = useState<Selection | null>(null);
  const open = useCallback((row: string, date: string, el: HTMLElement) => {
    setSelection((prev) => (prev?.open && prev.row === row && prev.date === date ? { ...prev, open: false } : { row, date, anchor: el, cell: el, open: true }));
  }, []);
  const close = useCallback(() => setSelection((prev) => prev && { ...prev, open: false }), []);
  const moveTo = (date: string | undefined) => (date && selection
    ? () => {
      const el = findDayCell(gridRef.current, `${selection.row}|${date}`);
      if (el) setSelection({ ...selection, date, cell: el });
    }
    : undefined);
  const openDateIn = (row: string) => (selection?.open && selection.row === row ? selection.date : undefined);
  return { selection, open, close, moveTo, openDateIn };
};

export type DayPopupPlace = Pick<Selection, 'anchor' | 'cell' | 'open'>;
