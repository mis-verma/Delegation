import { MIN_DESCRIPTION_LENGTH, MIN_TITLE_LENGTH, type TicketFields } from './ticketFormSchema';

type ProgressFields = Partial<Pick<TicketFields, 'title' | 'description' | 'assignmentMode' | 'categoryId' | 'subcategoryId' | 'departmentId' | 'dueDate' | 'dueTime'>>;

/** What the footer lists as still needed, in the order the form shows it. Mirrors the rules in `buildTicketSchema`. */
export const missingTicketFields = (fields: ProgressFields, subcategoryRequired: (categoryId: string | undefined) => boolean): string[] => {
  const missing: string[] = [];
  const isAuto = fields.assignmentMode === 'AUTO';
  const subcategoryMissing = !fields.subcategoryId && subcategoryRequired(fields.categoryId || undefined);
  if (subcategoryMissing) missing.push('subcategory');
  if (isAuto) {
    if (!fields.categoryId) missing.push('category');
  } else {
    if (!fields.categoryId && !fields.departmentId) missing.push('department');
    if (!fields.dueDate || !fields.dueTime) missing.push('due date');
  }
  if ((fields.title ?? '').trim().length < MIN_TITLE_LENGTH) missing.push('title');
  if (!isAuto && (fields.description ?? '').trim().length < MIN_DESCRIPTION_LENGTH) missing.push('description');
  return missing;
};
