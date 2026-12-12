import { Fragment, useId, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, ChevronDown, Flag, Smartphone, CalendarClock } from 'lucide-react';
import { Button, IconChip, InlineError, NoticeBanner, Skeleton, formatWeekdays } from '../../../../../components';
import { cn } from '@/lib/utils';
import { useStoresQuery, useAssignableUsersQuery } from '../../../hook';
import { RECURRENCE_LABEL, formatDate } from '../../../checklistDisplay';
import { SelectedPeopleChips } from '../../form/SelectedPeopleChips';
import { RESPONSE_MODE_LABEL } from '../../form/formConstants';
import { questionTypeOf, shortQuestionLabel } from '../questionTypes';
import { useEmbeddedBuilder } from '../embeddedBuilder';
import { WindowTimeline } from '../WindowTimeline';
import { isOvernightWindow } from '../scheduleWindow';
import { pickedLabel } from '../scheduleSummary';
import { formatRangeDays, rosterRunDays, type ExhibitionDraft } from '../exhibitionRange';
import { EXHIBITION_RESET_COPY } from '../exhibitionReset';
import { DEFAULT_EARLY_DAYS, DEFAULT_LATE_DAYS, dueWindowSentence, monthlyDueLabel } from '../dueWindow';
import { ChecklistPreviewSheet } from '../ChecklistPhonePreview';
import { RECURRENCE_REGISTRY, isDatedRecurrence } from '../../../recurrenceRegistry';
import { STEPS } from '../builderModel';
import type { ItemDraft } from '../../itemDraft';
import type { ChecklistExhibitionReset, ChecklistRecurrence, ChecklistResponseMode } from '../../../../../api/checklistDefinitions';

interface BuilderReviewStepProps {
  name: string;
  description: string;
  storeIds: string[];
  recurrence: ChecklistRecurrence;
  startDate: string;
  opensTime: string;
  cutoffTime: string;
  lateUntilTime: string;
  activeWeekdays: number[];
  occurrenceDays: number[];
  endDate?: string;
  exhibitions?: ExhibitionDraft[];
  exhibitionReset?: ChecklistExhibitionReset;
  earlyDays?: number;
  lateDays?: number;
  includeOnLeave?: boolean;
  responseMode: ChecklistResponseMode;
  itemDrafts: ItemDraft[];
  assigneeIds: string[];
  reviewerIds: string[];
  sectionValidity: readonly [boolean, boolean, boolean, boolean, boolean];
  hasPeople: boolean;
  hideSubmit?: boolean;
  onEditSection: (stepIndex: number) => void;
  canSubmit: boolean;
  isSubmitting: boolean;
  isEditing: boolean;
  isActive?: boolean;
  onSubmit: () => void;
  submitError?: string;
  onReloadLatest?: () => void;
}

const SECTIONS = STEPS.slice(0, -1);

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const unitLabel = (n: number, one: string, many: string) => (n === 1 ? one : many);
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const formatStart = (value: string) => {
  if (!value) return 'No date set';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : formatDate(d.toISOString());
};

const clock = (value: string) => {
  const [h, m] = value.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}` : value;
};

const ReviewCard = ({ label, valid, onEdit, summary, aside, children }: {
  label: string;
  valid: boolean;
  onEdit: () => void;
  summary?: string;
  aside?: ReactNode;
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(!valid);
  const bodyId = useId();
  return (
    <section aria-label={label} className={cn('flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-surface', valid ? 'border-border/60' : 'border-warning/50')}>
      <header
        className={cn(
          'flex items-center justify-between gap-3 px-4 py-2 sm:pt-4 sm:pb-0',
          !valid && 'bg-warning/8 sm:pb-3',
        )}
      >
        <span className="flex min-w-0 flex-1 items-center">
          <h3 className="min-w-0 flex-1 font-display text-text">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls={bodyId}
              className="flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:pointer-events-none sm:min-h-0 sm:cursor-default"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate t-card font-bold">{label}</span>
                {summary && !open && <span className="truncate t-meta font-medium text-text-muted sm:hidden">{summary}</span>}
              </span>
              <ChevronDown size={16} strokeWidth={2.25} aria-hidden="true" className={cn('shrink-0 text-text-muted transition-transform duration-200 ease-out sm:hidden', open && 'rotate-180')} />
            </button>
          </h3>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {aside && <span className="hidden sm:flex">{aside}</span>}
          {!valid && <IconChip icon={false} label="Needs attention" labelClassName="text-warning" />}
          <Button
            variant="outline"
            size="sm"
            onClick={onEdit}
            aria-label={`Edit ${label}`}
            className="border-primary-500/40 px-3 text-primary-700 transition-colors duration-200 hover:border-primary-500/70 hover:bg-primary-500/10 dark:text-primary-300 pointer-coarse:h-11"
          >
            Edit
          </Button>
        </span>
      </header>
      <div id={bodyId} className={cn('flex flex-1 flex-col gap-4 px-4 pb-4 pt-2 sm:pt-4', !open && 'max-sm:hidden')}>{children}</div>
    </section>
  );
};

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1.5 border-b border-border/40 py-2.5 first:pt-0 last:border-0 last:pb-0 sm:grid sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:items-start sm:gap-4">
    <dt className="flex min-h-7 items-center t-meta font-display font-medium text-text-muted">{label}</dt>
    <dd className="min-w-0 text-sm font-display text-text">{children}</dd>
  </div>
);

const PILL_TONE = {
  warning: 'bg-alert text-white',
  success: 'bg-success/10 text-success',
  neutral: 'bg-surface-hover text-text-secondary',
} as const;

const OUTCOME_TONE = {
  warning: { border: 'border-warning/50' },
  success: { border: 'border-success/40' },
  neutral: { border: 'border-border/60' },
} as const;

export const BuilderReviewStep = ({
  name, description, storeIds, recurrence, startDate, opensTime, cutoffTime, lateUntilTime, activeWeekdays, occurrenceDays, endDate = '', exhibitions = [], exhibitionReset = 'EXHIBITION', earlyDays = DEFAULT_EARLY_DAYS, lateDays = DEFAULT_LATE_DAYS, includeOnLeave = false, responseMode,
  itemDrafts, assigneeIds, reviewerIds, sectionValidity, hasPeople, hideSubmit = false, onEditSection, canSubmit, isSubmitting,
  isEditing, isActive, onSubmit, submitError, onReloadLatest,
}: BuilderReviewStepProps) => {
  const embedded = useEmbeddedBuilder();
  const storesQuery = useStoresQuery();
  const storeUsers = useAssignableUsersQuery(undefined, undefined, storeIds);
  const everyone = useAssignableUsersQuery();
  const [previewOpen, setPreviewOpen] = useState(false);

  const storeNames = useMemo(
    () => storeIds.map((id) => storesQuery.data?.find((s) => s.id === id)?.name ?? 'Store'),
    [storesQuery.data, storeIds],
  );
  const named = useMemo(() => itemDrafts.filter((d) => d.label.trim()), [itemDrafts]);
  const stats = useMemo(() => ({
    proof: named.filter((d) => Number(d.requiredImageCount) > 0).length,
    live: named.filter((d) => Number(d.requiredImageCount) > 0 && d.requiresLivePhoto).length,
    rules: named.reduce((n, d) => n + d.yesActions.length + d.noActions.length, 0),
    critical: named.filter((d) => d.isCritical).length,
    sections: new Set(named.map((d) => d.section).filter(Boolean)).size,
  }), [named]);

  const activeIds = useMemo(() => new Set((everyone.data ?? []).map((u) => u.id)), [everyone.data]);
  const storeIdsSet = useMemo(() => new Set((storeUsers.data ?? []).map((u) => u.id)), [storeUsers.data]);
  const activeReviewers = everyone.data ? reviewerIds.filter((id) => activeIds.has(id)) : reviewerIds;
  const droppedReviewers = everyone.data ? reviewerIds.length - activeReviewers.length : 0;
  const keptAssignees = storeUsers.data ? assigneeIds.filter((id) => storeIdsSet.has(id)) : assigneeIds;
  const droppedAssignees = storeUsers.data ? assigneeIds.length - keptAssignees.length : 0;

  const problems = sectionValidity.map((valid, index) => (valid ? null : index)).filter((i): i is number => i !== null);
  const ready = problems.length === 0;
  const outcome = !ready
    ? { tone: 'warning' as const, title: `${plural(problems.length, 'step needs', 'steps need')} attention`, pill: 'Needs attention', text: 'Fix the highlighted steps, then save.' }
    : hasPeople
      ? { tone: 'success' as const, title: isEditing ? 'Ready to save' : 'Ready to go live', pill: 'Ready', text: isEditing ? 'Your changes are checked and ready.' : 'Everything is filled in. Creating it starts today’s runs for the people you picked.' }
      : { tone: 'neutral' as const, title: 'Ready to save as a draft', pill: 'Draft', text: 'Nobody is assigned, so nothing runs yet. Add people later and it goes live by itself.' };

  const copies = keptAssignees.length === 0 ? 0 : responseMode === 'PER_USER' ? keptAssignees.length : responseMode === 'SHARED' ? Math.max(1, storeIds.length) : null;
  const overnight = isOvernightWindow(opensTime, cutoffTime);
  const hasRoster = recurrence === 'DAILY' && exhibitions.length > 0;

  const effects: { text: string }[] = [];
  if (isEditing && isActive !== undefined) {
    if (isActive && !hasPeople) effects.push({ text: 'Nobody is assigned, so saving makes this a draft. Unstarted runs for today are removed; started runs stay.' });
    else if (isActive) effects.push({ text: 'Unstarted runs for today are rebuilt. Started runs keep their answers and get your changes. Runs sent for review or approved stay as they are.' });
    else if (hasPeople) effects.push({ text: 'This checklist is off and people are picked. Saving turns it on and creates today’s run for them.' });
    else effects.push({ text: 'This checklist stays a draft until you assign people.' });
  }
  if (hasPeople && copies !== null) effects.push({ text: `${plural(copies, 'copy', 'copies')} each time it comes round (${RESPONSE_MODE_LABEL[responseMode].toLowerCase()}).` });
  if (hasPeople && copies === null) effects.push({ text: `One copy per department among the ${plural(keptAssignees.length, 'person', 'people')} picked.` });
  if (lateUntilTime) effects.push({ text: `Staff who miss the closing time can still fill it until ${clock(lateUntilTime)}. It counts as filled late.` });

  const tiles = [
    { label: unitLabel(named.length, 'question', 'questions'), value: named.length },
    { label: unitLabel(storeIds.length, 'store', 'stores'), value: storeIds.length },
    { label: unitLabel(keptAssignees.length, 'person', 'people'), value: keptAssignees.length },
    { label: unitLabel(activeReviewers.length, 'reviewer', 'reviewers'), value: activeReviewers.length },
  ];

  return (
    <div className="flex w-full flex-col gap-4">
      <section
        aria-label="Readiness"
        className={cn(
          embedded ? 'flex flex-col gap-3 rounded-xl border bg-surface p-3.5' : 'flex flex-col gap-4 rounded-2xl border bg-surface p-4 sm:p-5',
          OUTCOME_TONE[outcome.tone].border,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className={cn('min-w-0 font-display font-bold text-text', embedded ? 't-card' : 't-section')}>{outcome.title}</h3>
          <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 t-meta font-display font-semibold', PILL_TONE[outcome.tone])}>
            {outcome.pill}
          </span>
        </div>
        {(!embedded || !ready) && <p className="text-sm font-display leading-relaxed text-text-secondary">{outcome.text}</p>}

        {!ready && (
          <ol aria-label="Steps to fix" className="flex flex-wrap gap-2">
            {problems.map((index) => (
              <li key={SECTIONS[index].label}>
                <button
                  type="button"
                  onClick={() => onEditSection(index)}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-warning/50 bg-warning/10 px-3 t-meta font-display font-semibold text-warning outline-none transition-colors duration-150 hover:border-warning focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:min-h-8"
                >
                  Fix {SECTIONS[index].label}
                </button>
              </li>
            ))}
          </ol>
        )}

        <dl aria-label="At a glance" className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/60 bg-border/60 sm:grid-cols-4", embedded && "hidden")}>
          {tiles.map((tile) => (
            <div key={tile.label} className="flex flex-col gap-1.5 bg-surface p-3 sm:p-4">
              <dt className="t-meta font-display font-medium text-text-muted">{capitalize(tile.label)}</dt>
              <dd className="t-stat font-display leading-none tabular-nums text-text">{tile.value}</dd>
            </div>
          ))}
        </dl>

        {effects.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-border/60 pt-4">
            <span className="t-meta font-display font-semibold text-text-secondary">What happens when you save</span>
            <ul className="flex list-disc flex-col gap-1.5 pl-4 marker:text-text-light">
              {effects.map((effect) => (
                <li key={effect.text} className="t-meta font-display leading-relaxed text-text-secondary">{effect.text}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <ReviewCard label="Basics" valid={sectionValidity[0]} onEdit={() => onEditSection(0)} summary={name.trim() || 'Untitled checklist'}>
            <dl className="flex flex-col">
              <Row label="Name">
                <span className="font-bold break-words">{name.trim() || <span className="font-medium italic text-text-muted">Untitled checklist</span>}</span>
              </Row>
              <Row label="Description">
                <span className="leading-relaxed text-text-secondary">
                  {description.trim() || <span className="italic text-text-muted">No description provided.</span>}
                </span>
              </Row>
            </dl>
          </ReviewCard>

          <ReviewCard
            label="Schedule"
            valid={sectionValidity[1]}
            onEdit={() => onEditSection(1)}
            summary={storeIds.length === 0 ? 'No stores selected' : `${plural(storeIds.length, 'store', 'stores')} · ${RECURRENCE_LABEL[recurrence] ?? recurrence}`}
          >
            <dl className="flex flex-col">
              <Row label="Stores">
                {storeIds.length === 0 ? (
                  <span className="t-meta font-display font-medium text-warning">No stores selected</span>
                ) : storesQuery.isPending ? (
                  <Skeleton className="h-7 w-40 rounded-full" />
                ) : (
                  <ul className="flex flex-wrap gap-1.5">
                    {storeNames.map((storeName, i) => <li key={`${storeName}-${i}`}><IconChip icon={false} label={storeName} /></li>)}
                  </ul>
                )}
              </Row>
              {hasRoster ? (
                <>
                  <Row label="Runs">
                    <ul className="flex flex-wrap gap-1.5" aria-label="When it runs">
                      <li><IconChip icon={false} label={EXHIBITION_RESET_COPY[exhibitionReset].repeats} /></li>
                      <li><IconChip icon={false} label={plural(rosterRunDays(exhibitions, activeWeekdays), 'run day', 'run days')} labelClassName="tabular-nums" /></li>
                      {includeOnLeave && <li><IconChip icon={false} label="Leave and travel still fill" /></li>}
                    </ul>
                  </Row>
                  <Row label={`Exhibitions (${exhibitions.length})`}>
                    <ul className="flex flex-col divide-y divide-border/40" aria-label="Exhibitions">
                      {exhibitions.map((e, i) => (
                        <li
                          key={i}
                          className="flex min-w-0 items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                          title={e.venue.trim() || undefined}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <CalendarClock size={14} className="shrink-0 text-text-light" aria-hidden="true" />
                            <span className="min-w-0 truncate font-medium">{e.location.trim() || `Exhibition ${i + 1}`}</span>
                            {e.venueClass.trim() && <span className="shrink-0 t-meta text-text-muted">Class {e.venueClass.trim()}</span>}
                          </span>
                          <span className="shrink-0 t-meta tabular-nums text-text-secondary">{formatRangeDays(e.start, e.end)}</span>
                        </li>
                      ))}
                    </ul>
                  </Row>
                  <Row label="Open">
                    <span className="text-text-secondary">{EXHIBITION_RESET_COPY[exhibitionReset].window}</span>
                  </Row>
                </>
              ) : (
                <>
                  <Row label="When it runs">
                    <ul className="flex flex-wrap gap-1.5" aria-label="When it runs">
                      <li><IconChip icon={false} label={`${RECURRENCE_LABEL[recurrence] ?? recurrence}${recurrence === 'DAILY' ? ` · ${formatWeekdays(activeWeekdays)}` : ''}${RECURRENCE_REGISTRY[recurrence].picker ? ` · ${pickedLabel(recurrence, occurrenceDays)}` : ''}${recurrence === 'MONTHLY' ? ` · Due ${monthlyDueLabel(occurrenceDays).toLowerCase()}` : ''}`} /></li>
                      <li><IconChip icon={false} label={`${recurrence === 'ONE_TIME' ? 'Due' : 'Starts'} ${formatStart(startDate)}`} /></li>
                      {recurrence === 'DAILY' && endDate && <li><IconChip icon={false} label={`Ends ${formatStart(endDate)}`} /></li>}
                      {includeOnLeave && <li><IconChip icon={false} label="Leave and travel still fill" /></li>}
                      {overnight && <li><IconChip icon={false} label="Closes next morning" /></li>}
                    </ul>
                  </Row>
                  {isDatedRecurrence(recurrence) ? (
                    <Row label="Early and late">
                      <span className="text-text-secondary">{dueWindowSentence(earlyDays, lateDays)}</span>
                    </Row>
                  ) : (
                    <Row label="Opens and closes">
                      <WindowTimeline opensTime={opensTime} cutoffTime={cutoffTime} lateUntilTime={lateUntilTime} />
                    </Row>
                  )}
                </>
              )}
            </dl>
          </ReviewCard>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <ReviewCard
            label="Reviewers"
            valid={sectionValidity[3] ?? true}
            onEdit={() => onEditSection(3)}
            summary={activeReviewers.length === 0 ? 'No extra reviewers' : plural(activeReviewers.length, 'reviewer', 'reviewers')}
          >
            <dl className="flex flex-col">
              <Row label="Reviewers">
                <div className="flex flex-col gap-2">
                  {reviewerIds.length === 0 ? (
                    <span className="text-text-muted">No one extra picked. Only PC and Admin can review.</span>
                  ) : everyone.isPending ? (
                    <Skeleton className="h-8 w-48 rounded-full" />
                  ) : everyone.isError ? (
                    <InlineError message="We couldn't load the people." onRetry={() => everyone.refetch()} />
                  ) : (
                    <SelectedPeopleChips ids={activeReviewers} label="Reviewers" />
                  )}
                  {droppedReviewers > 0 && (
                    <p className="flex items-center gap-1.5 t-meta font-display font-medium text-warning">
                      <AlertTriangle size={13} className="shrink-0" aria-hidden="true" />
                      {plural(droppedReviewers, 'person is', 'people are')} no longer active and will be left out.
                    </p>
                  )}
                </div>
              </Row>
            </dl>
          </ReviewCard>

          <ReviewCard
            label="Assign"
            valid={sectionValidity[4] ?? true}
            onEdit={() => onEditSection(4)}
            summary={keptAssignees.length === 0 ? 'Nobody yet' : `${plural(keptAssignees.length, 'person', 'people')} · ${RESPONSE_MODE_LABEL[responseMode]}`}
            aside={<IconChip icon={false} label={RESPONSE_MODE_LABEL[responseMode]} />}
          >
            <dl className="flex flex-col">
              <Row label="People">
                <div className="flex flex-col gap-2">
                  {storeUsers.isPending && assigneeIds.length > 0 ? (
                    <Skeleton className="h-8 w-48 rounded-full" />
                  ) : storeUsers.isError ? (
                    <InlineError message="We couldn't load the people." onRetry={() => storeUsers.refetch()} />
                  ) : keptAssignees.length === 0 ? (
                    <span className="font-medium text-warning">Nobody yet. It is saved as a draft and goes live when you add people.</span>
                  ) : (
                    <SelectedPeopleChips ids={keptAssignees} label="Assigned people" groupByDepartment />
                  )}
                  {droppedAssignees > 0 && (
                    <p className="flex items-center gap-1.5 t-meta font-display font-medium text-warning">
                      <AlertTriangle size={13} className="shrink-0" aria-hidden="true" />
                      {plural(droppedAssignees, 'person is', 'people are')} not in the selected stores and will be left out.
                    </p>
                  )}
                </div>
              </Row>
            </dl>
          </ReviewCard>
        </div>

        <ReviewCard
          label="Questions"
          valid={sectionValidity[2]}
          onEdit={() => onEditSection(2)}
          summary={named.length === 0 ? 'No questions yet' : plural(named.length, 'question', 'questions')}
          aside={<IconChip icon={false} label={plural(named.length, 'question', 'questions')} labelClassName="tabular-nums" />}
        >
          {named.length === 0 ? (
            <p className="py-3 text-center t-meta font-display italic text-text-muted">You haven’t added any questions yet.</p>
          ) : (
            <>
              <dl className="hidden flex-col sm:flex">
                <Row label="Summary">
                  <ul className="flex flex-wrap gap-1.5" aria-label="Question summary">
                    {stats.proof > 0 && <li><IconChip icon={false} label={`${plural(stats.proof, 'photo question', 'photo questions')}${stats.live > 0 ? `, ${stats.live} live` : ''}`} /></li>}
                    {stats.rules > 0 && <li><IconChip icon={false} label={plural(stats.rules, 'rule', 'rules')} /></li>}
                    {stats.critical > 0 && <li><IconChip icon={false} label={`${stats.critical} critical`} /></li>}
                    {stats.sections > 0 && <li><IconChip icon={false} label={plural(stats.sections, 'section', 'sections')} /></li>}
                  </ul>
                </Row>
              </dl>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreviewOpen(true)}
                className="self-start gap-1.5 pointer-coarse:h-11"
              >
                <Smartphone size={13} aria-hidden />
                See it as staff do
              </Button>
              <ol aria-label="Questions in order" className={cn('flex flex-col', !embedded && 'max-h-72 overflow-y-auto pr-1')}>
                {named.map((item, index) => {
                  const type = questionTypeOf(item);
                  const startsSection = !!item.section && item.section !== named[index - 1]?.section;
                  return (
                    <Fragment key={item.key}>
                      {startsSection && (
                        <li className={cn('flex items-center gap-1.5 pb-1.5 t-meta font-display font-semibold text-text-muted', index > 0 && 'pt-3')}>
                          <span className="min-w-0 truncate">{item.section}</span>
                        </li>
                      )}
                      <li className="flex items-center gap-3 border-b border-border/40 py-2 last:border-0">
                        <span className="w-5 shrink-0 t-meta font-display font-semibold tabular-nums text-text-light">{index + 1}</span>
                        <span className="min-w-0 flex-1 line-clamp-2 text-sm font-display font-medium leading-snug text-text" title={item.label}>{item.label}</span>
                        {item.isCritical && <Flag size={13} className="shrink-0 text-danger" aria-label="Critical" />}
                        <IconChip icon={false} label={shortQuestionLabel(type)} title={type.label} className="shrink-0" />
                      </li>
                    </Fragment>
                  );
                })}
              </ol>
            </>
          )}
        </ReviewCard>
      </div>

      {submitError && <InlineError message={submitError} />}
      {submitError && onReloadLatest && (
        <Button variant="outline" size="sm" className="self-start" onClick={onReloadLatest}>
          Load the latest version
        </Button>
      )}

      {!hideSubmit && (
        <div className="flex flex-col gap-3 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-end">
          {!canSubmit && (
            <NoticeBanner tone="warning" icon={AlertTriangle} className="sm:flex-1">Fix the steps marked above, then save.</NoticeBanner>
          )}
          <Button variant="primary" onClick={onSubmit} isLoading={isSubmitting} disabled={!canSubmit} className="w-full sm:w-auto pointer-coarse:h-11">
            {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : hasPeople ? 'Create checklist' : 'Save as draft'}
          </Button>
        </div>
      )}

      {previewOpen && (
        <ChecklistPreviewSheet open onClose={() => setPreviewOpen(false)} name={name} itemDrafts={itemDrafts} />
      )}
    </div>
  );
};
