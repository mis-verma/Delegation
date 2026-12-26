import { useContext } from 'react';
import { cn } from '@/lib/utils';
import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import { itemPoints, marksText } from '../pointsScore';
import { AuditRunContext } from './itemNumber';

/** What a question scored in an audit, "1/1". Nothing outside an audit, or when the question carries no mark. */
export const ItemMark = ({ item, className }: { item: ChecklistInstanceItem; className?: string }) => {
  const audit = useContext(AuditRunContext);
  const points = audit ? itemPoints(item) : null;
  if (!points) return null;
  const tone = !item.isDone ? 'text-text-muted' : points.earned === points.max ? 'text-success' : points.earned > 0 ? 'text-warning' : 'text-danger';
  const max = marksText(points.max);
  const earned = marksText(points.earned);
  return (
    <span
      className={cn('shrink-0 t-meta font-display font-bold tabular-nums', tone, className)}
      aria-label={item.isDone ? `Scored ${earned} of ${max}` : `Worth ${max}`}
    >
      {item.isDone ? earned : '–'}/{max}
    </span>
  );
};
