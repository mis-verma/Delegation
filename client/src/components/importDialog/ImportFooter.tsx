import { Button } from '../button';
import { ImportIssue } from './ImportIssue';
import type { IssueTone } from './importFieldState';

interface FooterAction { label: string; onClick: () => void; disabled?: boolean; isLoading?: boolean }

interface StepFooterProps {
  back?: FooterAction;
  next: FooterAction;
  note?: { tone: IssueTone; text: string } | null;
}

/** Back on the left, the one next action on the right, and above them what stands in the way. */
export const StepFooter = ({ back, next, note }: StepFooterProps) => (
  <div className="flex w-full flex-col gap-2">
    {note && <div className="flex sm:justify-end" role="status"><ImportIssue tone={note.tone}>{note.text}</ImportIssue></div>}
    <div className="flex items-center gap-2 sm:justify-between">
      {back && <Button variant="outline" onClick={back.onClick} disabled={back.disabled} className="shrink-0 max-sm:h-11">{back.label}</Button>}
      <Button onClick={next.onClick} disabled={next.disabled} isLoading={next.isLoading} className="max-sm:h-11 max-sm:min-w-0 max-sm:flex-1 sm:ml-auto">{next.label}</Button>
    </div>
  </div>
);

interface ImportFooterProps {
  onBack: () => void;
  label: string;
  onSubmit: () => void;
  disabled: boolean;
  isPending: boolean;
  /** Why the button is off, in plain words. */
  blocker?: string | null;
}

/** Under the rows being checked: another file, or add them. */
export const ImportFooter = ({ onBack, label, onSubmit, disabled, isPending, blocker }: ImportFooterProps) => (
  <StepFooter
    back={{ label: 'Change file', onClick: onBack, disabled: isPending }}
    next={{ label, onClick: onSubmit, disabled, isLoading: isPending }}
    note={blocker ? { tone: 'fix', text: blocker } : null}
  />
);
