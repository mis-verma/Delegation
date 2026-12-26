import { useState, useEffect, useRef, useMemo, useCallback, type ReactNode } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router';
import { motion, useReducedMotion } from 'framer-motion';
import { toast } from 'sonner';
import { ArrowLeft, ClipboardX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Breadcrumbs, EmptyState, InlineError, PANEL_CLASS } from '../../../../components';
import { useConfirm } from '@/components/confirmDialog';
import { ApiError } from '../../../../api/http';
import { userApi } from '../../../../api/users';
import {
  useChecklistDefinitionQuery,
  useChecklistSiblingsQuery,
  useCreateChecklistDefinitionMutation,
  useShareSettingsMutation,
  useUpdateChecklistDefinitionMutation,
  useChecklistTemplatesQuery,
  useAssignableUsersQuery,
} from '../../hook';
import { useDraftsQuery, useSaveDraftMutation } from '../../../drafts/hook';
import { draftApi } from '../../../../api/drafts';
import { ChecklistDetailsFields } from '../form/ChecklistDetailsFields';
import { useStorePeople, splitByVisible, peopleCount } from './useStorePeople';
import { revealAfterRender, questionFieldOf } from './reveal';
import { BuilderSchedulePanel } from './BuilderSchedulePanel';
import { canOfferLateWindow, hasScheduleTimeMismatch, isDateBeforeToday, isTimedRecurrence, lateWindowProblem } from './scheduleWindow';
import { PICKER_SIZE, RECURRENCE_REGISTRY, auditStaysOpen, defaultDayWindow, staysOpenFor } from '../../recurrenceRegistry';
import { BuilderAssignPanel } from './BuilderAssignPanel';
import { BuilderQuestionsStep } from './BuilderQuestionsStep';
import { BuilderQuickAdd } from './BuilderQuickAdd';
import { AuditNoApproval } from './AuditNoApproval';
import { BuilderReviewersPanel } from './BuilderReviewersPanel';
import { BuilderStepper } from './wizard/BuilderStepper';
import { BuilderStepFrame } from './wizard/BuilderStepFrame';
import { BuilderReviewStep } from './wizard/BuilderReviewStep';
import { BuilderFooter } from './wizard/BuilderFooter';
import { AuditBuilderContext, EmbeddedBuilderContext } from './embeddedBuilder';
import { BuilderHeader } from './BuilderHeader';
import { rangeProblem, rosterEnvelope, rosterFromPayload, rosterProblem, rosterToPayload, summariseRange, type ExhibitionDraft } from './exhibitionRange';
import { BuilderSkeleton } from './BuilderSkeleton';
import { SaveScopeDialog } from './SaveScopeDialog';
import { settingChanges } from './settingShare';
import { SettingSpreadPrompt } from './SettingSpreadPrompt';
import { useSettingSpread } from './useSettingSpread';
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard';
import {
  ALL_WEEKDAYS, DEFAULT_WORKING_WEEKDAYS, STEPS, STEP_BLOCK_REASON, type StepKey, BLANK_SNAPSHOT, snapshotKey, DEFAULT_OPENS_TIME, DEFAULT_CUTOFF_TIME, DEFAULT_LATE_UNTIL_TIME,
  toItemDraft, copiedChecklistName, buildItemPayloads, firstItemProblem, type BuilderSnapshot,
} from './builderModel';
import { todayPeriodBoundIso, RECURRENCE_LABEL } from '../../checklistDisplay';
import { emptyItemDraft, type ItemDraft } from '../itemDraft';
import { normalizeItemOrder, cloneItemDraft, MAX_CHECKLIST_ITEMS } from '../itemSections';
import type { ChecklistDefinition, ChecklistExhibitionReset, ChecklistRecurrence, ChecklistScoringMode, ChecklistIcon, ChecklistResponseMode } from '../../../../api/checklistDefinitions';

const orgTodayKey = () => todayPeriodBoundIso().slice(0, 10);

const TRAIL = [
  { label: 'Dashboard', to: '/' },
  { label: 'Admin', to: '/admin' },
  { label: 'Recurring Checklists', to: '/admin/scheduled-checklists' },
];

const STEP_EASE: [number, number, number, number] = [0.2, 0, 0, 1];

interface ChecklistBuilderProps {
  definitionId?: string;
  onDone?: () => void;
  embedded?: boolean;
  /** Tells the popup around it whether closing would lose anything. */
  onDirtyChange?: (dirty: boolean) => void;
}

export const ChecklistBuilder = ({ definitionId: embeddedId, onDone, embedded = false, onDirtyChange }: ChecklistBuilderProps = {}) => {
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
  const isAudit = scoringMode === 'POINTS';
  const [startDate, setStartDate] = useState(orgTodayKey);
  const [opensTime, setOpensTime] = useState(DEFAULT_OPENS_TIME);
  const [cutoffTime, setCutoffTime] = useState(DEFAULT_CUTOFF_TIME);
  const [lateUntilTime, setLateUntilTime] = useState(DEFAULT_LATE_UNTIL_TIME);
  const [activeWeekdays, setActiveWeekdays] = useState<number[]>(DEFAULT_WORKING_WEEKDAYS);
  const [occurrenceDays, setOccurrenceDays] = useState<number[]>([]);
  const [endDate, setEndDate] = useState('');
  const [exhibitions, setExhibitions] = useState<ExhibitionDraft[]>([]);
  const [exhibitionReset, setExhibitionReset] = useState<ChecklistExhibitionReset>('EXHIBITION');
  const [earlyDays, setEarlyDays] = useState(BLANK_SNAPSHOT.earlyDays);
  const [lateDays, setLateDays] = useState(BLANK_SNAPSHOT.lateDays);
  const [staysOpen, setStaysOpen] = useState(BLANK_SNAPSHOT.staysOpen);
  const [isCritical, setIsCritical] = useState(BLANK_SNAPSHOT.isCritical);
  const [headGraceDays, setHeadGraceDays] = useState(BLANK_SNAPSHOT.headGraceDays);
  const [includeOnLeave, setIncludeOnLeave] = useState(false);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [responseMode, setResponseMode] = useState<ChecklistResponseMode>('SHARED');
  const [reviewerIds, setReviewerIds] = useState<string[]>([]);
  const [itemDrafts, setItemDrafts] = useState<ItemDraft[]>([]);
  const [sections, setSections] = useState<string[]>([]);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [step, setStep] = useState(() => {
    if (!definitionId) return 0;
    const wanted = STEPS.findIndex((st) => st.key === searchParams.get('step'));
    return wanted >= 0 ? wanted : 0;
  });
  const [maxStepReached, setMaxStepReached] = useState(step);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [triedStep, setTriedStep] = useState<number | null>(null);
  const stepScrollRef = useRef<HTMLDivElement>(null);
  const pageTopRef = useRef<HTMLDivElement>(null);
  const stepMountedRef = useRef(false);
  useEffect(() => {
    if (!stepMountedRef.current) { stepMountedRef.current = true; return; }
    // The new step slides in, so it starts at its top at once instead of scrolling past it.
    if (embedded) stepScrollRef.current?.scrollTo({ top: 0 });
    else pageTopRef.current?.scrollIntoView({ block: 'start' });
  }, [step, embedded]);

  const spread = useSettingSpread(itemDrafts, setItemDrafts);
  const { track: trackSetting, dismiss: dismissSpread } = spread;

  const goToStep = (index: number) => {
    dismissSpread();
    setTriedStep(null);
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
    setExhibitionReset(def.exhibitionReset ?? 'EXHIBITION');
    setEarlyDays(def.earlyDays ?? defaultDayWindow(def.recurrence).earlyDays);
    setLateDays(def.lateDays ?? defaultDayWindow(def.recurrence).lateDays);
    setStaysOpen(def.staysOpen ?? BLANK_SNAPSHOT.staysOpen);
    setIsCritical(def.isCritical ?? BLANK_SNAPSHOT.isCritical);
    setHeadGraceDays(def.headGraceDays ?? BLANK_SNAPSHOT.headGraceDays);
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
      exhibitionReset: def.exhibitionReset ?? 'EXHIBITION',
      earlyDays: def.earlyDays ?? defaultDayWindow(def.recurrence).earlyDays,
      lateDays: def.lateDays ?? defaultDayWindow(def.recurrence).lateDays,
      staysOpen: def.staysOpen ?? BLANK_SNAPSHOT.staysOpen,
      isCritical: def.isCritical ?? BLANK_SNAPSHOT.isCritical,
      headGraceDays: def.headGraceDays ?? BLANK_SNAPSHOT.headGraceDays,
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
    setExhibitionReset(restored.exhibitionReset);
    setEarlyDays(restored.earlyDays);
    setLateDays(restored.lateDays);
    setStaysOpen(restored.staysOpen);
    setIsCritical(restored.isCritical);
    setHeadGraceDays(restored.headGraceDays);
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
        name, description, icon, storeIds, recurrence, scoringMode, startDate, opensTime, cutoffTime, lateUntilTime, activeWeekdays, occurrenceDays, endDate, exhibitions, exhibitionReset, earlyDays, lateDays, staysOpen, isCritical, headGraceDays, includeOnLeave,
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
      name, description, icon, storeIds, recurrence, scoringMode, startDate, opensTime, cutoffTime, lateUntilTime, activeWeekdays, occurrenceDays, endDate, exhibitions, exhibitionReset, earlyDays, lateDays, staysOpen, isCritical, headGraceDays, includeOnLeave,
      responseMode, assigneeIds, reviewerIds, itemDrafts, sections,
    }));
  };

  const isDirty = snapshotKey({
    name, description, icon, storeIds, recurrence, scoringMode, startDate, opensTime, cutoffTime, lateUntilTime, activeWeekdays, occurrenceDays, endDate, exhibitions, exhibitionReset, earlyDays, lateDays, staysOpen, isCritical, headGraceDays, includeOnLeave,
    responseMode, assigneeIds, reviewerIds, itemDrafts, sections,
  }) !== baseline;

  const savedSettings = useMemo(() => JSON.parse(baseline) as BuilderSnapshot, [baseline]);
  const sharedChanges = isEditing && isDirty
    ? settingChanges(savedSettings, {
      name, description, icon, storeIds, recurrence, scoringMode, startDate, opensTime, cutoffTime, lateUntilTime, activeWeekdays, occurrenceDays, endDate, exhibitions, exhibitionReset, earlyDays, lateDays, staysOpen, isCritical, headGraceDays, includeOnLeave,
      responseMode, assigneeIds, reviewerIds, sections,
    })
    : [];
  const siblings = useChecklistSiblingsQuery(definitionId, sharedChanges.length > 0);
  const shareSettings = useShareSettingsMutation();
  const [askingScope, setAskingScope] = useState<{ stay: boolean } | null>(null);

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
  useEffect(() => { onDirtyChange?.(isDirty); }, [isDirty, onDirtyChange]);

  const updateDraft = useCallback((key: string, patch: Partial<ItemDraft>) => {
    trackSetting(key, patch);
    setItemDrafts(drafts => drafts.map(d => (d.key === key ? { ...d, ...patch } : d)));
  }, [trackSetting, setItemDrafts]);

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
  const namedItemCount = itemDrafts.reduce((n, d) => (d.label.trim() ? n + 1 : n), 0);
  const stepSummary: Record<StepKey, string> = {
    basics: name.trim(),
    schedule: [countOf(storeIds.length, 'store', 'stores'), exhibitions.length > 0 ? countOf(exhibitions.length, 'exhibition', 'exhibitions') : RECURRENCE_LABEL[recurrence] ?? recurrence].filter(Boolean).join(' · '),
    items: countOf(namedItemCount, 'question', 'questions'),
    reviewers: isAudit ? 'Not needed' : countOf(reviewerIds.length, 'approver', 'approvers'),
    assign: countOf(visibleAssigneeCount, 'person', 'people'),
    review: '',
  };
  const stepItems = STEPS.map((st) => ({ ...st, summary: stepSummary[st.key] }));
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

  const handleKindChange = (next: ChecklistScoringMode) => {
    setScoringMode(next);
    if (next === 'POINTS' && auditStaysOpen(recurrence)) setStaysOpen(true);
  };

  const handleRecurrenceChange = (next: ChecklistRecurrence) => {
    if (pickerOf(next) !== pickerOf(recurrence)) setOccurrenceDays([]);
    setRecurrence(next);
    if (isAudit) setStaysOpen(auditStaysOpen(next));
    // Days still on the old recurrence's defaults follow the new one; days set by hand stay.
    const before = defaultDayWindow(recurrence);
    const after = defaultDayWindow(next);
    const hidden = isTimedRecurrence(recurrence);
    if (hidden || earlyDays === before.earlyDays) setEarlyDays(after.earlyDays);
    if (hidden || lateDays === before.lateDays) setLateDays(after.lateDays);
    if (next === 'ONE_TIME' && isDateBeforeToday(startDate)) setStartDate('');
    if (!isTimedRecurrence(next)) {
      setOpensTime('');
      setCutoffTime('');
      setLateUntilTime('');
    }
  };

  const handleNext = () => {
    if (isStepValid(step)) { goToStep(step + 1); return; }
    setTriedStep(step);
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
      dismissSpread();
      applyDefinition(fresh.data, false);
      toast.success('Loaded the latest version');
    });
  };

  const isConflict = mutation.error instanceof ApiError && mutation.error.status === 409;

  const saveAsDraft = () => {
    const payload: Record<string, unknown> = {
      name, description, icon, storeIds, recurrence, scoringMode, startDate, opensTime, cutoffTime, lateUntilTime, activeWeekdays, occurrenceDays, endDate, exhibitions, exhibitionReset, earlyDays, lateDays, staysOpen, isCritical, headGraceDays, includeOnLeave,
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

  /** `shareWith` is the answer from the scope dialog; without it a shareable change asks first. */
  const handleSubmit = async ({ stay = false, shareWith }: { stay?: boolean; shareWith?: string[] } = {}) => {
    if (!canSubmit) return;
    if (!shareWith && sharedChanges.length > 0 && siblings.data?.length !== 0) {
      setAskingScope({ stay });
      return;
    }
    const settings = sharedChanges.map((c) => c.setting);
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
      scoringMode,
      startDate: new Date(startDate).toISOString(),
      opensTime: timed ? opensTime || undefined : undefined,
      cutoffTime: timed ? cutoffTime || undefined : undefined,
      lateUntilTime: lateWindowOn ? lateUntilTime : undefined,
      activeWeekdays: recurrence === 'DAILY' ? activeWeekdays : null,
      occurrenceDays: pickerOf(recurrence) || recurrence === 'MONTHLY' ? occurrenceDays : null,
      earlyDays,
      lateDays,
      staysOpen: staysOpenFor(recurrence, staysOpen),
      isCritical,
      headGraceDays,
      endDate: recurrence === 'DAILY' && endDate ? new Date(endDate).toISOString() : null,
      exhibitionRanges: hasRoster ? rosterToPayload(exhibitions) : null,
      exhibitionReset,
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
          if (shareWith?.length) shareSettings.mutate({ id: definition.id, settings, definitionIds: shareWith });
          if (stay) {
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

  if ((isEditing && isLoadingExisting) || (isCopying && isLoadingCopy)) return <BuilderSkeleton embedded={embedded} />;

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

  const stepperProps = {
    steps: stepItems,
    current: step,
    maxReached: maxStepReached,
    allUnlocked: isEditing || isCopying,
    isStepValid,
    onSelect: goToStep,
  };
  const stepKey = STEPS[step].key;
  const stepBody: Record<StepKey, () => ReactNode> = {
    basics: () => (
      <ChecklistDetailsFields
        scoringMode={scoringMode}
        onScoringModeChange={handleKindChange}
        name={name}
        onNameChange={setName}
        description={description}
        onDescriptionChange={setDescription}
        icon={icon}
        onIconChange={setIcon}
      />
    ),
    schedule: () => (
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
        exhibitionReset={exhibitionReset}
        onExhibitionResetChange={setExhibitionReset}
        earlyDays={earlyDays}
        onEarlyDaysChange={setEarlyDays}
        lateDays={lateDays}
        onLateDaysChange={setLateDays}
        staysOpen={staysOpen}
        onStaysOpenChange={setStaysOpen}
        isCritical={isCritical}
        onCriticalChange={setIsCritical}
        headGraceDays={headGraceDays}
        onHeadGraceDaysChange={setHeadGraceDays}
        includeOnLeave={includeOnLeave}
        onIncludeOnLeaveChange={setIncludeOnLeave}
        definitionId={definitionId}
        quickAdd={<BuilderQuickAdd kinds={['store']} onStoreCreated={(store) => setStoreIds((prev) => (prev.includes(store.id) ? prev : [...prev, store.id]))} />}
      />
    ),
    items: () => (
      <BuilderQuestionsStep
        name={name}
        templates={templates}
        onImportTemplate={handleImportTemplate}
        itemDrafts={itemDrafts}
        setItemDrafts={setItemDrafts}
        onAddItem={addItem}
        onUpdateDraft={updateDraft}
        onRemoveItem={removeItem}
        sections={sections}
        setSections={setSections}
        activeSection={activeSection}
        setActiveSection={setActiveSection}
        storeIds={storeIds}
        validPersonIds={storePersonIds}
      />
    ),
    reviewers: () => (isAudit ? <AuditNoApproval /> : (
      <BuilderReviewersPanel
        storeIds={storeIds}
        assigneeIds={assigneeIds}
        responseMode={responseMode}
        isCritical={isCritical && !isTimedRecurrence(recurrence)}
        reviewerIds={reviewerIds}
        onReviewerIdsChange={setReviewerIds}
        people={people}
      />
    )),
    assign: () => (
      <BuilderAssignPanel
        storeIds={storeIds}
        assigneeIds={assigneeIds}
        onAssigneeIdsChange={setAssigneeIds}
        responseMode={responseMode}
        onResponseModeChange={setResponseMode}
        people={people}
      />
    ),
    review: () => (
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
        exhibitionReset={exhibitionReset}
        earlyDays={earlyDays}
        lateDays={lateDays}
        staysOpen={staysOpen}
        isCritical={isCritical}
        headGraceDays={headGraceDays}
        includeOnLeave={includeOnLeave}
        responseMode={responseMode}
        itemDrafts={itemDrafts}
        assigneeIds={assigneeIds}
        reviewerIds={reviewerIds}
        sectionValidity={sectionValidity}
        onEditSection={goToStep}
        hasPeople={hasPeople}
        isEditing={isEditing}
        isActive={isEditing ? existing?.isActive : undefined}
      />
    ),
  };

  return (
    <EmbeddedBuilderContext.Provider value={embedded}>
    <AuditBuilderContext.Provider value={isAudit}>
      <div ref={pageTopRef} className={cn('flex min-w-0 flex-col', embedded ? 'min-h-0 flex-1' : 'scroll-mt-24 gap-4 pt-1 sm:pt-2.5')}>
        {!embedded && <Breadcrumbs items={[...TRAIL, { label: isCopying ? 'Duplicate Checklist' : existing?.name ?? 'New Checklist' }]} className="max-sm:hidden" />}
        <div className={cn('relative flex min-w-0 flex-col', embedded ? 'min-h-0 flex-1' : PANEL_CLASS)}>
          <div
            className={cn(
              'flex shrink-0 flex-col gap-3 border-b border-border/60 bg-surface px-4 py-3',
              'sm:px-5',
              !embedded && 'rounded-t-2xl sm:py-4',
            )}
          >
            {!embedded && (
              <BuilderHeader
                name={name}
                existing={isEditing ? existing : undefined}
                copySource={isCopying ? copySource : undefined}
                onBack={() => leave('/admin/scheduled-checklists')}
              />
            )}
            <BuilderStepper {...stepperProps} />
          </div>

          <div className={cn('flex min-w-0 flex-1 flex-col', embedded && 'min-h-0')}>
            {/* In the popup only the step scrolls, between the step row and the footer. */}
            <div ref={stepScrollRef} className={cn('min-w-0', embedded && 'custom-scrollbar relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain')}>
              <motion.div
                key={step}
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: shouldReduceMotion ? 0.05 : 0.2, ease: STEP_EASE }}
                className="min-w-0 px-4 py-4 sm:px-5 sm:py-5"
              >
                <BuilderStepFrame stepIndex={step} stepCount={STEPS.length} title={STEPS[step].label}>
                  {stepBody[stepKey]()}
                </BuilderStepFrame>
              </motion.div>
            </div>

            <BuilderFooter
              above={stepKey === 'items' && <SettingSpreadPrompt spread={spread} />}
              step={step}
              stepCount={STEPS.length}
              stepValid={isStepValid(step)}
              triedNext={triedStep === step}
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
            {askingScope && (
              <SaveScopeDialog
                open
                onClose={() => setAskingScope(null)}
                changes={sharedChanges}
                recurrence={recurrence}
                siblings={siblings.data}
                failed={siblings.isError}
                onRetry={() => void siblings.refetch()}
                ownStoreIds={storeIds}
                onSave={(shareWith) => {
                  setAskingScope(null);
                  void handleSubmit({ ...askingScope, shareWith });
                }}
              />
            )}
          </div>
        </div>
      </div>
    </AuditBuilderContext.Provider>
    </EmbeddedBuilderContext.Provider>
  );
};
