import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Building2, CalendarDays, Store, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ApprovalStatusChip, CardFact, CardFacts, CompactCard, COMPACT_CARD_NAME, COMPACT_CARD_TITLE } from '../../../components';
import { APPROVAL_STATUS_CONFIG, FALLBACK_APPROVAL_CONFIG } from '../../../components/verificationChips/constants';
import type { ChecklistVerificationStatus } from '../../../api/checklistInstances';
import { formatDate, splitRunTitle } from '../checklistDisplay';

export interface RunSummary {
  title: string;
  storeName: string | null;
  periodStart: string;
  verificationStatus: ChecklistVerificationStatus;
  assigneeNames?: readonly string[];
  departmentNames?: readonly string[];
}

interface RunSummaryCardProps {
  run: RunSummary;
  /** Makes the whole card open this page. */
  to?: string;
  /** Closes the phone's one line, after the store and the day. */
  phoneNote?: string;
  menu?: ReactNode;
  footer?: ReactNode;
  busy?: boolean;
  children?: ReactNode;
}

const StatusDisc = ({ status }: { status: ChecklistVerificationStatus }) => {
  const { icon: Icon, disc, label } = APPROVAL_STATUS_CONFIG[status] ?? FALLBACK_APPROVAL_CONFIG;
  return (
    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full text-white sm:hidden', disc)} role="img" aria-label={label}>
      <Icon className="size-5" aria-hidden />
    </span>
  );
};

/** A finished or removed checklist run, in short: for lists where nobody fills anything in. */
export const RunSummaryCard = ({ run, to, phoneNote, menu, footer, busy, children }: RunSummaryCardProps) => {
  const { name, place } = splitRunTitle(run.title);
  const where = run.storeName ?? place;
  const teams = run.departmentNames ?? [];
  const people = run.assigneeNames ?? [];
  const day = formatDate(run.periodStart);
  return (
    <CompactCard
      busy={busy}
      lead={<StatusDisc status={run.verificationStatus} />}
      title={to
        ? <Link viewTransition to={to} className={cn(COMPACT_CARD_TITLE, 'text-text group-hover:text-primary-600 dark:group-hover:text-primary-300')}>{name}</Link>
        : <span className={cn(COMPACT_CARD_NAME, 'text-text')}>{name}</span>}
      tags={<ApprovalStatusChip status={run.verificationStatus} />}
      phoneLine={[where, day, phoneNote]}
      menu={menu}
      footer={footer}
    >
      <CardFacts>
        <CardFact icon={Store} name="Store" quiet={!where} title={where ?? undefined}>{where ?? 'No store'}</CardFact>
        <CardFact icon={CalendarDays} name="Day">{day}</CardFact>
        {teams.length > 0 && <CardFact wide={people.length === 0} icon={Building2} name="Departments" title={teams.join(', ')}>{teams.join(', ')}</CardFact>}
        {people.length > 0 && <CardFact wide={teams.length === 0} icon={Users} name="People" title={people.join(', ')}>{people.join(', ')}</CardFact>}
      </CardFacts>
      {children}
    </CompactCard>
  );
};
