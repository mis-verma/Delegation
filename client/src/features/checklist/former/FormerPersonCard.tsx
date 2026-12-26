import { memo } from 'react';
import { Building2, ClipboardList, ScanSearch, Store } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, CardFact, CardFacts, CompactCard, COMPACT_CARD_TITLE } from '../../../components';
import { plural } from '../checklistDisplay';
import { filledText, leftAgo, type FormerPersonRow } from './formerPeople';

export const FormerPersonCard = memo(({ person, onOpen }: { person: FormerPersonRow; onOpen: (id: string) => void }) => {
  const { name, departmentName, storeName, auditsOnThem } = person;
  return (
    <CompactCard
      lead={<Avatar name={name} size="lg" />}
      title={
        <button type="button" onClick={() => onOpen(person.id)} className={cn(COMPACT_CARD_TITLE, 'text-text group-hover:text-primary-600 dark:group-hover:text-primary-300')}>
          {name}
        </button>
      }
      tags={<span className="t-meta font-display text-text-muted">{leftAgo(person.leftAt)}</span>}
      phoneLine={[departmentName ?? storeName, leftAgo(person.leftAt)]}
    >
      <CardFacts>
        <CardFact icon={Building2} name="Department" quiet={!departmentName} title={departmentName ?? undefined}>{departmentName ?? 'No department'}</CardFact>
        <CardFact icon={Store} name="Store" quiet={!storeName} title={storeName ?? undefined}>{storeName ?? 'No store'}</CardFact>
        <CardFact icon={ClipboardList} name="Checklists" quiet={person.runsAssigned === 0} className="tabular-nums">{filledText(person)}</CardFact>
        <CardFact icon={ScanSearch} name="Team checks on them" quiet={auditsOnThem === 0} className="tabular-nums">{auditsOnThem === 0 ? 'No team checks' : plural(auditsOnThem, 'team check')}</CardFact>
      </CardFacts>
    </CompactCard>
  );
});
FormerPersonCard.displayName = 'FormerPersonCard';
