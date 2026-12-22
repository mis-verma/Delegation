import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

interface InlineRenameInputProps {
  value: string;
  label: string;
  onSave: (next: string) => void;
  onCancel: () => void;
  className?: string;
}

export const InlineRenameInput = ({ value, label, onSave, onCancel, className }: InlineRenameInputProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const commit = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    const next = inputRef.current?.value.trim() ?? '';
    if (!next || next === value) onCancel();
    else onSave(next);
  };

  const cancel = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCancel();
  };

  return (
    <input
      ref={inputRef}
      defaultValue={value}
      aria-label={label}
      maxLength={191}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
        else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
      }}
      className={cn(
        'field-box min-w-0',
        className,
      )}
    />
  );
};
