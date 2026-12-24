import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const LOOK = {
  done: { icon: Check, tile: 'bg-success-strong' },
  failed: { icon: X, tile: 'bg-alert' },
} as const;

interface ResultHeroProps {
  title: string;
  detail?: string;
  look?: keyof typeof LOOK;
  className?: string;
}

/** The end of a popup's work: a round tick or cross, what happened, and one line more. */
export const ResultHero = ({ title, detail, look = 'done', className }: ResultHeroProps) => {
  const { icon: Icon, tile } = LOOK[look];
  return (
    <div className={cn('flex flex-col items-center gap-3 px-4 py-8 text-center', className)} role="status">
      <span className={cn('flex size-14 items-center justify-center rounded-full text-white duration-300 ease-out animate-in fade-in zoom-in-75', tile)} aria-hidden="true">
        <Icon className="size-7" />
      </span>
      <div className="flex min-w-0 max-w-full flex-col gap-1">
        <p className="t-section font-display font-bold text-text">{title}</p>
        {detail && <p className="t-meta break-words text-text-secondary">{detail}</p>}
      </div>
    </div>
  );
};
