import type { ChecklistExhibitionReset } from '../../../../api/checklistDefinitions';

export const EXHIBITION_RESET_COPY: Record<ChecklistExhibitionReset, { option: string; repeats: string; window: string; note: string; startNext: string }> = {
  EXHIBITION: {
    option: 'Once per exhibition',
    repeats: 'One run per exhibition',
    window: 'Open from the first to the last day of each exhibition',
    note: 'Staff get one checklist per exhibition, open from its first day to its last. Answers stay until it ends, then the next exhibition starts a fresh one.',
    startNext: 'One checklist for the whole exhibition.',
  },
  DAILY: {
    option: 'Fresh every day',
    repeats: 'A fresh run every exhibition day',
    window: 'Open all day, due by midnight',
    note: 'Staff get a fresh checklist on every exhibition day, due by midnight. Only the days picked under How often count; holidays and week-offs don’t skip it.',
    startNext: 'A fresh checklist every exhibition day.',
  },
};

export const EXHIBITION_RESET_OPTIONS: { value: ChecklistExhibitionReset; label: string }[] = [
  { value: 'EXHIBITION', label: EXHIBITION_RESET_COPY.EXHIBITION.option },
  { value: 'DAILY', label: EXHIBITION_RESET_COPY.DAILY.option },
];
