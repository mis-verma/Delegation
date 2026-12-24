import { DatePicker } from '../../../components';
import { QuickDueOptions } from './QuickDueOptions';

interface DueDateFieldProps {
  due: Date | null;
  onDueChange: (due: Date | null) => void;
  placeholder?: string;
  invalid?: boolean;
}

export const DueDateField = ({ due, onDueChange, placeholder = 'Choose a due day', invalid = false }: DueDateFieldProps) => (
  <div className="flex min-w-0 flex-col gap-2">
    <QuickDueOptions value={due} onPick={onDueChange} />
    <DatePicker due hideQuickPicks value={due} onChange={onDueChange} minDate={new Date()} invalid={invalid} placeholder={placeholder} />
  </div>
);
