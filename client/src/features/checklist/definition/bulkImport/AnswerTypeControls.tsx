import { SelectDropdown } from '../../../../components/dropdown/SelectDropdown';
import { cn } from '@/lib/utils';
import type { AnswerMode } from '../../../../api/checklistCreateImport';
import { QuestionTypeTile } from '../builder/QuestionTypeTile';
import { ANSWER_TYPES, builderTypeOf, parseOptions } from './answerTypes';

const TYPE_OPTIONS = ANSWER_TYPES.map((t) => ({ value: t.value, label: t.short, lead: <QuestionTypeTile entry={builderTypeOf(t.value)} className="size-6" /> }));

interface AnswerTypeSelectProps {
  value?: AnswerMode;
  onChange: (next: AnswerMode) => void;
  label: string;
  // Shown when there is no value: the picker then works as a "set all" action.
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export const AnswerTypeSelect = ({ value, onChange, label, placeholder = 'Set type', disabled = false, className }: AnswerTypeSelectProps) => (
  <div className={cn('min-w-0', className)}>
    <SelectDropdown<AnswerMode | ''>
      value={value ?? ''}
      onChange={(next) => next && onChange(next)}
      options={value ? TYPE_OPTIONS : [{ value: '', label: placeholder }, ...TYPE_OPTIONS]}
      disabled={disabled}
      aria-label={label}
      label={label}
    />
  </div>
);

type ProofChoice = '' | 'on' | 'off';

const PROOF_OPTIONS: { value: ProofChoice; label: string }[] = [
  { value: 'on', label: 'Add photo + remark' },
  { value: 'off', label: 'Remove photo + remark' },
];

interface ProofSelectProps {
  onChange: (on: boolean) => void;
  label: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

// Turns the photo on Yes/Pass and remark on No/Fail on or off, keeping each question's type.
export const ProofSelect = ({ onChange, label, placeholder = 'Proof…', disabled = false, className }: ProofSelectProps) => (
  <div className={cn('min-w-0', className)}>
    <SelectDropdown<ProofChoice>
      value=""
      onChange={(next) => next && onChange(next === 'on')}
      options={[{ value: '', label: placeholder }, ...PROOF_OPTIONS]}
      disabled={disabled}
      aria-label={label}
      label={label}
    />
  </div>
);

interface ItemOptionsFieldProps {
  value: string;
  onChange: (text: string) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}

// The choices of a Choice or Dropdown question, typed the same way as the sheet's Options column.
export const ItemOptionsField = ({ value, onChange, label, disabled = false, className }: ItemOptionsFieldProps) => {
  const count = parseOptions(value).length;
  const short = count < 2;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder="Options: Clean | Dirty"
        aria-label={label}
        aria-invalid={short || undefined}
        className={cn(
          'field-box',
          short ? 'border-warning/60 focus-visible:border-warning' : 'border-border hover:border-border-hover focus-visible:border-primary-500',
        )}
      />
      <span className={cn('t-meta', short ? 'text-warning' : 'text-text-muted')}>
        {short ? 'Add 2 or more, split with |' : `${count} options`}
      </span>
    </div>
  );
};
