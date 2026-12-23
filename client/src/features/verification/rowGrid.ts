// One grid for the ticket and delegation lists in the queue: cards run 1 -> 2 -> 3 columns, the compact list runs 1 -> 2.
export type RowLayout = 'cards' | 'list';
export const ROW_GRID: Record<RowLayout, string> = {
  cards: 'grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3',
  list: 'grid grid-cols-1 gap-2 md:grid-cols-2',
};
