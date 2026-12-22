import { z } from 'zod';

export const MIN_TITLE_LENGTH = 5;
export const MIN_DESCRIPTION_LENGTH = 10;

const baseTicketSchema = z.object({
  title: z.string().trim().min(MIN_TITLE_LENGTH, `Add a short title (at least ${MIN_TITLE_LENGTH} characters)`),
  description: z.string().trim(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  assignmentMode: z.enum(['AUTO', 'MANUAL'], { error: 'Choose Auto or Manual to continue' }),
  categoryId: z.string().optional().or(z.literal('')),
  subcategoryId: z.string().optional().or(z.literal('')),
  departmentId: z.string().optional().or(z.literal('')),
  assigneeId: z.string().optional().or(z.literal('')),
  dueDate: z.string().optional().or(z.literal('')),
  dueTime: z.string().optional().or(z.literal('')),
  startDate: z.string().optional().or(z.literal('')),
  tagIds: z.array(z.string()).max(12).optional(),
});

export const buildTicketSchema = ({ subcategoryRequired }: { subcategoryRequired: (categoryId: string | undefined) => boolean }) =>
  baseTicketSchema
    .refine(
      (data) => data.assignmentMode !== 'MANUAL' || data.description.length >= MIN_DESCRIPTION_LENGTH,
      { message: `Say a bit more about it (at least ${MIN_DESCRIPTION_LENGTH} characters)`, path: ['description'] },
    )
    .refine(
      (data) => data.assignmentMode !== 'AUTO' || !!data.categoryId,
      { message: 'Choose a category', path: ['categoryId'] },
    )
    .refine(
      (data) => data.assignmentMode !== 'AUTO' || !!data.subcategoryId || !subcategoryRequired(data.categoryId || undefined),
      { message: 'Choose a subcategory', path: ['subcategoryId'] },
    )
    .refine(
      (data) => data.assignmentMode !== 'MANUAL' || !!data.categoryId || !!data.departmentId,
      { message: 'Choose a department', path: ['departmentId'] },
    )
    .refine(
      (data) => data.assignmentMode !== 'MANUAL' || (!!data.dueDate && !!data.dueTime),
      { message: 'Pick a due date and time', path: ['dueDate'] },
    )
    .refine(
      (data) => {
        if (data.assignmentMode !== 'MANUAL' || !data.dueDate || !data.dueTime) return true;
        return new Date(`${data.dueDate}T${data.dueTime}`).getTime() > Date.now();
      },
      { message: 'Pick a due time that is still ahead', path: ['dueDate'] },
    )
    .refine(
      (data) => {
        if (data.assignmentMode !== 'MANUAL' || !data.dueDate || !data.dueTime) return true;
        return new Date(`${data.dueDate}T${data.dueTime}`).getTime() <= Date.now() + 90 * 24 * 60 * 60 * 1000;
      },
      { message: 'Pick a due date within the next 90 days', path: ['dueDate'] },
    )
    .refine(
      (data) => data.assignmentMode !== 'MANUAL' || !data.startDate || !data.dueDate
        || new Date(data.startDate.includes('T') ? data.startDate : `${data.startDate}T00:00`).getTime() <= new Date(`${data.dueDate}T${data.dueTime || '23:59'}`).getTime(),
      { message: 'The start has to be before the due time', path: ['startDate'] },
    );

export type TicketFields = z.infer<typeof baseTicketSchema>;
