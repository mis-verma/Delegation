import { createContext, useContext } from 'react';

export const EmbeddedBuilderContext = createContext(false);

export const useEmbeddedBuilder = () => useContext(EmbeddedBuilderContext);

/** On while an audit is being built: a question carries a mark instead of counting towards a score. */
export const AuditBuilderContext = createContext(false);

export const useAuditBuilder = () => useContext(AuditBuilderContext);
