import { useContext } from 'react';
import { cn } from '@/lib/utils';
import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import { itemPoints, marksText } from '../pointsScore';
import { AuditRunContext } from './itemNumber';

interface ItemMarkProps {
  item: ChecklistInstanceItem;
  /** Adds the marks under the percentage, "1/1", and says so when a question carries none. */
  detailed?: boolean;
  className?: string;
}

/** What a question scored in an audit, "100%". Nothing outside an audit, or when the question carries no mark. */
export const ItemMark = ({ item, detailed = false, className }: ItemMarkProps) => {
  const audit = useContext(AuditRunContext);
  if (!audit) return null;
  const points = itemPoints(item);
  if (!points) return detailed ? <span className={cn('shrink-0 t-meta font-display font-medium text-text-muted', className)}>No marks</span> : null;
  const max = marksText(points.max);
  const worth = `${max} ${points.max === 1 ? 'mark' : 'marks'}`;
  if (!item.isDone) {
    return <span className={cn('shrink-0 t-meta font-display font-semibold tabular-nums text-text-muted', className)}>{worth}</span>;
  }
  const earned = marksText(points.earned);
  const tone = points.earned === points.max ? 'text-success' : points.earned > 0 ? 'text-warning' : 'text-danger';
  return (
    <span role="img" aria-label={`${points.pct}%, scored ${earned} of ${worth}`} className={cn('flex shrink-0 flex-col items-end font-display leading-tight tabular-nums', className)}>
      <span className={cn('t-card font-bold', tone)}>{points.pct}%</span>
      {detailed && <span className="t-meta font-medium text-text-muted">{earned}/{max}</span>}
    </span>
  );
};
