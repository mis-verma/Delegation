import { cn } from '@/lib/utils';
import { GROUP_TILE, type QuestionTypeEntry } from './questionTypes';

/** A question type's round icon, in the colour of its kind. */
export const QuestionTypeTile = ({ entry, className }: { entry: QuestionTypeEntry; className?: string }) => {
  const Icon = entry.icon;
  return (
    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', GROUP_TILE[entry.group], className)} aria-hidden="true">
      <Icon className="size-3.5! text-white!" />
    </span>
  );
};
