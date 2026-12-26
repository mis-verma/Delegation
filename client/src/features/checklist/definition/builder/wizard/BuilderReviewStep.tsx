import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, FileClock, Flag, Info, Smartphone, Wrench, type LucideIcon } from 'lucide-react';
import { Button, InlineError } from '../../../../../components';
import { cn } from '@/lib/utils';
import { useStoresQuery, useAssignableUsersQuery } from '../../../hook';
import { plural } from '../../../checklistDisplay';
import { SelectedPeopleChips } from '../../form/SelectedPeopleChips';
import { BuilderColumns, BuilderSection } from '../BuilderSection';
import { GROUP_TILE, questionTypeOf } from '../questionTypes';
import { formatRangeDays } from '../exhibitionRange';
import { ChecklistPreviewSheet } from '../ChecklistPhonePreview';
import { ScheduleNote } from '../ScheduleNote';
import { ScheduleSummary, type ScheduleSummaryProps } from '../ScheduleSummary';
import { SummaryFigures, SummaryLine } from '../SummaryList';
import { STEPS } from '../builderModel';
import { peopleCount } from '../useStorePeople';
import { useAuditBuilder } from '../embeddedBuilder';
import type { ItemDraft } from '../../itemDraft';
import type { ChecklistResponseMode } from '../../../../../api/checklistDefinitions';

interface BuilderReviewStepProps extends Omit<ScheduleSummaryProps, 'storeNames'> {
  name: string;
  description: string;
  responseMode: ChecklistResponseMode;
  itemDrafts: ItemDraft[];
  assigneeIds: string[];
  reviewerIds: string[];
  sectionValidity: readonly [boolean, boolean, boolean, boolean, boolean];
  hasPeople: boolean;
  onEditSection: (stepIndex: number) => void;
  isEditing: boolean;
  isActive?: boolean;
}

const QUESTIONS_SHOWN = 8;

const ReviewCard = ({ step, hint, valid, onEdit, children }: { step: number; hint?: string; valid: boolean; onEdit: (step: number) => void; children: ReactNode }) => {
  const { label, icon, tone } = STEPS[step];
  return (
    <BuilderSection
      title={label}
      hint={valid ? hint : <span className="font-medium text-danger">Needs fixing</span>}
      icon={valid ? icon : AlertCircle}
      tone={valid ? tone : 'bg-alert'}
      className={cn(!valid && 'border-alert/50')}
      aside={
        <Button variant={valid ? 'ghost' : 'outline'} size="sm" onClick={() => onEdit(step)} aria-label={`${valid ? 'Edit' : 'Fix'} ${label}`} className="pointer-coarse:min-h-11">
          {valid ? 'Edit' : 'Fix'}
        </Button>
      }
    >
      {children}
    </BuilderSection>
  );
};

const QuestionList = ({ items }: { items: ItemDraft[] }) => {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items : items.slice(0, QUESTIONS_SHOWN);
  return (
    <div className="flex flex-col gap-2">
      <ol aria-label="Questions in order" className="flex flex-col">
        {shown.map((item, index) => {
          const type = questionTypeOf(item);
          const Icon = type.icon;
          const startsSection = !!item.section && item.section !== items[index - 1]?.section;
          return (
            <Fragment key={item.key}>
              {startsSection && <li className={cn('pb-1 t-meta font-semibold text-text-muted', index > 0 && 'pt-3')}>{item.section}</li>}
              <li className="flex items-start gap-2 border-b border-border/40 py-1.5 last:border-0 @lg/step:py-2">
                <span className="flex h-6 w-5 shrink-0 items-center t-meta font-semibold tabular-nums text-text-muted">{index + 1}</span>
                <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full', GROUP_TILE[type.group])} aria-hidden="true"><Icon size={14} /></span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="line-clamp-2 text-sm font-medium leading-6 text-text" title={item.label}>{item.label}</span>
                  <span className="t-meta text-text-muted @max-lg/step:sr-only">{type.label}</span>
                </span>
                {item.isCritical && (
                  <span className="flex h-6 shrink-0 items-center gap-1 t-meta font-semibold text-danger"><Flag size={14} aria-hidden="true" />Critical</span>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
      {items.length > QUESTIONS_SHOWN && (
        <Button variant="outline" size="sm" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="self-start pointer-coarse:min-h-11">
          {showAll ? 'Show fewer' : `Show all ${items.length}`}
        </Button>
      )}
    </div>
  );
};

interface Outcome {
  title: string;
  text: string;
  icon: LucideIcon;
  tone: string;
}

const outcomeOf = (problems: number, hasPeople: boolean, isEditing: boolean): Outcome => {
  if (problems > 0) return { title: `${plural(problems, 'step')} to fix`, text: 'Fix what is marked in red, then save.', icon: Wrench, tone: 'bg-alert' };
  if (!hasPeople) return { title: 'Ready to save as a draft', text: 'Nobody is picked yet, so it won’t run until you add people.', icon: FileClock, tone: 'bg-late' };
  if (isEditing) return { title: 'Ready to save', text: 'Everything is filled in.', icon: CheckCircle2, tone: 'bg-success-strong' };
  return { title: 'Ready to go live', text: 'The first run starts as soon as it is due.', icon: CheckCircle2, tone: 'bg-success-strong' };
};

const saveEffect = (isActive: boolean, hasPeople: boolean): string => {
  if (isActive && !hasPeople) return 'It goes back to a draft. Today’s runs that nobody started are removed.';
  if (isActive) return 'Today’s runs get your changes and keep their answers. Runs already sent in or approved stay as they are.';
  if (hasPeople) return 'It is off now. Saving turns it on and starts today’s run.';
  return 'It stays a draft until you add people.';
};

const copiesText = (responseMode: ChecklistResponseMode, people: number, stores: number): string => {
  if (responseMode === 'PER_USER') return `${plural(people, 'checklist')} each time, one per person`;
  if (responseMode === 'PER_DEPARTMENT') return 'One checklist per department each time';
  return stores > 1 ? `${plural(stores, 'checklist')} each time, one per store` : 'One shared checklist each time';
};

export const BuilderReviewStep = ({
  name, description, responseMode, itemDrafts, assigneeIds, reviewerIds, sectionValidity, hasPeople, onEditSection, isEditing, isActive, ...schedule
}: BuilderReviewStepProps) => {
  const { storeIds, exhibitions } = schedule;
  const storesQuery = useStoresQuery();
  const storeUsers = useAssignableUsersQuery(undefined, undefined, storeIds);
  const everyone = useAssignableUsersQuery();
  const [previewOpen, setPreviewOpen] = useState(false);

  const storeNames = useMemo(
    () => (storesQuery.data && storeIds.length > 0 ? storeIds.map((id) => storesQuery.data.find((s) => s.id === id)?.name ?? 'Removed store') : undefined),
    [storesQuery.data, storeIds],
  );
  const named = useMemo(() => itemDrafts.filter((d) => d.label.trim()), [itemDrafts]);
  const photos = named.filter((d) => Number(d.requiredImageCount) > 0).length;
  const critical = named.filter((d) => d.isCritical).length;

  const activeIds = useMemo(() => new Set((everyone.data ?? []).map((u) => u.id)), [everyone.data]);
  const storePeople = useMemo(() => new Set((storeUsers.data ?? []).map((u) => u.id)), [storeUsers.data]);
  const activeReviewers = everyone.data ? reviewerIds.filter((id) => activeIds.has(id)) : reviewerIds;
  const droppedReviewers = reviewerIds.length - activeReviewers.length;
  const keptAssignees = storeUsers.data ? assigneeIds.filter((id) => storePeople.has(id)) : assigneeIds;
  const droppedAssignees = assigneeIds.length - keptAssignees.length;

  const outcome = outcomeOf(sectionValidity.filter((valid) => !valid).length, hasPeople, isEditing);
  const audit = useAuditBuilder();
  const questionHint = [plural(named.length, 'question'), photos > 0 && `${photos} with a photo`, critical > 0 && `${critical} critical`].filter(Boolean).join(' · ');

  return (
    <BuilderColumns
      label="Ready to save"
      narrow="first"
      aside={
        <BuilderSection title={outcome.title} icon={outcome.icon} tone={outcome.tone}>
          <p className="text-sm text-text-secondary">{outcome.text}</p>
          <SummaryFigures
            label="At a glance"
            figures={[
              { label: storeIds.length === 1 ? 'Store' : 'Stores', value: storeIds.length },
              { label: named.length === 1 ? 'Question' : 'Questions', value: named.length },
              { label: keptAssignees.length === 1 ? 'Person' : 'People', value: keptAssignees.length },
              ...(audit ? [] : [{ label: activeReviewers.length === 1 ? 'Approver' : 'Approvers', value: activeReviewers.length }]),
            ]}
          />
          {isActive !== undefined && (
            <div className="flex flex-col gap-1.5">
              <span className="t-label">When you save</span>
              <ul className="flex flex-col gap-2"><SummaryLine icon={Info}>{saveEffect(isActive, hasPeople)}</SummaryLine></ul>
            </div>
          )}
          {named.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => setPreviewOpen(true)} className="pointer-coarse:min-h-11">
              <Smartphone size={16} aria-hidden="true" />
              See it as staff do
            </Button>
          )}
        </BuilderSection>
      }
    >
      <ReviewCard step={0} valid={sectionValidity[0]} onEdit={onEditSection}>
        <div className="flex min-w-0 flex-col gap-0.5">
          {audit && <span className="t-meta font-semibold text-text-secondary">Audit</span>}
          <span className={cn('break-words t-card font-display font-semibold', name.trim() ? 'text-text' : 'text-text-muted')}>{name.trim() || 'No name yet'}</span>
          <span className="break-words text-sm text-text-muted">{description.trim() || 'No description'}</span>
        </div>
      </ReviewCard>

      <ReviewCard step={1} valid={sectionValidity[1]} onEdit={onEditSection}>
        <ScheduleSummary {...schedule} storeNames={storeNames} />
        {exhibitions.length > 0 && (
          <ul aria-label="Exhibitions" className="flex flex-col divide-y divide-border/40 border-t border-border/40">
            {exhibitions.map((e, i) => (
              <li key={i} className="flex min-w-0 items-start justify-between gap-3 py-2 last:pb-0">
                <span className="flex min-w-0 flex-col">
                  <span className="line-clamp-2 text-sm font-medium text-text">{e.location.trim() || `Exhibition ${i + 1}`}</span>
                  <span className="t-meta text-text-muted">{[e.venue.trim(), e.venueClass.trim() && `Class ${e.venueClass.trim()}`].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="shrink-0 text-sm tabular-nums text-text-secondary">{formatRangeDays(e.start, e.end)}</span>
              </li>
            ))}
          </ul>
        )}
      </ReviewCard>

      <ReviewCard step={2} valid={sectionValidity[2]} onEdit={onEditSection} hint={questionHint}>
        {named.length === 0 ? <p className="text-sm text-text-muted">No questions yet.</p> : <QuestionList items={named} />}
      </ReviewCard>

      <ReviewCard step={3} valid={sectionValidity[3]} onEdit={onEditSection} hint={!audit && activeReviewers.length > 0 ? plural(activeReviewers.length, 'approver') : undefined}>
        {audit ? <p className="text-sm text-text-muted">Not needed. The marks are final once it is sent in.</p> : (
          <>
            {everyone.isError && <InlineError message="We couldn’t load the people." onRetry={() => everyone.refetch()} />}
            {activeReviewers.length > 0 ? <SelectedPeopleChips ids={activeReviewers} label="People who can approve" /> : <p className="text-sm text-text-muted">No one extra. Any PC or Admin can approve it.</p>}
            {droppedReviewers > 0 && <ScheduleNote tone="danger">{peopleCount(droppedReviewers)} no longer active will be left out.</ScheduleNote>}
          </>
        )}
      </ReviewCard>

      <ReviewCard
        step={4}
        valid={sectionValidity[4]}
        onEdit={onEditSection}
        hint={keptAssignees.length > 0 ? copiesText(responseMode, keptAssignees.length, storeIds.length) : undefined}
      >
        {storeUsers.isError && <InlineError message="We couldn’t load the people." onRetry={() => storeUsers.refetch()} />}
        {keptAssignees.length > 0 ? <SelectedPeopleChips ids={keptAssignees} label="People who fill it in" groupByDepartment /> : <p className="text-sm text-text-muted">Nobody yet. It stays a draft until you add people.</p>}
        {droppedAssignees > 0 && <ScheduleNote tone="danger">{peopleCount(droppedAssignees)} not in the selected stores will be left out.</ScheduleNote>}
      </ReviewCard>

      {previewOpen && <ChecklistPreviewSheet open onClose={() => setPreviewOpen(false)} name={name} itemDrafts={itemDrafts} />}
    </BuilderColumns>
  );
};
