import { memo } from 'react';
import { Building2, Clock, ListTree, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CardFact, CardFacts, ColorIconTile, CompactCard, COMPACT_CARD_TITLE, SelectMark, Switch } from '../../components';
import type { Category, CategoryTatRow } from '../../api/categories';
import { categoryIconOf } from '../../lib/labelIcons';
import { PRIORITY_CONFIG } from '../tickets/ticketDisplay';
import { CategoryActions } from './CategoryViews';
import { hoursText, peopleText } from './categoryChoices';
import { SLA_BAR, SLA_TEXT, slaTone } from './tatFormat';

const OnTime = ({ usage }: { usage?: CategoryTatRow }) => {
  if (!usage?.total) return <span className="t-meta font-display text-text-light">No tickets in 90 days</span>;
  const percent = usage.slaMetPct;
  const tone = slaTone(percent);
  return (
    <span className="flex w-full min-w-0 flex-col gap-1.5" title="Last 90 days">
      <span className="flex items-baseline justify-between gap-2 t-meta font-display tabular-nums text-text-muted">
        {`${usage.total} ${usage.total === 1 ? 'ticket' : 'tickets'}`}
        <span className={cn('font-bold', SLA_TEXT[tone])}>{percent === null ? 'None finished yet' : `${percent}% on time`}</span>
      </span>
      <span className="h-1.5 overflow-hidden rounded-full bg-surface-hover" aria-hidden>
        <span className={cn('block h-full origin-left rounded-full transition-transform duration-200 ease-out', SLA_BAR[tone])} style={{ transform: `scaleX(${(percent ?? 0) / 100})` }} />
      </span>
    </span>
  );
};

interface CategoryCardProps {
  category: Category;
  /** Shown when the category has no due time of its own. */
  standardHours: number | null;
  usage?: CategoryTatRow;
  showUsage: boolean;
  /** Undefined outside select mode. */
  selected?: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
  onEdit: (category: Category) => void;
  onCopy: (category: Category) => void;
  onToggle: (category: Category) => void;
  onRemove?: (category: Category) => void;
}

export const CategoryCard = memo(({ category: c, standardHours, usage, showUsage, selected, busy, onSelect, onEdit, onCopy, onToggle, onRemove }: CategoryCardProps) => {
  const selecting = selected !== undefined;
  const types = c.subcategories.filter((sub) => sub.isActive);
  const percent = usage?.total ? usage.slaMetPct : null;
  const priority = c.priority && PRIORITY_CONFIG[c.priority];

  return (
    <CompactCard
      busy={busy}
      selected={selected}
      lead={<ColorIconTile icon={categoryIconOf(c)} name={c.name} className={cn('size-11', !c.isActive && 'bg-text-muted')} />}
      title={
        <button
          type="button"
          onClick={() => (selecting ? onSelect(c.id) : onEdit(c))}
          aria-pressed={selected}
          aria-label={selecting ? `Select ${c.name}` : `Edit ${c.name}`}
          className={cn(COMPACT_CARD_TITLE, 'group-hover:text-primary-600 dark:group-hover:text-primary-300', c.isActive ? 'text-text' : 'text-text-muted')}
        >
          {c.name}
        </button>
      }
      tags={
        <span className="flex min-w-0 items-center gap-1.5 t-meta font-display text-text-muted">
          <Building2 className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{c.departmentId?.name || 'No team'}</span>
        </span>
      }
      phoneLine={[c.departmentId?.name || 'No team', c.isActive ? !!c.tatHours && hoursText(c.tatHours) : 'Turned off']}
      phoneAside={!selecting && percent !== null && <span className={cn('t-card font-display font-bold tabular-nums', SLA_TEXT[slaTone(percent)])} title="Finished on time in the last 90 days">{percent}%</span>}
      menu={selecting ? <span className="mr-2 flex sm:mt-1.5"><SelectMark selected={selected} /></span> : <CategoryActions category={c} onEdit={onEdit} onCopy={onCopy} onToggle={onToggle} onRemove={onRemove} />}
      footer={!selecting && (
        <label className="relative z-10 flex h-11 cursor-pointer items-center justify-between gap-3 px-4 t-meta font-display font-semibold text-text-secondary">
          {c.isActive ? 'On for new tickets' : 'Turned off'}
          <Switch checked={c.isActive} onChange={() => onToggle(c)} aria-label={`${c.name} is on for new tickets`} />
        </label>
      )}
    >
      <CardFacts>
        <CardFact icon={Clock} name="Due within" quiet={!c.tatHours}>
          {c.tatHours ? hoursText(c.tatHours) : standardHours ? `Default, ${hoursText(standardHours)}` : 'Default'}
        </CardFact>
        {priority
          ? <CardFact icon={priority.icon} name="Priority">{priority.label} priority</CardFact>
          : <CardFact icon={PRIORITY_CONFIG.MEDIUM.icon} name="Priority" quiet>No priority</CardFact>}
        <CardFact icon={Users} name="Goes to" quiet={c.assigneeIds.length === 0} title={peopleText(c)}>{peopleText(c)}</CardFact>
        <CardFact icon={ListTree} name="Subcategories" quiet={types.length === 0} title={types.map((sub) => sub.name).join(', ') || undefined}>
          {types.length === 0 ? 'No subcategories' : `${types.length} ${types.length === 1 ? 'subcategory' : 'subcategories'}`}
        </CardFact>
      </CardFacts>
      {showUsage && <div className="mt-auto flex min-h-10 items-center"><OnTime usage={usage} /></div>}
    </CompactCard>
  );
});
CategoryCard.displayName = 'CategoryCard';
