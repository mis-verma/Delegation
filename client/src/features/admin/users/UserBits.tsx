import { Crown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ROLE_LOOK } from '../../../components/roleChip/roleLook';
import { WORK_PILL_TONE } from '../../../components/workCard/workPillTone';
import type { Role } from '../../../api/auth';

const PILL = 'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full pl-1 pr-3 t-meta font-display font-bold whitespace-nowrap';
const DOT = 'flex size-5 shrink-0 items-center justify-center rounded-full text-white';

/** Role badge: the Tickets and Delegation pill with the role's own icon on a solid dot. */
export const RolePill = ({ role, label }: { role: Role; label: string }) => {
  const { icon: Icon, tone } = ROLE_LOOK[role];
  return (
    <span className={cn(PILL, WORK_PILL_TONE.active)}>
      <span className={cn(DOT, tone)} aria-hidden><Icon className="size-3" strokeWidth={2.5} /></span>
      {label}
    </span>
  );
};

const CROWN_ONLY = 'size-7 justify-center p-0';

/** Gold crown badge. Phones, and cards that ask for it, show the crown alone so the badge row stays on one line. */
export const DepartmentHeadChip = ({ compact = false }: { compact?: boolean }) => (
  <span title="Department head" className={cn(PILL, WORK_PILL_TONE.review, compact ? CROWN_ONLY : 'max-sm:size-7 max-sm:justify-center max-sm:p-0')}>
    <span className={cn(DOT, 'bg-gold-deep dark:bg-gold')} aria-hidden><Crown className="size-3" strokeWidth={2.5} /></span>
    <span className={compact ? 'sr-only' : 'max-sm:sr-only'}>Department head</span>
  </span>
);
