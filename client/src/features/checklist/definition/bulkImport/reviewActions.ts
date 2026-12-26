import type { AnswerMode } from '../../../../api/checklistCreateImport';
import type { AuditSetup } from '../builder/auditLists';
import type { AnswerScope, EditableGroup } from './createImportModel';

/** Everything the review step can change. The object never changes, so only what was edited redraws. */
export interface ReviewActions {
  updateGroup: (key: string, patch: Partial<EditableGroup>) => void;
  includeAll: (on: boolean) => void;
  acceptChecks: (key: string) => void;
  setAnswer: (answer: AnswerMode, scope: AnswerScope) => void;
  setProof: (on: boolean, scope: AnswerScope) => void;
  setLabel: (key: string, id: string, text: string) => void;
  setOptions: (key: string, id: string, text: string) => void;
  setAudit: (key: string, id: string, patch: Partial<AuditSetup>) => void;
  removeItem: (key: string, id: string) => void;
}
