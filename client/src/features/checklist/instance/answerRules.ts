import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import type { ChecklistConditionalAction } from '../../../api/checklistDefinitions';

export type YesNoAnswer = 'YES' | 'NO';

/** What an answer still needs. A photo rule on No binds Yes too, the same as the server's check at submit. */
export const actionsForAnswer = (item: Pick<ChecklistInstanceItem, 'yesActions' | 'noActions'>, answer: YesNoAnswer): ChecklistConditionalAction[] => {
  const no = item.noActions ?? [];
  if (answer === 'NO') return no;
  const yes = item.yesActions ?? [];
  return no.includes('REQUIRE_PHOTO') && !yes.includes('REQUIRE_PHOTO') ? [...yes, 'REQUIRE_PHOTO'] : yes;
};
