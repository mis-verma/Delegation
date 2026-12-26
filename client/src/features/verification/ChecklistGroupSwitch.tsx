import type { ReactNode } from 'react';
import { Building2, CalendarDays, LayoutGrid } from 'lucide-react';
import { Segmented } from '../../components';
import type { ChecklistView } from './verificationModel';

const OPTIONS: { value: ChecklistView; label: string; icon: ReactNode }[] = [
  { value: 'checklist', label: 'By checklist', icon: <LayoutGrid size={14} aria-hidden /> },
  { value: 'date', label: 'By date', icon: <CalendarDays size={14} aria-hidden /> },
  { value: 'department', label: 'By department', icon: <Building2 size={14} aria-hidden /> },
];

interface ChecklistGroupSwitchProps {
  value: ChecklistView;
  onChange: (value: ChecklistView) => void;
  /** Left out for a department head, who has only their own. */
  byDepartment?: boolean;
}

export const ChecklistGroupSwitch = ({ value, onChange, byDepartment = true }: ChecklistGroupSwitchProps) => (
  <Segmented className="shrink-0" iconOnlyOnMobile label="Group checklists" options={byDepartment ? OPTIONS : OPTIONS.slice(0, 2)} value={value} onChange={onChange} />
);
