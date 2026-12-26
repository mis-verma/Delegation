import { createContext } from 'react';

export const ItemNumberContext = createContext<number | undefined>(undefined);

/** On inside an audit: each question shows the mark it scored. */
export const AuditRunContext = createContext(false);
