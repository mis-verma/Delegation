import { createContext } from 'react';

/** Which checklist a question belongs to, shown inside its card where questions from many checklists share one feed. */
export interface ItemSource {
  title: string;
  detail?: string;
}

export const ItemSourceContext = createContext<ItemSource | null>(null);
