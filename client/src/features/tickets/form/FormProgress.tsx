import { useWatch, type Control } from 'react-hook-form';
import { Check } from 'lucide-react';
import { missingTicketFields } from './missingTicketFields';
import type { TicketFields } from './ticketFormSchema';

export const FormProgress = ({ control, subcategoryRequired, showOnPhone }: {
  control: Control<TicketFields>;
  subcategoryRequired: (categoryId: string | undefined) => boolean;
  showOnPhone: boolean;
}) => {
  const [title, description, assignmentMode, categoryId, subcategoryId, departmentId, dueDate, dueTime] = useWatch({
    control,
    name: ['title', 'description', 'assignmentMode', 'categoryId', 'subcategoryId', 'departmentId', 'dueDate', 'dueTime'],
  });

  const missing = missingTicketFields({ title, description, assignmentMode, categoryId, subcategoryId, departmentId, dueDate, dueTime }, subcategoryRequired);

  const phoneClass = showOnPhone ? '' : 'max-sm:hidden';
  if (missing.length === 0) {
    return (
      <p className={`flex items-center gap-1.5 t-meta font-medium font-display text-success ${phoneClass}`} role="status">
        <Check size={14} strokeWidth={2.5} /> Ready to create
      </p>
    );
  }
  return (
    <p className={`t-meta font-medium font-display text-text-muted ${phoneClass}`} role="status">
      Still needed: <span className="text-text-secondary">{missing.join(', ')}</span>
    </p>
  );
};
