import { memo } from 'react';
import { MessageSquareOff, MessageSquareText, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BadgeIconTile, CardMenu, CompactCard, COMPACT_CARD_NAME, COMPACT_CARD_TITLE, MUTED_TONE, SelectMark, Switch, badgeTone } from '../../../components';
import { ruleText, type NaChange, type NaPlace } from './naPlace';

interface NaPlaceCardProps {
  place: NaPlace;
  icon: LucideIcon;
  /** Undefined outside select mode. */
  selected?: boolean;
  onSelect: (id: string) => void;
  onChange: (id: string, change: NaChange) => void;
}

const SWITCH_ROW = 'flex h-11 cursor-pointer items-center justify-between gap-3 px-4 t-meta font-display font-semibold text-text-secondary';

export const NaPlaceCard = memo(({ place, icon, selected, onSelect, onChange }: NaPlaceCardProps) => {
  const { id, name, naAllowed, commentRequired } = place;
  const selecting = selected !== undefined;
  const allow = (on: boolean) => onChange(id, { naAllowed: on });
  const askWhy = (on: boolean) => onChange(id, { naCommentRequired: on });

  return (
    <CompactCard
      selected={selected}
      lead={<BadgeIconTile icon={icon} tone={naAllowed ? badgeTone(id) : MUTED_TONE} size="md" />}
      title={selecting ? (
        <button type="button" aria-pressed={selected} aria-label={`Select ${name}`} onClick={() => onSelect(id)} className={cn(COMPACT_CARD_TITLE, 'text-text')}>{name}</button>
      ) : (
        <span className={cn(COMPACT_CARD_NAME, 'text-text')}>{name}</span>
      )}
      tags={selecting && <span className="t-meta font-display text-text-muted">{ruleText(place)}</span>}
      phoneLine={[ruleText(place)]}
      phoneAside={!selecting && (
        <span className="flex items-center gap-1">
          <Switch checked={naAllowed} onChange={allow} aria-label={`N/A allowed for ${name}`} />
          <span className="-mr-2">
            <CardMenu
              name={name}
              disabled={!naAllowed}
              items={[commentRequired
                ? { label: "Don't ask for a reason", hint: 'N/A is one tap', icon: MessageSquareOff, onClick: () => askWhy(false) }
                : { label: 'Ask for a reason', hint: 'People must write why it is N/A', icon: MessageSquareText, onClick: () => askWhy(true) }]}
            />
          </span>
        </span>
      )}
      menu={selecting && <span className="mr-2 flex sm:mt-1.5"><SelectMark selected={selected} /></span>}
      footer={!selecting && (
        <div className="flex flex-col divide-y divide-border">
          <label className={SWITCH_ROW}>
            N/A allowed
            <Switch checked={naAllowed} onChange={allow} aria-label={`N/A allowed for ${name}`} />
          </label>
          <label className={cn(SWITCH_ROW, 'transition-opacity duration-150', !naAllowed && 'cursor-not-allowed opacity-50')} title={naAllowed ? undefined : 'Turn N/A on first'}>
            Must say why
            <Switch checked={naAllowed && commentRequired} disabled={!naAllowed} onChange={askWhy} aria-label={`${name} must say why a question is N/A`} />
          </label>
        </div>
      )}
    />
  );
});
NaPlaceCard.displayName = 'NaPlaceCard';
