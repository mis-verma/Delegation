import { ListChecks, Ticket, type LucideIcon } from 'lucide-react';
import type { ChecklistTemplateTarget } from '../../../api/checklistTemplates';

export const TARGET_LABEL: Record<ChecklistTemplateTarget, string> = { TASK: 'Tasks', TICKET: 'Tickets' };
export const TARGET_ICON: Record<ChecklistTemplateTarget, LucideIcon> = { TASK: ListChecks, TICKET: Ticket };
