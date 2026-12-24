import { ShieldAlert } from 'lucide-react';
import { Button, NoticeBanner } from '../../../components';
import { describeInstanceEnd } from '../checklistDisplay';

interface HeadCompleteBannerProps {
  /** When the head's own days are over. */
  closesAt: string | null | undefined;
  sentBack: boolean;
  onFill?: () => void;
}

/** Shown to the department head of a critical checklist their team missed. */
export const HeadCompleteBanner = ({ closesAt, sentBack, onFill }: HeadCompleteBannerProps) => (
  <NoticeBanner tone="danger" icon={ShieldAlert}>
    <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <p>
        <span className="font-semibold">Your team missed this critical checklist.</span>{' '}
        {sentBack || !closesAt ? 'It was sent back, so you can still fix and submit it.' : `You can complete it until ${describeInstanceEnd(new Date(closesAt).getTime())}.`}{' '}
        It counts as filled late, and someone else approves it.
      </p>
      {onFill && <Button size="sm" className="shrink-0 pointer-coarse:h-11" onClick={onFill}>Complete now</Button>}
    </div>
  </NoticeBanner>
);
