import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router';
import { motion, useReducedMotion } from 'framer-motion';
import { toast } from 'sonner';
import { ArrowLeft, ClipboardX, Smartphone } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  EmptyState, IconChip, InlineError, PANEL_CLASS,
  Segmented,
} from '../../../../components';
import { useConfirm } from '@/components/confirmDialog';
import { ApiError } from '../../../../api/http';
import { userApi } from '../../../../api/users';
import {
  useChecklistDefinitionQuery,
  useCreateChecklistDefinitionMutation,
  useUpdateChecklistDefinitionMutation,
  useChecklistTemplatesQuery,
  useAssignableUsersQuery,
} from '../../hook';
import { useDraftsQuery, useSaveDraftMutation } from '../../../drafts/hook';
import { draftApi } from '../../../../api/drafts';
import { ChecklistDetailsFields } from '../form/ChecklistDetailsFields';
import { ImportFromTemplateField } from '../form/ImportFromTemplateField';
import { BuilderQuestionsAside } from './BuilderQuestionsAside';
import { ChecklistPreviewSheet } from './ChecklistPhonePreview';
import { useStorePeople, splitByVisible, peopleCount } from './useStorePeople';
import { revealAfterRender, questionFieldOf } from './reveal';
import { definitionState, STATE_LABEL } from '../definitionState';
import { BuilderSchedulePanel } from './BuilderSchedulePanel';
import { canOfferLateWindow, hasScheduleTimeMismatch, isDateBeforeToday, isTimedRecurrence, lateWindowProblem } from './scheduleWindow';
import { PICKER_SIZE, RECURRENCE_REGISTRY } from '../../recurrenceRegistry';
import { BuilderAssignPanel } from './BuilderAssignPanel';
import { BuilderQuickAdd } from './BuilderQuickAdd';
import { BuilderReviewersPanel } from './BuilderReviewersPanel';
import { BuilderStepper } from './wizard/BuilderStepper';
import { BuilderStepFrame } from './wizard/BuilderStepFrame';
import { BuilderReviewStep } from './wizard/BuilderReviewStep';
import { BuilderFooter } from './wizard/BuilderFooter';
import { EmbeddedBuilderContext } from './embeddedBuilder';
import { BuilderHeader } from './BuilderHeader';
import { rangeProblem, rosterEnvelope, rosterFromPayload, rosterProblem, rosterToPayload, summariseRange, type ExhibitionDraft } from './exhibitionRange';
import { BuilderSkeleton } from './BuilderSkeleton';
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard';
import {
  ALL_WEEKDAYS, DEFAULT_WORKING_WEEKDAYS, STEPS, STEP_BLOCK_REASON, BLANK_SNAPSHOT, snapshotKey, DEFAULT_OPENS_TIME, DEFAULT_CUTOFF_TIME, DEFAULT_LATE_UNTIL_TIME,
  toItemDraft, copiedChecklistName, buildItemPayloads, firstItemProblem, type BuilderSnapshot,
} from './builderModel';
import { todayPeriodBoundIso, RECURRENCE_LABEL } from '../../checklistDisplay';

const orgTodayKey = () => todayPeriodBoundIso().slice(0, 10);
import { emptyItemDraft, type ItemDraft } from '../ChecklistDefinitionItemDraftRow';
import { normalizeItemOrder, cloneItemDraft, MAX_CHECKLIST_ITEMS } from '../itemSections';
import { BuilderItemsList } from './BuilderItemsList';
import type { ChecklistDefinition, ChecklistRecurrence, ChecklistScoringMode, ChecklistIcon, ChecklistResponseMode } from '../../../../api/checklistDefinitions';

/** Quick, decelerating: the shared 150-200ms curve for step changes. */
const STEP_EASE: [number, number, number, number] = [0.2, 0, 0, 1];

interface ChecklistBuilderProps {
  /** Set when the builder opens inside a dialog on the list page. The route supplies it otherwise. */
  definitionId?: string;
  /** Set when embedded: called instead of navigating away, once the builder saves or leaves. */
  onDone?: () => void;
  /** Inside a dialog: the dialog body scrolls, so the header and footer stick to it instead of the page. */
  embedded?: boolean;
}

export const ChecklistBuilder = ({ definitionId: embeddedId, onDone, embedded = false }: ChecklistBuilderProps = {}) => {
  const { definitionId: routeId } = useParams();
  const definitionId = embeddedId ?? routeId;
  const isEditing = !!definitionId;
  const navigate = useNavigate();
  const leave = (path: string) => {
    if (onDone) onDone();
    else navigate(path);
  };
  const shouldReduceMotion = useReducedMotion();
  const [searchParams] = useSearchParams();
  const copyFromId = isEditing ? '' : searchParams.get('copyFrom') ?? '';
  const isCopying = !!copyFromId;

  const { data: existing, isPending: isLoadingExisting, isError: loadError, error: loadErrorObj, refetch: refetchExisting } = useChecklistDefinitionQuery(definitionId ?? '');
  const isDeleted = loadErrorObj instanceof ApiError && loadErrorObj.status === 404;
  const { data: copySource, isPending: isLoadingCopy, isError: copyFailed, error: copyErrorObj, refetch: refetchCopy } = useChecklistDefinitionQuery(copyFromId);
  const copySourceDeleted = copyErrorObj instanceof ApiError && copyErrorObj.status === 404;
  const { data: templates } = useChecklistTemplatesQuery();
  const createDefinition = useCreateChecklistDefinitionMutation();
  const updateDefinition = useUpdateChecklistDefinitionMutation();
  const mutation = isEditing ? updateDefinition : createDefinition;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState<ChecklistIcon>('store');
  const [storeIds, setStoreIds] = useState<string[]>([]);
  const [recurrence, setRecurrence] = useState<ChecklistRecurrence>('DAILY');
  const [scoringMode, setScoringMode] = useState<ChecklistScoringMode>('RULE');
  const [startDate, setStartDate] = useState(orgTodayKey);
  const [opensTime, setOpensTime] = useState(DEFAULT_OPENS_TIME);
  const [cutoffTime, setCutoffTime] = useState(DEFAULT_CUTOFF_TIME);
  const [lateUntilTime, setLateUntilTime] = useState(DEFAULT_LATE_UNTIL_TIME);
  const [activeWeekdays, setActiveWeekdays] = useState<number[]>(DEFAULT_WORKING_WEEKDAYS);
  const [occurrenceDays, setOccurrenceDays] = useState<number[]>([]);
  const [endDate, setEndDate] = useState('');
  const [exhibitions, setExhibitions] = useState<ExhibitionDraft[]>([]);
  const [includeOnLeave, setIncludeOnLeave] = useState(false);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [responseMode, setResponseMode] = useState<ChecklistResponseMode>('SHARED');
  const [reviewerIds, setReviewerIds] = useState<string[]>([]);
  const [itemDrafts, setItemDrafts] = useState<ItemDraft[]>([]);
  const [sections, setSections] = useState<string[]>([]);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [activeQuestionKey, setActiveQuestionKey] = useState<string | null>(null);
  const [previewingAll, setPreviewingAll] = useState(false);
  const [step, setStep] = useState(() => {
    if (!definitionId) return 0;
    const wanted = STEPS.findIndex((st) => st.key === searchParams.get('step'));
    return wanted >= 0 ? wanted : STEPS.length - 1;
  });
  const [maxStepReached, setMaxStepReached] = useState(step);
  const [direction, setDirection] = useState<1 | -1>(1);
  const stepTopRef = useRef<HTMLDivElement>(null);
  const stepMountedRef = useRef(false);
  // Inside the dialog the body is the scroll container, so a new step opens at its top.
  useEffect(() => {
    if (!stepMountedRef.current) { stepMountedRef.current = true; return; }
    if (!embedded) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    stepTopRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  }, [step, embedded]);

  const goToStep = (index: number) => {
    setDirection(index > step ? 1 : -1);
    setStep(index);
    setMaxStepReached(m => Math.max(m, index));
  };

  const [hydratedId, setHydratedId] = useState<string | undefined>(undefined);
  const [copiedFromId, setCopiedFromId] = useState<string | undefined>(undefined);
  const [loadedVersion, setLoadedVersion] = useState<number | undefined>(undefined);

  const [reviewerDefaultApplied, setReviewerDefaultApplied] = useState(false);
  const [baseline, setBaseline] = useState(() => snapshotKey({ ...BLANK_SNAPSHOT, startDate: orgTodayKey() }));

  const draftParam = isEditing || isCopying ? '' : searchParams.get('draft') ?? '';
  const { data: savedDrafts } = useDraftsQuery('CHECKLIST', !!draftParam);
  const saveDraftMutation = useSaveDraftMutation('CHECKLIST');
  const [savedDraftId, setSavedDraftId] = useState<string | undefined>(draftParam || undefined);
  const [draftHydrated, setDraftHydrated] = useState(false);

  const applyDefinition = (def: ChecklistDefinition, asCopy: boolean) => {
    const nextName = asCopy ? copiedChecklistName(def.name) : def.name;
    const nextDescription = def.description?.trim() ?? '';
    const nextStartDate = asCopy && def.recurrence === 'ONE_TIME' ? '' : def.startDate.slice(0, 10);
    const weekdays = def.activeWeekdays ?? ALL_WEEKDAYS;
    const picked = def.occurrenceDays ?? [];
    const seenSections: string[] = [];
    for (const item of def.items) {
      if (item.section && !seenSections.includes(item.section)) seenSections.push(item.section);
    }
    const hydratedItemDrafts = normalizeItemOrder(
      def.items.map((item) => (asCopy ? cloneItemDraft(toItemDraft(item)) : toItemDraft(item))),
      seenSections,
    );
    setName(nextName);
    setDescription(nextDescription);
    setIcon(def.icon);
    setStoreIds(def.storeIds);
    setRecurrence(def.recurrence);
    setScoringMode(def.scoringMode ?? 'RULE');
    setStartDate(nextStartDate);
    setOpensTime(def.opensTime ?? '');
    setCutoffTime(def.cutoffTime ?? '');
    setLateUntilTime(def.lateUntilTime ?? '');
    setActiveWeekdays(weekdays);
    setOccurrenceDays(picked);
    setEndDate(def.endDate?.slice(0, 10) ?? '');
    setExhibitions(rosterFromPayload(def.exhibitionRanges));
    setIncludeOnLeave(def.includeOnLeave ?? false);
    setAssigneeIds(def.assigneeIds);
    setResponseMode(def.responseMode ?? 'SHARED');
    setReviewerIds(def.reviewerIds);
    setItemDrafts(hydratedItemDrafts);
    setSections(seenSections);
    if (seenSections.length > 0 && !hydratedItemDrafts.some((d) => !d.section)) {
      setActiveSection(seenSections[0]);
    }
    setBaseline(snapshotKey({
      name: nextName,
      description: nextDescription,
      icon: def.icon,
      storeIds: def.storeIds,
      recurrence: def.recurrence,
      scoringMode: def.scoringMode ?? 'RULE',
      startDate: nextStartDate,
      opensTime: def.opensTime ?? '',
      cutoffTime: def.cutoffTime ?? '',
      lateUntilTime: def.lateUntilTime ?? '',
      activeWeekdays: weekdays,
      occurrenceDays: picked,
      endDate: def.endDate?.slice(0, 10) ?? '',
      exhibitions: rosterFromPayload(def.exhibitionRanges),
      includeOnLeave: def.includeOnLeave ?? false,
      responseMode: def.responseMode ?? 'SHARED',
      assigneeIds: def.assigneeIds,
      reviewerIds: def.reviewerIds,
      itemDrafts: hydratedItemDrafts,
      sections: seenSections,
    }));
  };

  const draftToLoad = draftParam && !draftHydrated ? savedDrafts?.find((d) => d.id === draftParam) : undefined;
  if (draftToLoad) {
    setDraftHydrated(true);
    const p = draftToLoad.payload as Partial<BuilderSnapshot> & { step?: number };
    const restored: BuilderSnapshot = { ...BLANK_SNAPSHOT, ...p };
    setName(restored.name);
    setDescription(restored.description);
    setIcon(restored.icon);
    setStoreIds(restored.storeIds);
    setRecurrence(restored.recurrence);
    setScoringMode(restored.scoringMode ?? 'RULE');
    setStartDate(restored.startDate);
    setOpensTime(restored.opensTime);
    setCutoffTime(restored.cutoffTime);
    setLateUntilTime(restored.lateUntilTime);
    setActiveWeekdays(restored.activeWeekdays);
    setOccurrenceDays(restored.occurrenceDays);
    setEndDate(restored.endDate);
    setExhibitions(restored.exhibitions ?? []);
    setIncludeOnLeave(restored.includeOnLeave);
    setAssigneeIds(restored.assigneeIds);
    setResponseMode(restored.responseMode);
    setReviewerIds(restored.reviewerIds);
    setItemDrafts(restored.itemDrafts);
    setSections(restored.sections);
    if (restored.sections.length > 0 && !restored.itemDrafts.some((d) => !d.section)) {
      setActiveSection(restored.sections[0]);
    }
    setBaseline(snapshotKey(restored));
    const resumeAt = Math.min(Math.max(0, p.step ?? 0), STEPS.length - 1);
    setStep(resumeAt);
    setMaxStepReached(resumeAt);
    setReviewerDefaultApplied(true);
  }

  if (existing && hydratedId !== existing.id) {
    setHydratedId(existing.id);
    setLoadedVersion(existing.version);
    applyDefinition(existing, false);
  }
  if (copySource && copiedFromId !== copySource.id) {
    setCopiedFromId(copySource.id);
    applyDefinition(copySource, true);
  }

  const orgWideUsers = useAssignableUsersQuery(undefined, undefined, undefined, !isEditing && !isCopying);
  if (!isEditing && !isCopying && !reviewerDefaultApplied && orgWideUsers.data) {
    setReviewerDefaultApplied(true);
    const pcIds = orgWideUsers.data.filter(u => u.role === 'PC').map(u => u.id);
    if (pcIds.length && !reviewerIds.length) {
      setReviewerIds(pcIds);
      setBaseline(prev => snapshotKey({ ...(JSON.parse(prev) as BuilderSnapshot), reviewerIds: pcIds }));
    }
  }

  const liveRef = useRef<{ snapshot: BuilderSnapshot; baseline: string } | null>(null);
  useEffect(() => {
    liveRef.current = {
      snapshot: {
        name, description, icon, storeIds, recurrence, scoringMode, startDate, opensTime, cutoffTime, lateUntilTime, activeWeekdays, occurrenceDays, endDate, exhibitions, includeOnLeave,
        responseMode, assigneeIds, reviewerIds, itemDrafts, sections,
      },
      baseline,
    };
  });
  const isDirtyNow = useCallback(() => {
    const live = liveRef.current;
    return !!live && snapshotKey(live.snapshot) !== live.baseline;
  }, []);

  const justSavedRef = useRef(false);
  const markClean = () => {
    justSavedRef.current = true;
    setBaseline(snapshotKey({
      name, description, icon, storeIds, recurrence, scoringMode, startDate, opensTime, cutoffTime, lateUntilTime, activeWeekdays, occurrenceDays, endDate, exhibitions, includeOnLeave,
      responseMode, assigneeIds, reviewerIds, itemDrafts, sections,
    }));
  };

  const isDirty = snapshotKey({
    name, description, icon, storeIds, recurrence, scoringMode, startDate, opensTime, cutoffTime, lateUntilTime, activeWeekdays, occurrenceDays, endDate, exhibitions, includeOnLeave,
    responseMode, assigneeIds, reviewerIds, itemDrafts, sections,
  }) !== baseline;

  const people = useStorePeople(storeIds);
  const { storePersonIds, activePersonIds } = people;
  const refetchPeople = people.refetch;
  useEffect(() => {
    if (step === 3 || step === 4) refetchPeople();
  }, [step, refetchPeople]);
  useEffect(() => {
    justSavedRef.current = false;
  }, [definitionId, copyFromId]);

  const pruneToken = useRef(0);
  const handleStoreIdsChange = (ids: string[]) => {
    const removedAStore = storeIds.some((id) => !ids.includes(id));
    setStoreIds(ids);
    const token = ++pruneToken.current;
    if (!removedAStore || ids.length === 0) return;
    userApi.getAssignable(undefined, undefined, ids).then(({ data }) => {
      if (token !== pruneToken.current) return;
      const valid = new Set(data.map((u) => u.id));
      const live = liveRef.current?.snapshot;
      if (!live) return;
      const dropped = new Set<string>();
      for (const id of live.assigneeIds) if (!valid.has(id)) dropped.add(id);
      for (const d of live.itemDrafts) {
        if (d.itemType === 'AUDIT') for (const id of d.auditUserIds) if (!valid.has(id)) dropped.add(id);
      }
      if (dropped.size === 0) return;
      setAssigneeIds((prev) => prev.filter((id) => valid.has(id)));
      setItemDrafts((drafts) => drafts.map((d) => (
        d.itemType === 'AUDIT' && d.auditUserIds.some((id) => !valid.has(id))
          ? { ...d, auditUserIds: d.auditUserIds.filter((id) => valid.has(id)) }
          : d
      )));
      const left = live.assigneeIds.filter((id) => valid.has(id)).length;
      toast.info(`Removed ${peopleCount(dropped.size)} who ${dropped.size === 1 ? 'is' : 'are'} not in the selected stores`, left === 0 && live.assigneeIds.length > 0 ? { description: 'Nobody is left to fill it in, so saving makes it a draft.' } : undefined);
    }).catch(() => { });
  };

  const confirm = useConfirm();
  useUnsavedChangesGuard(isDirtyNow, justSavedRef);

  const updateDraft = useCallback((key: string, patch: Partial<ItemDraft>) =>
    setItemDrafts(drafts => drafts.map(d => (d.key === key ? { ...d, ...patch } : d))), [setItemDrafts]);

  const addItem = useCallback((patch: Partial<ItemDraft>): boolean => {
    if ((liveRef.current?.snapshot.itemDrafts.length ?? 0) >= MAX_CHECKLIST_ITEMS) {
      toast.error(`A checklist can have at most ${MAX_CHECKLIST_ITEMS} questions.`);
      return false;
    }
    const draft = { ...emptyItemDraft(), ...patch, section: activeSection };
    setItemDrafts(drafts => normalizeItemOrder([...drafts, draft], sections));
    toast.success('Question added');
    window.setTimeout(() => revealAfterRender(() => questionFieldOf(draft.key), false, 'center'), 80);
    return true;
  }, [activeSection, sections, setItemDrafts]);

  const draftsRef = useRef(itemDrafts);
  useEffect(() => {
    draftsRef.current = itemDrafts;
  });

  const removeItem = useCallback((key: string) => {
    const index = draftsRef.current.findIndex(d => d.key === key);
    if (index < 0) return;
    const removed = draftsRef.current[index];
    setItemDrafts(drafts => drafts.filter(d => d.key !== key));
    toast(removed.label.trim() ? `Removed "${removed.label.trim().slice(0, 40)}"` : 'Question removed', {
      duration: 6000,
      action: {
        label: 'Undo',
        onClick: () => setItemDrafts(drafts => (
          drafts.some(d => d.key === key) ? drafts : normalizeItemOrder([...drafts.slice(0, index), removed, ...drafts.slice(index)], sections)
        )),
      },
    });
  }, [sections, setItemDrafts]);

  const handleImportTemplate = (templateId: string) => {
    const template = templates?.find(t => t.id === templateId);
    if (!template) return;
    const kept = itemDrafts;
    const have = new Set(kept.map(d => d.label.trim().toLowerCase()).filter(Boolean));
    const fresh = template.items.filter(item => !have.has(item.label.trim().toLowerCase()));
    if (fresh.length < template.items.length) {
      toast.info(fresh.length === 0
        ? 'Every step of this template is already in the checklist.'
        : `Skipped ${template.items.length - fresh.length} steps that are already in the checklist.`);
    }
    const incoming = fresh.map(item => ({
      ...emptyItemDraft(),
      label: item.label,
      requiredImageCount: String(item.requiredImageCount),
      maxImageCount: item.maxImageCount != null ? String(item.maxImageCount) : '',
      requiresLivePhoto: item.requiresLivePhoto,
    }));
    const room = Math.max(0, MAX_CHECKLIST_ITEMS - kept.length);
    const taken = incoming.slice(0, room);
    if (taken.length < incoming.length) {
      toast.warning(taken.length === 0
        ? `Nothing imported: a checklist can have at most ${MAX_CHECKLIST_ITEMS} questions.`
        : `Added ${taken.length} of ${incoming.length} questions: a checklist can have at most ${MAX_CHECKLIST_ITEMS}.`);
    }
    setItemDrafts(normalizeItemOrder([...kept, ...taken], sections));

    const templateAssigneeIds = template.items.map(i => i.defaultAssigneeId).filter((id): id is string => !!id);
    if (templateAssigneeIds.length && storePersonIds) {
      setAssigneeIds(prev => [...new Set([...prev, ...splitByVisible(templateAssigneeIds, storePersonIds).shown])]);
    }
  };

  // A roster decides the checklist's own first and last day, so keep both in step as its rows change.
  const changeExhibitions = (rows: ExhibitionDraft[]) => {
    setExhibitions(rows);
    const envelope = rosterEnvelope(rows);
    if (!envelope) return;
    setStartDate(envelope.start);
    setEndDate(envelope.end);
  };

  const pickerOf = (value: ChecklistRecurrence) => RECURRENCE_REGISTRY[value].picker;
  const basicsValid = !!name.trim();
  const hasRoster = recurrence === 'DAILY' && exhibitions.length > 0;
  const timed = isTimedRecurrence(recurrence) && !hasRoster;
  const lateWindowOn = canOfferLateWindow(recurrence, opensTime, cutoffTime) && !!lateUntilTime;
  const pickedValid = !pickerOf(recurrence) || occurrenceDays.length === PICKER_SIZE;
  const endProblem = hasRoster ? rosterProblem(exhibitions) : recurrence === 'DAILY' && endDate ? rangeProblem(summariseRange(startDate, endDate, activeWeekdays)) : null;
  const endValid = endProblem === null;
  const scheduleValid = storeIds.length > 0 && !!startDate && pickedValid && endValid
    && (!timed || (!hasScheduleTimeMismatch(opensTime, cutoffTime) && lateWindowProblem(recurrence, opensTime, cutoffTime, lateUntilTime) === null));
  const itemProblem = firstItemProblem(itemDrafts, storePersonIds);
  const itemsValid = itemProblem === null;
  const visibleAssigneeCount = splitByVisible(assigneeIds, storePersonIds).shown.length;
  const hasPeople = visibleAssigneeCount > 0;
  const countOf = (n: number, one: string, many: string) => (n === 0 ? '' : `${n} ${n === 1 ? one : many}`);
  // Only questions with text get saved, so every count on screen uses the same number.
  const namedItemCount = itemDrafts.reduce((n, d) => (d.label.trim() ? n + 1 : n), 0);
  const stepItems = STEPS.map((st) => ({
    ...st,
    summary: {
      basics: name.trim(),
      schedule: [countOf(storeIds.length, 'store', 'stores'), exhibitions.length > 0 ? countOf(exhibitions.length, 'exhibition', 'exhibitions') : RECURRENCE_LABEL[recurrence] ?? recurrence].filter(Boolean).join(' · '),
      items: countOf(namedItemCount, 'question', 'questions'),
      reviewers: countOf(reviewerIds.length, 'reviewer', 'reviewers'),
      assign: countOf(visibleAssigneeCount, 'person', 'people'),
      review: '',
    }[st.key],
  }));
  const sectionValidity = useMemo(
    () => [basicsValid, scheduleValid, itemsValid, true, true] as const,
    [basicsValid, scheduleValid, itemsValid],
  );
  const canSubmit = sectionValidity.every(Boolean) && (people.isReady || !isEditing);
  const isStepValid = (index: number) => (index < sectionValidity.length ? sectionValidity[index] : true);
  const scheduleBlockReason = () => {
    const problems = [
      storeIds.length === 0 ? 'Pick at least one store' : null,
      startDate ? null : recurrence === 'ONE_TIME' ? 'Pick a due date' : 'Pick a start date',
      endProblem ?? (pickedValid ? null : `Pick exactly ${PICKER_SIZE} ${pickerOf(recurrence) === 'weekdays' ? 'weekdays' : 'dates'}`),
      timed && hasScheduleTimeMismatch(opensTime, cutoffTime) ? "Opening and closing can't be the same time" : null,
      timed ? lateWindowProblem(recurrence, opensTime, cutoffTime, lateUntilTime) : null,
    ];
    return `${problems.filter((p): p is string => !!p).map((p) => p.replace(/\.$/, '')).join('. ')}.`;
  };
  const blockReasonFor = (index: number) => {
    if (index === 1) return scheduleBlockReason();
    if (index === 2) return itemProblem?.message ?? '';
    return STEP_BLOCK_REASON[index] ?? '';
  };

  const handleRecurrenceChange = (next: ChecklistRecurrence) => {
    if (pickerOf(next) !== pickerOf(recurrence)) setOccurrenceDays([]);
    setRecurrence(next);
    if (next === 'ONE_TIME' && isDateBeforeToday(startDate)) setStartDate('');
    if (!isTimedRecurrence(next)) {
      setOpensTime('');
      setCutoffTime('');
      setLateUntilTime('');
    }
  };

  const handleNext = () => {
    if (isStepValid(step)) { goToStep(step + 1); return; }
    if (step === 0) revealAfterRender(() => document.getElementById('checklist-name'), true);
    else if (step === 2 && itemProblem?.key) {
      const key = itemProblem.key;
      revealAfterRender(() => questionFieldOf(key), true);
    }
  };

  const reloadLatest = () => {
    void confirm({
      title: 'Load the latest version?',
      description: 'Another admin saved this checklist first. Loading it replaces what you have here. Note down any changes you still need to make.',
      confirmLabel: 'Load latest',
      cancelLabel: 'Keep editing',
      variant: 'danger',
    }).then(async (ok) => {
      if (!ok) return;
      const fresh = await refetchExisting();
      if (!fresh.data) return;
      mutation.reset();
      setLoadedVersion(fresh.data.version);
      applyDefinition(fresh.data, false);
      toast.success('Loaded the latest version');
    });
  };

  const isConflict = mutation.error instanceof ApiError && mutation.error.status === 409;

  const saveAsDraft = () => {
    const payload: Record<string, unknown> = {
      name, description, icon, storeIds, recurrence, scoringMode, startDate, opensTime, cutoffTime, lateUntilTime, activeWeekdays, occurrenceDays, endDate, exhibitions, includeOnLeave,
      responseMode, assigneeIds, reviewerIds, itemDrafts, sections, step,
    };
    saveDraftMutation.mutate({ id: savedDraftId, title: name.trim() || 'Untitled checklist', payload }, {
      onSuccess: (saved) => {
        setSavedDraftId(saved.id);
        markClean();
        justSavedRef.current = false;
        toast.success('Draft saved', { description: 'Open it again from Drafts on the Recurring Checklists page.' });
      },
    });
  };

  const handleSubmit = async (options: { stay?: boolean } = {}) => {
    if (!canSubmit) return;
    if (isEditing && existing?.isActive && !hasPeople) {
      const ok = await confirm({
        title: 'Save as a draft?',
        description: "Nobody is assigned, so this checklist goes off everyone's list. Today's runs nobody started are removed. Runs already started stay.",
        confirmLabel: 'Save as draft',
        cancelLabel: 'Keep editing',
      });
      if (!ok) return;
    }
    const reviewersToSave = splitByVisible(reviewerIds, activePersonIds).shown;
    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      icon,
      storeIds,
      recurrence,
      startDate: new Date(startDate).toISOString(),
      opensTime: timed ? opensTime || undefined : undefined,
      cutoffTime: timed ? cutoffTime || undefined : undefined,
      lateUntilTime: lateWindowOn ? lateUntilTime : undefined,
      activeWeekdays: recurrence === 'DAILY' ? activeWeekdays : null,
      occurrenceDays: pickerOf(recurrence) ? occurrenceDays : null,
      endDate: recurrence === 'DAILY' && endDate ? new Date(endDate).toISOString() : null,
      exhibitionRanges: hasRoster ? rosterToPayload(exhibitions) : null,
      includeOnLeave,
      responseMode,
      assigneeIds: splitByVisible(assigneeIds, storePersonIds).shown,
      reviewerIds: reviewersToSave.length ? reviewersToSave : undefined,
      assigneeRoles: [],
      items: buildItemPayloads(itemDrafts, sections, storePersonIds),
    };

    if (isEditing) {
      if (loadedVersion == null) return;
      updateDefinition.mutate({ id: definitionId!, payload: { ...payload, version: loadedVersion } }, {
        onSuccess: ({ definition }) => {
          setLoadedVersion(definition.version);
          markClean();
          if (options.stay) {
            justSavedRef.current = false;
            return;
          }
          leave(`/admin/scheduled-checklists/${definition.id}`);
        },
      });
    } else {
      createDefinition.mutate(payload, {
        onSuccess: (created) => {
          markClean();
          if (savedDraftId) void draftApi.remove(savedDraftId).catch(() => undefined);
          leave(`/admin/scheduled-checklists/${created.id}`);
        },
      });
    }
  };

  if ((isEditing && isLoadingExisting) || (isCopying && isLoadingCopy)) return <BuilderSkeleton />;

  if ((isEditing && isDeleted) || (isCopying && copySourceDeleted)) {
    return (
      <div className="w-full p-4 sm:p-6">
        <EmptyState
          icon={ClipboardX}
          title="This checklist was deleted"
          description={`${isCopying ? "There's nothing left to copy." : "There's nothing left here to edit."} Its run history is still on the Checklist Compliance page if you need it.`}
          action={{ label: 'Back to Recurring Checklists', icon: ArrowLeft, onClick: () => leave('/admin/scheduled-checklists') }}
        />
      </div>
    );
  }

  if ((isEditing && (loadError || !existing)) || (isCopying && (copyFailed || !copySource))) {
    return (
      <div className="w-full p-4 sm:p-6">
        <InlineError
          message="We couldn't load this checklist. Try refreshing, or come back in a bit."
          onRetry={() => (isEditing ? refetchExisting() : refetchCopy())}
        />
      </div>
    );
  }

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <BuilderStepFrame stepIndex={step} stepCount={STEPS.length} icon={STEPS[step].icon} title="Basics" description="Give this checklist a name your team will recognize.">
            <div className="flex flex-col gap-5">
              <ChecklistDetailsFields
                name={name}
                onNameChange={setName}
                description={description}
                onDescriptionChange={setDescription}
                icon={icon}
                onIconChange={setIcon}
              />
            </div>
          </BuilderStepFrame>
        );
      case 1:
        return (
          <BuilderStepFrame stepIndex={step} stepCount={STEPS.length} icon={STEPS[step].icon} title="Schedule" description="Choose which stores run this checklist and how often.">
            <BuilderSchedulePanel
              storeIds={storeIds}
              onStoreIdsChange={handleStoreIdsChange}
              recurrence={recurrence}
              onRecurrenceChange={handleRecurrenceChange}
              startDate={startDate}
              onStartDateChange={setStartDate}
              opensTime={opensTime}
              onOpensTimeChange={setOpensTime}
              cutoffTime={cutoffTime}
              onCutoffTimeChange={setCutoffTime}
              lateUntilTime={lateUntilTime}
              onLateUntilTimeChange={setLateUntilTime}
              activeWeekdays={activeWeekdays}
              onActiveWeekdaysChange={setActiveWeekdays}
              occurrenceDays={occurrenceDays}
              onOccurrenceDaysChange={setOccurrenceDays}
              endDate={endDate}
              onEndDateChange={setEndDate}
              exhibitions={exhibitions}
              onExhibitionsChange={changeExhibitions}
              includeOnLeave={includeOnLeave}
              onIncludeOnLeaveChange={setIncludeOnLeave}
            />
            <div className="mt-4">
              <BuilderQuickAdd kinds={['store']} onStoreCreated={(store) => setStoreIds((prev) => (prev.includes(store.id) ? prev : [...prev, store.id]))} />
            </div>
          </BuilderStepFrame>
        );
      case 2:
        return (
          <BuilderStepFrame stepIndex={step} stepCount={STEPS.length} icon={STEPS[step].icon} title="Questions" description="Add the questions your team needs to answer or complete, in order.">
            <div className="flex flex-col gap-6">
              {/* How the answers are judged. An audit needs a distance, not a verdict, so its
                  ratings are added up instead of being called acceptable or not. */}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-border/60 bg-surface-hover/30 p-3">
                <span className="flex min-w-0 flex-col">
                  <span className="t-card font-display font-bold text-text">How this scores</span>
                  <span className="t-meta text-text-muted">
                    {scoringMode === 'POINTS'
                      ? 'Ratings are added up, so the checklist reaches a percentage out of the points on offer.'
                      : 'Each answer is judged against what you marked acceptable.'}
                  </span>
                </span>
                <Segmented
                  label="How this scores"
                  value={scoringMode}
                  onChange={setScoringMode}
                  options={[
                    { value: 'RULE', label: 'Acceptable answers' },
                    { value: 'POINTS', label: 'Points out of 100' },
                  ]}
                />
              </div>

              <ImportFromTemplateField templates={templates} onImport={handleImportTemplate} />
              <div className="grid grid-cols-1 xl:grid-cols-[19rem_1fr] gap-5 xl:gap-6 items-start">
                <BuilderQuestionsAside
                  onAdd={addItem}
                  storeIds={storeIds}
                  name={name}
                  itemDrafts={itemDrafts}
                  activeKey={activeQuestionKey}
                />

                <div
                  className="flex flex-col gap-3 min-w-0"
                  onFocusCapture={(e) => {
                    const row = (e.target as HTMLElement).closest<HTMLElement>('[data-question-key]');
                    if (row?.dataset.questionKey) setActiveQuestionKey(row.dataset.questionKey);
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="t-card font-display font-semibold text-text">
                      Questions <span className="font-normal text-text-muted tabular-nums">· {namedItemCount}</span>
                      {itemDrafts.length > namedItemCount && (
                        <span className="font-normal text-text-light"> · {itemDrafts.length - namedItemCount} unnamed</span>
                      )}
                    </h3>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setPreviewingAll(true)}
                        className="inline-flex min-h-9 pointer-coarse:min-h-11 items-center gap-1.5 rounded-full border border-border/70 bg-surface px-3 t-meta font-display font-semibold text-text-secondary cursor-pointer transition-colors duration-150 hover:border-primary-400 hover:text-text outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 xl:hidden"
                      >
                        <Smartphone size={13} aria-hidden />
                        Preview all
                      </button>
                    </div>
                  </div>

                  <BuilderItemsList
                    itemDrafts={itemDrafts}
                    setItemDrafts={setItemDrafts}
                    onUpdateDraft={updateDraft}
                    onRemoveItem={removeItem}
                    sections={sections}
                    setSections={setSections}
                    activeSection={activeSection}
                    setActiveSection={setActiveSection}
                    storeIds={storeIds}
                    validPersonIds={storePersonIds}
                  />
                </div>
              </div>
              {previewingAll && (
                <ChecklistPreviewSheet open onClose={() => setPreviewingAll(false)} name={name} itemDrafts={itemDrafts} />
              )}
            </div>
          </BuilderStepFrame>
        );
      case 3:
        return (
          <BuilderStepFrame stepIndex={step} stepCount={STEPS.length} icon={STEPS[step].icon} title="Reviewers" description="Pick who reviews a filled-in run and approves or sends it back, usually the department head or a PC.">
            <BuilderReviewersPanel
              storeIds={storeIds}
              reviewerIds={reviewerIds}
              onReviewerIdsChange={setReviewerIds}
              people={people}
              isNew={!isEditing && !isCopying}
            />
          </BuilderStepFrame>
        );
      case 4:
        return (
          <BuilderStepFrame stepIndex={step} stepCount={STEPS.length} icon={STEPS[step].icon} title="Assign" description="Pick who fills it in. Their account not ready yet? Leave it empty and save as a draft. Add them later and it goes live.">
            <BuilderAssignPanel
              storeIds={storeIds}
              assigneeIds={assigneeIds}
              onAssigneeIdsChange={setAssigneeIds}
              responseMode={responseMode}
              onResponseModeChange={setResponseMode}
              people={people}
            />
          </BuilderStepFrame>
        );
      default:
        return (
          <BuilderStepFrame stepIndex={step} stepCount={STEPS.length} icon={STEPS[step].icon} title={isEditing ? 'Review & Save changes' : 'Review & Create'}
            description={isEditing ? 'Double-check everything below, then save your changes.' : 'Double-check everything below, then create the checklist.'}>
            <BuilderReviewStep
              name={name}
              description={description}
              storeIds={storeIds}
              recurrence={recurrence}
              startDate={startDate}
              opensTime={timed ? opensTime : ''}
              cutoffTime={timed ? cutoffTime : ''}
              lateUntilTime={lateWindowOn ? lateUntilTime : ''}
              activeWeekdays={activeWeekdays}
              occurrenceDays={occurrenceDays}
              endDate={endDate}
              exhibitions={hasRoster ? exhibitions : []}
              includeOnLeave={includeOnLeave}
              responseMode={responseMode}
              itemDrafts={itemDrafts}
              assigneeIds={assigneeIds}
              reviewerIds={reviewerIds}
              sectionValidity={sectionValidity}
              onEditSection={goToStep}
              canSubmit={canSubmit}
              hasPeople={hasPeople}
              hideSubmit
              isSubmitting={mutation.isPending}
              isEditing={isEditing}
              isActive={isEditing ? existing?.isActive : undefined}
              onSubmit={() => void handleSubmit()}
              onReloadLatest={isConflict ? reloadLatest : undefined}
              submitError={mutation.isError ? (mutation.error instanceof Error ? mutation.error.message : "Couldn't save this checklist. Try again.") : undefined}
            />
          </BuilderStepFrame>
        );
    }
  };

  return (
    <EmbeddedBuilderContext.Provider value={embedded}>
    <div className={embedded ? 'flex min-w-0 flex-col' : 'flex flex-col gap-3 sm:gap-6 w-full py-1 sm:py-4'}>
      {!embedded && (
        <BuilderHeader
          isEditing={isEditing}
          isCopying={isCopying}
          existing={existing}
          copySource={copySource}
          onBack={() => leave('/admin/scheduled-checklists')}
        />
      )}

      <div className={embedded ? 'flex min-w-0 flex-col' : PANEL_CLASS}>
        <div
          className={cn(
            embedded
              ? 'sticky top-0 z-20 flex flex-col gap-3 border-b border-border/60 bg-surface px-4 py-3 sm:px-5'
              : 'flex flex-col gap-3 px-4 sm:px-6 pt-2 sm:pt-5 pb-2 sm:pb-4 border-b border-border/60 bg-muted/20 rounded-t-2xl',
          )}
        >
          {!embedded && <div className="flex items-center gap-2 sm:hidden min-w-0">
            <span className="line-clamp-1 t-card font-display font-bold text-text">{name.trim() || (isEditing ? existing?.name : 'New checklist')}</span>
            {isEditing && existing && (
              <IconChip icon={false} label={STATE_LABEL[definitionState(existing)]} labelClassName={existing.isActive ? 'text-success' : 'text-warning'} className="shrink-0" />
            )}
          </div>}
          <BuilderStepper
            steps={stepItems}
            current={step}
            maxReached={maxStepReached}
            allUnlocked={isEditing || isCopying}
            isStepValid={isStepValid}
            onSelect={goToStep}
            onExit={embedded ? undefined : () => leave('/admin/scheduled-checklists')}
          />
        </div>

        <div className={embedded ? 'flex flex-col gap-6 px-4 pt-4 sm:px-5 sm:pt-5' : 'flex flex-col gap-6 sm:gap-8 px-4 pt-4 pb-0 sm:px-8 sm:pt-8'}>
          <motion.div
            key={step}
            ref={stepTopRef}
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.05 : 0.2, ease: STEP_EASE }}
            /* The footer below is sticky and floats over whatever precedes it, so the step keeps
               a footer's worth of room underneath and never ends beneath it. */
            className={embedded ? 'scroll-mt-36 pb-6' : 'pb-28'}
          >
            {renderStep()}
          </motion.div>

          <BuilderFooter
            step={step}
            stepCount={STEPS.length}
            stepValid={isStepValid(step)}
            blockReason={blockReasonFor(step)}
            isEditing={isEditing}
            isDirty={isDirty}
            canSubmit={canSubmit}
            hasPeople={hasPeople}
            hasName={!!name.trim()}
            savedDraftId={savedDraftId}
            isSaving={mutation.isPending}
            isSavingDraft={saveDraftMutation.isPending}
            hasError={mutation.isError}
            errorMessage={mutation.error instanceof Error ? mutation.error.message : "Couldn't save this checklist. Try again."}
            isConflict={isEditing && isConflict}
            onBack={() => goToStep(step - 1)}
            onNext={handleNext}
            onSaveDraft={saveAsDraft}
            onSaveStay={() => void handleSubmit({ stay: true })}
            onSubmit={() => void handleSubmit()}
            onReloadLatest={reloadLatest}
          />
        </div>
      </div>
    </div>
    </EmbeddedBuilderContext.Provider>
  );
};
