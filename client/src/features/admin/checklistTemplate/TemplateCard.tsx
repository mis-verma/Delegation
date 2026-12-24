import { memo } from 'react';
import { Building2, Camera } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BadgeIconTile, CardFact, CardFacts, CompactCard, COMPACT_CARD_TITLE, EntityCardActions, badgeTone } from '../../../components';
import type { ChecklistTemplate } from '../../../api/checklistTemplates';
import { plural } from '../../checklist/checklistDisplay';
import { TARGET_ICON, TARGET_LABEL } from './templateTarget';

const STEPS_SHOWN = 3;

interface TemplateCardProps {
  template: ChecklistTemplate;
  departmentName: string;
  busy: boolean;
  onEdit: (template: ChecklistTemplate) => void;
  onCopy: (template: ChecklistTemplate) => void;
  /** Left out for people who may not delete. */
  onDelete?: (template: ChecklistTemplate) => void;
}

export const TemplateCard = memo(({ template, departmentName, busy, onEdit, onCopy, onDelete }: TemplateCardProps) => {
  const { name, items, appliesTo } = template;
  const steps = plural(items.length, 'step');
  const withPhotos = items.filter((item) => item.requiredImageCount > 0).length;
  const more = items.length - STEPS_SHOWN;
  return (
    <CompactCard
      busy={busy}
      lead={<BadgeIconTile icon={TARGET_ICON[appliesTo]} tone={badgeTone(template.id)} size="md" />}
      title={
        <button type="button" onClick={() => onEdit(template)} className={cn(COMPACT_CARD_TITLE, 'text-text group-hover:text-primary-600 dark:group-hover:text-primary-300')}>
          {name}
        </button>
      }
      tags={<span className="t-meta font-display tabular-nums text-text-muted">{TARGET_LABEL[appliesTo]} · {steps}</span>}
      phoneLine={[TARGET_LABEL[appliesTo], steps, departmentName]}
      menu={
        <EntityCardActions
          onEdit={() => onEdit(template)}
          onDuplicate={() => onCopy(template)}
          onDelete={onDelete && (() => onDelete(template))}
          isDeleting={busy}
          editLabel="Edit"
          duplicateLabel="Make a copy"
          deleteLabel="Delete"
        />
      }
    >
      <CardFacts>
        <CardFact icon={Building2} name="Department" title={departmentName}>{departmentName}</CardFact>
        <CardFact icon={Camera} name="Photos" quiet={withPhotos === 0} className="tabular-nums">{withPhotos === 0 ? 'No photos' : `Photos on ${withPhotos}`}</CardFact>
      </CardFacts>
      <ol className="flex flex-col gap-1 border-t border-border pt-3 text-sm text-text-secondary">
        {items.slice(0, STEPS_SHOWN).map((item, i) => (
          <li key={item.id} className="flex min-w-0 gap-2">
            <span className="w-4 shrink-0 text-right t-meta leading-5 tabular-nums text-text-light" aria-hidden>{i + 1}</span>
            <span className="min-w-0 truncate" title={item.label}>{item.label}</span>
          </li>
        ))}
        {items.length === 0 && <li className="text-text-light">No steps yet</li>}
        {more > 0 && <li className="pl-6 t-meta text-text-muted">and {more} more</li>}
      </ol>
    </CompactCard>
  );
});
TemplateCard.displayName = 'TemplateCard';
