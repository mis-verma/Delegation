import { formatDateLocal, formatPeriodSpan, formatTimeOnly } from '../checklist/checklistDisplay';
import type { ChecklistRow } from './verificationModel';

/** Who sent the run and when, on one line. */
export const sentLine = ({ instance, storeName }: ChecklistRow): string => {
  const period = formatPeriodSpan(instance);
  const day = instance.submittedAt ? formatDateLocal(instance.submittedAt) : null;
  return [
    instance.submittedByName,
    storeName,
    instance.submittedAt && `${day}, ${formatTimeOnly(instance.submittedAt)}`,
    period !== day && `for ${period}`,
  ].filter(Boolean).join(' · ');
};
