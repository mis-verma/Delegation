import { memo } from 'react';
import { Send, Timer } from 'lucide-react';
import { Button, InlineError } from '../../../components';
import { cn } from '@/lib/utils';
import type { SubmitRun } from './fill/useSubmitRun';
import { formatTimeOnly } from '../checklistDisplay';
import { useNow } from '../../../lib/useNow';

interface ChecklistSubmitButtonProps {
  submit: SubmitRun;
  resubmit: boolean;
  className?: string;
}

export const ChecklistSubmitError = ({ submit }: { submit: SubmitRun }) =>
  submit.failed ? <InlineError message={`Not submitted. ${submit.errorText} Your answers are saved.`} onRetry={submit.send} /> : null;

/** Says when a forgotten submission goes in by itself (the server's auto-submit job). */
export const AutoSubmitNote = ({ at, className }: { at: number | null; className?: string }) => {
  const now = useNow();
  if (at === null) return null;
  return (
    <p className={cn('flex items-center gap-1.5 t-meta font-display font-medium text-text-muted', className)}>
      <Timer className="size-3.5 shrink-0" aria-hidden />
      {at <= now ? 'Submitting by itself in a few minutes.' : `Submits by itself at ${formatTimeOnly(new Date(at).toISOString())} if you don't.`}
    </p>
  );
};

export const ChecklistSubmitButton = memo(function ChecklistSubmitButton({ submit, resubmit, className }: ChecklistSubmitButtonProps) {
  if (submit.failed) return null;
  return (
    <Button
      variant="primary"
      size="md"
      className={cn('gap-2 h-11 bg-success hover:bg-success/90 text-white font-display', className)}
      isLoading={submit.pending}
      onClick={submit.send}
    >
      <Send size={16} aria-hidden />
      {resubmit ? 'Submit again' : 'Submit for approval'}
    </Button>
  );
});
