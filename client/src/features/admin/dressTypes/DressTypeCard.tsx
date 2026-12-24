import { memo } from 'react';
import { CircleOff, CirclePower, ClipboardCheck, Shirt, UserRound, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BadgeIconTile, CardFact, CardFacts, CompactCard, COMPACT_CARD_TITLE, EntityCardActions, MUTED_TONE, Switch, badgeTone } from '../../../components';
import type { DressType } from '../../../api/dressTypes';
import { peopleCount } from '../users/userDisplay';

const WEARER = { FEMALE: 'Women', MALE: 'Men' } as const;

interface DressTypeCardProps {
  type: DressType;
  busy: boolean;
  onToggleActive: (type: DressType) => void;
  onEdit: (type: DressType) => void;
  onDelete: (type: DressType) => void;
}

export const DressTypeCard = memo(({ type, busy, onToggleActive, onEdit, onDelete }: DressTypeCardProps) => {
  const { name, isActive, peopleCount: people, auditQuestionCount: questions } = type;
  const wearer = type.gender ? WEARER[type.gender] : 'Anyone';
  const peopleText = people === 0 ? 'Nobody yet' : peopleCount(people);
  return (
    <CompactCard
      busy={busy}
      lead={<BadgeIconTile icon={Shirt} tone={isActive ? badgeTone(type.id) : MUTED_TONE} size="md" />}
      title={
        <button type="button" onClick={() => onEdit(type)} className={cn(COMPACT_CARD_TITLE, 'group-hover:text-primary-600 dark:group-hover:text-primary-300', isActive ? 'text-text' : 'text-text-muted')}>
          {name}
        </button>
      }
      tags={
        <span className="flex items-center gap-1.5 t-meta font-display text-text-muted">
          <UserRound className="size-4 shrink-0" aria-hidden />
          {wearer}
        </span>
      }
      phoneLine={[wearer, peopleText, !isActive && 'Turned off']}
      menu={
        <EntityCardActions
          onEdit={() => onEdit(type)}
          onDelete={() => onDelete(type)}
          isDeleting={busy}
          editLabel={`Edit ${name}`}
          deleteLabel={`Delete ${name}`}
          extraItems={[{ label: isActive ? 'Turn off' : 'Turn on', icon: isActive ? CircleOff : CirclePower, onClick: () => onToggleActive(type) }]}
        />
      }
      footer={
        <label className="relative z-10 flex h-11 cursor-pointer items-center justify-between gap-3 px-4 t-meta font-display font-semibold text-text-secondary">
          {isActive ? 'Can be given to people' : 'Turned off'}
          <Switch checked={isActive} disabled={busy} onChange={() => onToggleActive(type)} aria-label={`${name} can be given to people`} />
        </label>
      }
    >
      <CardFacts>
        <CardFact icon={Users} name="People with this type" quiet={people === 0} className="tabular-nums">{peopleText}</CardFact>
        <CardFact icon={ClipboardCheck} name="Audit questions that use it" quiet={questions === 0} className="tabular-nums">
          {questions === 0 ? 'Not in audits' : `${questions} audit ${questions === 1 ? 'question' : 'questions'}`}
        </CardFact>
      </CardFacts>
    </CompactCard>
  );
});
DressTypeCard.displayName = 'DressTypeCard';
