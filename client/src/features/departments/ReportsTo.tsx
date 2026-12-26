import { cn } from '@/lib/utils';
import { useDepartmentsQuery } from '../tickets/hook';

interface ReportsToProps {
  /** The department it reports to; nothing is shown without one. */
  id: string | null | undefined;
  lead?: string;
  className?: string;
}

/** "Reports to Accounts · Solan", for a department led from another store. */
export const ReportsTo = ({ id, lead = 'Reports to', className }: ReportsToProps) => {
  const { data: departments } = useDepartmentsQuery();
  const name = id && departments?.find((d) => d.id === id)?.name;
  return name ? <span className={cn('min-w-0 break-words', className)}>{lead} {name}</span> : null;
};
