import { Ban, Camera, Flag, Target, Zap, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isScorableType } from '../../questionTypes/model';
import type { ItemDraft } from '../ChecklistDefinitionItemDraftRow';

/** Solid fills for the answer states, so Critical and N/A read at a glance and match the staff screen. */
const SOLID = {
  critical: 'bg-danger text-white',
  na: 'bg-vivid-blue text-white',
  scored: 'bg-primary-700 text-white dark:bg-primary-500',
  soft: 'border border-border/70 bg-surface-hover/60 text-text-secondary',
} as const;

interface BadgeProps { icon?: LucideIcon; label: string; tone: keyof typeof SOLID; className?: string }

/** A small rounded pill: solid for flags, soft outline for plain facts. */
export const QuestionBadge = ({ icon: Icon, label, tone, className }: BadgeProps) => (
  <span className={cn('inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 t-meta font-display font-bold leading-none whitespace-nowrap', SOLID[tone], className)}>
    {Icon && <Icon className="size-3" strokeWidth={2.5} aria-hidden />}
    {label}
  </span>
);

/** Critical, or N/A turned off: the exceptions only, so a plain question shows no flag. */
export const QuestionFlagBadges = ({ draft, className }: { draft: Pick<ItemDraft, 'isCritical' | 'allowNotApplicable'>; className?: string }) => {
  if (!draft.isCritical && draft.allowNotApplicable) return null;
  return (
    <span className={cn('flex shrink-0 items-center gap-1.5', className)}>
      {!draft.allowNotApplicable && <QuestionBadge tone="soft" icon={Ban} label="No N/A" />}
      {draft.isCritical && <QuestionBadge tone="critical" icon={Flag} label="Critical" />}
    </span>
  );
};

export const QuestionSummaryChips = ({ draft }: { draft: ItemDraft }) => {
  const rules = draft.yesActions.length + draft.noActions.length;
  const scored = isScorableType(draft.itemType) && (draft.acceptableAnswers.length > 0 || draft.acceptableMin !== '' || draft.acceptableMax !== '');
  const photos = Number(draft.requiredImageCount) || 0;
  const badges = [
    photos > 0 && <QuestionBadge key="photo" tone="soft" icon={Camera} label={`${photos} ${photos === 1 ? 'photo' : 'photos'}${draft.requiresLivePhoto ? ' · live' : ''}`} />,
    rules > 0 && <QuestionBadge key="rules" tone="soft" icon={Zap} label={`${rules} ${rules === 1 ? 'rule' : 'rules'}`} />,
    scored && <QuestionBadge key="scored" tone="scored" icon={Target} label="Scored" />,
    draft.allowNotApplicable ? <QuestionBadge key="na" tone="na" label="N/A" /> : <QuestionBadge key="no-na" tone="soft" icon={Ban} label="No N/A" />,
    draft.isCritical && <QuestionBadge key="critical" tone="critical" icon={Flag} label="Critical" />,
  ].filter(Boolean);
  return <div aria-label="Question settings" className="flex flex-wrap gap-1.5">{badges}</div>;
};
