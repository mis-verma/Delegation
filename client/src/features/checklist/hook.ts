import { useState } from 'react';
import { useQuery, useInfiniteQuery, infiniteQueryOptions, useMutation, useQueryClient, keepPreviousData, type QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import {
  checklistDefinitionApi,
  type CreateChecklistDefinitionPayload,
  type UpdateChecklistDefinitionPayload,
  type ListChecklistDefinitionsParams,
  type ChecklistDefinitionsSummaryParams,
  type ChecklistRecurrence,
  type LiveRunsSummary,
  type ChecklistDefinition, type SharedSetting,
} from '../../api/checklistDefinitions';
import { checklistInstanceApi, checklistItemHistoryApi, type AlarmSnoozeChoice, type ChecklistInstanceImage, type PhotoReviewReason, type ChecklistInstance, type ChecklistInstanceItem, type ChecklistInstanceStatus, type ChecklistCadence, type ChecklistVerificationStatus, type VerifyChecklistInstancePayload, type SendBackChecklistInstancePayload } from '../../api/checklistInstances';
import { checklistInstanceItemSubmissionApi } from '../../api/checklistInstanceItemSubmissions';
import { isPointsScored } from './pointsScore';
import type { ChecklistImagePurpose, ChecklistInstanceItemSubmissionAccessory, PeriodReportGrouping, TestRunFilter } from '../../api/checklistInstances';
import type { CaptureMethod } from '../../api/ticket';
import { checklistBulkImportApi, type BulkImportPublishPayload } from '../../api/checklistBulkImport';
import { checklistCreateImportApi, type CreateImportPublishPayload } from '../../api/checklistCreateImport';
import { useEntityMutation, notifyError, handleQueryRetry, invalidateScoreCaches } from '../../lib/queryHelpers';
import { pushUndo } from '../../lib/undoRedo';
import { useCanReopen } from './instance/useCanReopen';
import { CHECKLIST_ALARMS_KEY } from './alarmKeys';
import type { DashboardQueryOptions } from '../../lib/dashboardQuery';

const KEYS = {
  definitions:            (filters: ListChecklistDefinitionsParams) => ['checklist-definitions', filters] as const,
  definitionsSummary:     (filters: ChecklistDefinitionsSummaryParams) => ['checklist-definitions', 'summary', filters] as const,
  definitionSearchPool:   (filters: ListChecklistDefinitionsParams) => ['checklist-definitions', 'search-pool', filters] as const,
  definitionSiblings:     (id: string) => ['checklist-definitions', 'siblings', id] as const,
  definitionDetail:       (id: string) => ['checklist-definitions', 'detail', id] as const,
  myInstances:            (status?: ChecklistInstanceStatus) => ['checklist-instances', 'mine', status ?? 'all'] as const,
  instanceDetail:         (id: string) => ['checklist-instances', 'detail', id] as const,
  auditHistory:           () => ['checklist-instances', 'audit-history'] as const,
  instancesForDefinition: (definitionId: string) => ['checklist-instances', 'by-definition', definitionId] as const,
  instancesBoard:         (filter: { storeId?: string; assigneeId?: string; status?: ChecklistInstanceStatus }) =>
    ['checklist-instances', 'board', filter] as const,
  recycle:                (filter: { storeId?: string; departmentId?: string; assigneeId?: string; q?: string; page?: number; limit?: number }) =>
    ['checklist-instances', 'recycle', filter] as const,
};

export const DEFINITIONS_PAGE_SIZE = 30;
/** The most the server gives in one answer. With more checklists than this, search waits for the server. */
const SEARCH_POOL_SIZE = 200;

export const useChecklistScoringGapsQuery = () => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['checklist-definitions', 'scoring-gaps'] as const,
    queryFn: () => checklistDefinitionApi.getScoringGaps().then((r) => r.data),
    enabled: !!token,
    retry: handleQueryRetry,
    staleTime: 60_000,
  });
};

export const useChecklistDefinitionsQuery = (filters: Omit<ListChecklistDefinitionsParams, 'page' | 'limit'> = {}) => {
  const { token } = useAuth();
  return useInfiniteQuery({
    queryKey: KEYS.definitions(filters),
    queryFn: ({ pageParam }) => checklistDefinitionApi.getAll({ ...filters, page: pageParam, limit: DEFINITIONS_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage.meta?.hasNext ? lastPage.meta.page + 1 : undefined),
    enabled: !!token,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
  });
};

/** Every checklist under these filters, kept ready so a search can be answered on this device. `pool` is null until all are here. */
export const useChecklistSearchPool = (filters: Omit<ListChecklistDefinitionsParams, 'page' | 'limit' | 'search'>, enabled: boolean) => {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const options = infiniteQueryOptions({
    queryKey: KEYS.definitionSearchPool(filters),
    queryFn: () => checklistDefinitionApi.getAll({ ...filters, page: 1, limit: SEARCH_POOL_SIZE }),
    initialPageParam: 1,
    getNextPageParam: () => undefined,
    staleTime: 60_000,
  });
  const { data } = useInfiniteQuery({ ...options, enabled: enabled && !!token, retry: handleQueryRetry });
  const page = data?.pages[0];
  const warmUp = () => { if (token) void queryClient.prefetchInfiniteQuery(options); };
  return { pool: page && !page.meta?.hasNext ? page.data : null, warmUp };
};

export const useChecklistDefinitionsSummaryQuery = (filters: ChecklistDefinitionsSummaryParams = {}) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: KEYS.definitionsSummary(filters),
    queryFn: () => checklistDefinitionApi.getSummary(filters),
    enabled: !!token,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
};

export const useChecklistDefinitionQuery = (id: string) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: KEYS.definitionDetail(id),
    queryFn: () => checklistDefinitionApi.getOne(id).then(r => r.data),
    enabled: !!token && !!id,
    refetchOnMount: 'always',
    retry: handleQueryRetry,
  });
};

export const useCreateChecklistDefinitionMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateChecklistDefinitionPayload) =>
      checklistDefinitionApi.create(payload).then(r => r.data),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] });
      queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
      toast.success(created.isActive ? 'Checklist created' : 'Saved as a draft', created.isActive ? undefined : { description: 'Add people when their accounts are ready and it goes live.' });
    },
    onError: (err) => notifyError(err, "Couldn't create the checklist. Try again."),
  });
};

const savedMessage = (live?: LiveRunsSummary) => {
  const lines: string[] = [];
  if (live?.refreshed) lines.push(live.refreshed === 1 ? "Today's run is updated." : `${live.refreshed} of today's runs are updated.`);
  if (live?.updated) {
    lines.push(`${live.updated} ${live.updated === 1 ? 'run' : 'runs'} already started ${live.updated === 1 ? 'has' : 'have'} your changes too. Answers already entered are kept.`);
  }
  if (live?.kept) {
    lines.push(`${live.kept} ${live.kept === 1 ? 'run stays' : 'runs stay'} as ${live.kept === 1 ? 'it was' : 'they were'} (already sent for review, approved, or taken out of this checklist).`);
  }
  return lines.join(' ');
};

export const useExhibitionSiblingsQuery = (storeIds: string[], excludeId: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: ['checklist-definitions', 'exhibition-roster', [...storeIds].sort().join(','), excludeId ?? ''] as const,
    queryFn: () => checklistDefinitionApi.getExhibitionSiblings(storeIds, excludeId),
    enabled: enabled && storeIds.length > 0,
    staleTime: 30_000,
    retry: handleQueryRetry,
  });

export const useApplyExhibitionRosterMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: checklistDefinitionApi.applyExhibitionRoster,
    onSuccess: ({ applied }) => {
      queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] });
      queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
      toast.success(`Dates copied to ${applied.length} ${applied.length === 1 ? 'checklist' : 'checklists'}`);
    },
    onError: (err) => notifyError(err, "Couldn't copy the dates. Try again."),
  });
};

export const useChecklistSiblingsQuery = (id: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: KEYS.definitionSiblings(id ?? ''),
    queryFn: () => checklistDefinitionApi.getSiblings(id!),
    enabled: enabled && !!id,
    staleTime: 60_000,
    retry: handleQueryRetry,
  });

const FAILED_NAMES_SHOWN = 3;

export const useShareSettingsMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: { id: string; settings: SharedSetting[]; definitionIds: string[] }) => checklistDefinitionApi.shareSettings(id, payload),
    onSuccess: ({ applied, failed }) => {
      queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] });
      queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
      if (applied.length) toast.success(`${applied.length} more ${applied.length === 1 ? 'checklist has' : 'checklists have'} the change`);
      if (failed.length) {
        const names = failed.slice(0, FAILED_NAMES_SHOWN).map((f) => f.name).join(', ');
        const rest = failed.length - FAILED_NAMES_SHOWN;
        toast.error(`${failed.length} ${failed.length === 1 ? 'checklist' : 'checklists'} did not change`, { description: `${names}${rest > 0 ? ` and ${rest} more` : ''}. Open and save ${failed.length === 1 ? 'it' : 'them'} again.`, duration: 10000 });
      }
    },
    onError: (err) => notifyError(err, 'This checklist is saved, but the others did not change. Try again.'),
  });
};

export const useStartNextExhibitionMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: { id: string; end: string; location?: string; venue?: string; venueClass?: string }) => checklistDefinitionApi.startNextExhibition(id, payload),
    onSuccess: ({ applied }) => {
      queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] });
      queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
      const others = applied.length - 1;
      toast.success(`New exhibition is live. Today's checklist is ready${others > 0 ? `, and ${others} more ${others === 1 ? 'checklist moved' : 'checklists moved'} with it` : ''}.`);
    },
    onError: (err) => notifyError(err, "Couldn't start the next exhibition. Try again."),
  });
};

export const useUpdateChecklistDefinitionMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateChecklistDefinitionPayload }) =>
      checklistDefinitionApi.update(id, payload).then(r => ({ definition: r.data, liveRuns: r.liveRuns, wentLive: r.wentLive, paused: r.paused, lateToday: r.lateToday })),
    onSuccess: ({ definition, liveRuns, wentLive, paused, lateToday }) => {
      queryClient.setQueryData(KEYS.definitionDetail(definition.id), definition);
      queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] });
      if (liveRuns?.refreshed || liveRuns?.updated || wentLive || paused) {
        queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
        queryClient.invalidateQueries({ queryKey: ['assignable-users'] });
      }
      if (wentLive) {
        toast.success('Checklist is live', { description: lateToday ? "Today's closing time has already passed, so today's run counts as missed. Tomorrow's run starts fresh." : "People are assigned, so today's run is on their list." });
        return;
      }
      if (paused) { toast.success('Saved as a draft', { description: "Nobody is assigned, so it is off everyone's list. Add people to put it live." }); return; }
      const description = savedMessage(liveRuns);
      toast.success('Checklist updated', description ? { description, duration: liveRuns?.kept ? 8000 : undefined } : undefined);
    },
    onError: (err) => notifyError(err, "Couldn't update the checklist. Try again."),
  });
};

export const useSetChecklistDefinitionActiveMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      checklistDefinitionApi.setActive(id, isActive).then(r => r.data),
    onMutate: async ({ id, isActive }) => {
      await queryClient.cancelQueries({ queryKey: ['checklist-definitions'] });
      await queryClient.cancelQueries({ queryKey: KEYS.definitionDetail(id) });

      const previousDetail = queryClient.getQueryData<ChecklistDefinition>(KEYS.definitionDetail(id));
      const previousLists = queryClient.getQueriesData<{ pages: Array<{ data: ChecklistDefinition[] }> }>({ queryKey: ['checklist-definitions'] });

      if (previousDetail) {
        queryClient.setQueryData(KEYS.definitionDetail(id), {
          ...previousDetail,
          isActive,
        });
      }

      queryClient.setQueriesData<{ pages: Array<{ data: ChecklistDefinition[] }> }>(
        { queryKey: ['checklist-definitions'] },
        (old) => {
          if (!old?.pages) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              data: page.data.map((item) => (item.id === id ? { ...item, isActive } : item)),
            })),
          };
        },
      );

      return { previousDetail, previousLists };
    },
    onError: (err, { id }, context) => {
      if (context?.previousDetail) {
        queryClient.setQueryData(KEYS.definitionDetail(id), context.previousDetail);
      }
      if (context?.previousLists) {
        context.previousLists.forEach(([queryKey, data]) => {
          queryClient.setQueryData(queryKey, data);
        });
      }
      notifyError(err, "Couldn't update the checklist. Try again.");
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(KEYS.definitionDetail(updated.id), updated);
      toast.success(updated.isActive ? "Checklist resumed. Today's run is back on people's lists." : "Checklist paused. It is off everyone's list and won't count until you resume it.");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] });
      queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });
};

export const useDeleteChecklistDefinitionMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => checklistDefinitionApi.remove(id),
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: ['checklist-definitions'] });
      const previousLists = queryClient.getQueriesData<{ pages: Array<{ data: ChecklistDefinition[] }> }>({ queryKey: ['checklist-definitions'] });

      queryClient.setQueriesData<{ pages: Array<{ data: ChecklistDefinition[] }> }>(
        { queryKey: ['checklist-definitions'] },
        (old) => {
          if (!old?.pages) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              data: page.data.filter((item) => item.id !== id),
            })),
          };
        },
      );

      return { previousLists };
    },
    onError: (err, _id, context) => {
      if (context?.previousLists) {
        context.previousLists.forEach(([queryKey, data]) => {
          queryClient.setQueryData(queryKey, data);
        });
      }
      notifyError(err, "Couldn't delete the checklist. Try again.");
    },
    onSuccess: (_result, id) => {
      const refresh = () => {
        queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] });
        queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
        invalidateScoreCaches(queryClient);
      };
      refresh();
      toast.success('Checklist deleted', {
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: () => {
            checklistDefinitionApi.restore(id)
              .then(() => { refresh(); toast.success('Checklist restored'); })
              .catch((err) => notifyError(err, "Couldn't restore the checklist. Try again."));
          },
        },
      });
    },
  });
};

export const useChecklistBulkImportPreviewMutation = () =>
  useMutation({
    mutationFn: (file: File) => checklistBulkImportApi.preview(file).then(r => r.data),
    onError: (err) => notifyError(err, "Couldn't read that file. Try again."),
  });

export const useChecklistBulkImportPublishMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: BulkImportPublishPayload) => checklistBulkImportApi.publish(payload).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] });
      queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      invalidateScoreCaches(queryClient);
    },
    onError: (err) => notifyError(err, "Couldn't publish this batch. Try again."),
  });
};

export const useChecklistCreateImportPreviewMutation = () =>
  useMutation({
    mutationFn: (file: File) => checklistCreateImportApi.preview(file).then(r => r.data),
    onError: (err) => notifyError(err, "Couldn't read that file. Try again."),
  });

export const useChecklistCreateImportPublishMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateImportPublishPayload) => checklistCreateImportApi.publish(payload).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] });
      queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      invalidateScoreCaches(queryClient);
    },
    onError: (err) => notifyError(err, "Couldn't create these checklists. Try again."),
  });
};

export const useChecklistInstanceSummaryQuery = (
  filter: {
    mine?: boolean;
    scope?: 'visible';
    storeId?: string;
    assigneeId?: string;
    assigneeIds?: string[];
    definitionId?: string;
    recurrence?: ChecklistRecurrence;
    cadence?: ChecklistCadence;
    verificationStatus?: ChecklistVerificationStatus;
    departmentId?: string;
    from?: string;
    to?: string;
    includeDeleted?: boolean;
    excludeOwn?: boolean;
  } = {},
  options: DashboardQueryOptions & { enabled?: boolean; keepPrevious?: boolean } = {},
) => {
  const { token } = useAuth();
  const { enabled = true, keepPrevious = false, ...queryOptions } = options;
  return useQuery({
    queryKey: ['checklist-instances', 'summary', filter],
    queryFn: () => checklistInstanceApi.getSummary(filter).then(r => r.data),
    enabled: !!token && enabled,
    retry: handleQueryRetry,
    placeholderData: keepPrevious ? keepPreviousData : undefined,
    ...queryOptions,
  });
};

export const useChecklistPendingApprovalQuery = (enabled = true, options?: DashboardQueryOptions) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['checklist-instances', 'pending-approval-preview'] as const,
    queryFn: () => checklistInstanceApi.getPendingApprovalPreview(),
    enabled: !!token && enabled,
    retry: handleQueryRetry,
    ...options,
  });
};

type MyInstancesFilter = {
  status?: ChecklistInstanceStatus;
  storeId?: string;
  recurrence?: ChecklistRecurrence;
  cadence?: ChecklistCadence;
  verificationStatus?: ChecklistVerificationStatus;
  departmentId?: string;
  assigneeIds?: string[];
  from?: string;
  to?: string;
};

const myInstancesQuery = (filter: MyInstancesFilter, paging: { page?: number; limit?: number }) => ({
  queryKey: [...KEYS.myInstances(filter.status), filter, paging],
  queryFn: () => checklistInstanceApi.getMine(filter, paging),
  retry: handleQueryRetry,
  placeholderData: keepPreviousData,
});

export const useMyChecklistInstancesPageQuery = (
  filter: MyInstancesFilter = {},
  paging: { page?: number; limit?: number } = {},
  options: DashboardQueryOptions & { enabled?: boolean } = {},
) => {
  const { token } = useAuth();
  const { enabled = true, ...queryOptions } = options;
  return useQuery({ ...myInstancesQuery(filter, paging), enabled: !!token && enabled, ...queryOptions });
};

export const useMyChecklistInstancesQuery = (
  filter: MyInstancesFilter = {},
  paging: { page?: number; limit?: number } = {},
  options: DashboardQueryOptions & { enabled?: boolean } = {},
) => {
  const { token } = useAuth();
  const { enabled = true, ...queryOptions } = options;
  return useQuery({ ...myInstancesQuery(filter, paging), select: (page) => page.data, enabled: !!token && enabled, ...queryOptions });
};

export const useMyFocusChecklistsQuery = (options: DashboardQueryOptions = {}) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: [...KEYS.myInstances(), 'focus'],
    queryFn: () => checklistInstanceApi.getMyFocus(),
    enabled: !!token,
    retry: handleQueryRetry,
    ...options,
  });
};

export const useAuditHistoryQuery = (
  filter: { storeId?: string; personId?: string; from?: string; to?: string } = {},
  paging: { page?: number; limit?: number } = {},
  options: { enabled?: boolean } = {},
) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: [...KEYS.auditHistory(), filter, paging],
    queryFn: () => checklistInstanceApi.getAuditHistory(filter, paging),
    enabled: !!token && (options.enabled ?? true),
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
  });
};

export const useFormerPeopleQuery = () => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['checklist-instances', 'former-people'],
    queryFn: () => checklistInstanceApi.getFormerPeople(),
    enabled: !!token,
    retry: handleQueryRetry,
  });
};

export const usePersonRunsQuery = (userId: string | null, page: number) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['checklist-instances', 'former-people', userId, 'runs', page],
    queryFn: () => checklistInstanceApi.getPersonRuns(userId!, { page, limit: 15 }),
    enabled: !!token && !!userId,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
  });
};

const hasRunLabels = (run: ChecklistInstance | undefined) => !!run && 'assigneeNames' in run;

/** A run already loaded in a list can seed this, so a feed of many runs does not fetch each one again. */
export const useChecklistInstanceQuery = (id: string, seed?: { data: ChecklistInstance; updatedAt: number }) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: KEYS.instanceDetail(id),
    queryFn: () => checklistInstanceApi.getOne(id).then(r => r.data),
    enabled: !!token && !!id,
    retry: handleQueryRetry,
    initialData: seed?.data,
    initialDataUpdatedAt: seed?.updatedAt,
    // A seeded run has no store or people names yet, so the run page fetches it in full.
    refetchOnMount: seed ? true : (query) => (hasRunLabels(query.state.data) ? true : 'always'),
  });
};

export const useInstancesForDefinitionQuery = (definitionId: string, paging: { page?: number; limit?: number } = {}) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: KEYS.instancesForDefinition(definitionId),
    queryFn: () => checklistInstanceApi.getForDefinition(definitionId, paging).then(r => r.data),
    enabled: !!token && !!definitionId,
    retry: handleQueryRetry,
  });
};

export const useDepartmentScoresQuery = (from: string, to: string, storeId: string | undefined, enabled: boolean) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['checklist-instances', 'department-scores', from, to, storeId ?? ''],
    queryFn: () => checklistInstanceApi.getDepartmentScores(from, to, storeId).then(r => r.data),
    enabled: !!token && enabled,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
  });
};

export const usePeriodReportQuery = (from: string, to: string, storeId?: string, departmentId?: string, enabled = true, groupBy: PeriodReportGrouping = 'scope', daily = false) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['checklist-instances', 'period-report', from, to, storeId ?? '', departmentId ?? '', groupBy, daily],
    queryFn: () => checklistInstanceApi.getPeriodReport(from, to, storeId, departmentId, groupBy, daily).then(r => r.data),
    enabled: !!token && enabled,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
  });
};

export const useChecklistInstancesBoardQuery = (
  filter: { storeId?: string; assigneeId?: string; status?: ChecklistInstanceStatus; from?: string; to?: string; includeDeleted?: boolean; page?: number; limit?: number } = {},
  options: { enabled?: boolean } = {},
) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: KEYS.instancesBoard(filter),
    queryFn: () => checklistInstanceApi.list(filter),
    enabled: !!token && (options.enabled ?? true),
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
  });
};

export const useRecycledChecklistRunsQuery = (
  filter: { storeId?: string; departmentId?: string; assigneeId?: string; q?: string; page?: number; limit?: number } = {},
) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: KEYS.recycle(filter),
    queryFn: () => checklistInstanceApi.listRecycled(filter),
    enabled: !!token,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
  });
};

type SetChecklistInstanceItemDoneVars = {
  itemId: string;
  isDone: boolean;
  numericValue?: number;
  booleanAnswer?: 'YES' | 'NO';
  textValue?: string;
  dateValue?: string;
  gpsLat?: number;
  gpsLng?: number;
  gpsAccuracy?: number;
  signatureValue?: string;
  secondSignatureValue?: string;
  conditionalReasonValue?: string;
  remarks?: string | null;
  notApplicable?: boolean;
};

const restorableValues = (item: ChecklistInstanceItem) => ({
  numericValue: item.numericValue ?? undefined,
  booleanAnswer: item.booleanAnswer ?? undefined,
  textValue: item.textValue ?? undefined,
  dateValue: item.dateValue ?? undefined,
  gpsLat: item.gpsLat ?? undefined,
  gpsLng: item.gpsLng ?? undefined,
  gpsAccuracy: item.gpsAccuracy ?? undefined,
  signatureValue: item.signatureValue ?? undefined,
  conditionalReasonValue: item.conditionalReasonValue ?? undefined,
  remarks: item.remarks,
});

export const useSetChecklistInstanceItemDoneMutation = (instanceId: string) => {
  const queryClient = useQueryClient();
  const canReopen = useCanReopen();
  const instanceKey = KEYS.instanceDetail(instanceId);

  const mutation = useMutation<unknown, unknown, SetChecklistInstanceItemDoneVars, { previous?: ChecklistInstance; wasComplete: boolean }>({
    mutationFn: ({ itemId, isDone, numericValue, booleanAnswer, textValue, dateValue, gpsLat, gpsLng, gpsAccuracy, signatureValue, secondSignatureValue, conditionalReasonValue, remarks, notApplicable }) =>
      checklistInstanceApi.setItemDone(itemId, isDone, {
        numericValue, booleanAnswer, textValue, dateValue, gpsLat, gpsLng, gpsAccuracy, signatureValue, secondSignatureValue, conditionalReasonValue, remarks, notApplicable,
      }).then(r => r.data),
    onMutate: async ({ itemId, notApplicable, ...patch }) => {
      await queryClient.cancelQueries({ queryKey: instanceKey });
      const previous = queryClient.getQueryData<ChecklistInstance>(instanceKey);
      const wasComplete = !!previous && previous.items.length > 0 && previous.items.every((i) => i.isDone);
      if (previous) {
        queryClient.setQueryData<ChecklistInstance>(instanceKey, {
          ...previous,
          items: previous.items.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  ...patch,
                  completedAt: patch.isDone === item.isDone ? item.completedAt : patch.isDone ? new Date().toISOString() : null,
                  isNotApplicable: notApplicable === true
                    ? true
                    : patch.isDone === item.isDone && Object.keys(patch).every((k) => k === 'isDone' || k === 'remarks')
                      ? item.isNotApplicable
                      : false,
                }
              : item,
          ),
        });
      }
      return { previous, wasComplete };
    },
    onSuccess: (_data, vars, context) => {
      const prevItem = context?.previous?.items.find((i) => i.id === vars.itemId);
      // Marking not applicable can be undone by anyone, since fillers may take back their own N/A.
      if (prevItem && !prevItem.isNotApplicable && (prevItem.isDone || canReopen || vars.notApplicable === true)) {
        const { itemId, isDone, ...values } = vars;
        const refresh = () => {
          void queryClient.invalidateQueries({ queryKey: instanceKey });
          void queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
        };
        pushUndo({
          label: vars.notApplicable ? 'marked not applicable' : isDone ? 'answered a question' : 'reopened a question',
          undo: () => (prevItem.isDone
            ? checklistInstanceApi.setItemDone(itemId, true, restorableValues(prevItem))
            : checklistInstanceApi.setItemDone(itemId, false)).then(refresh),
          redo: () => checklistInstanceApi.setItemDone(itemId, isDone, values).then(refresh),
        });
      }
      const current = queryClient.getQueryData<ChecklistInstance>(instanceKey);
      const isCompleteNow = !!current && current.items.length > 0 && current.items.every((i) => i.isDone);
      if (!context || context.wasComplete !== isCompleteNow) {
        queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
        invalidateScoreCaches(queryClient);
      }
    },
    onError: (err, vars, context) => {
      if (context?.previous) queryClient.setQueryData(instanceKey, context.previous);
      notifyError(err, "Couldn't save your answer. Try again.", {
        id: `answer-not-saved-${vars.itemId}`,
        persistent: true,
        format: (message, { offline }) => (offline ? "Not saved, you're offline." : `Not saved. ${message}`),
        retry: () => mutation.mutate(vars),
      });
    },
  });
  return mutation;
};

const UPLOAD_BATCH = 3;

const showUploadedPhotos = (queryClient: QueryClient, instanceId: string, itemId: string, images: ChecklistInstanceImage[]) => {
  const fresh = new Set(images.map((img) => img.id));
  queryClient.setQueryData<ChecklistInstance>(KEYS.instanceDetail(instanceId), (current) => current && ({
    ...current,
    items: current.items.map((item) => (item.id === itemId
      ? { ...item, images: [...(item.images ?? []).filter((img) => !fresh.has(img.id)), ...images] }
      : item)),
  }));
};

export type PhotoBatchPicker = (files: File[], from: number, size: number) => { batch: File[]; next: number };

const nextSequentialBatch: PhotoBatchPicker = (files, from, size) => {
  const next = Math.min(files.length, from + size);
  return { batch: files.slice(from, next), next };
};

export const useUploadChecklistInstanceImagesMutation = (instanceId: string) => {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<number | null>(null);
  const mutation = useEntityMutation({
    mutationFn: async ({ itemId, files, captureMethod, purpose, pickBatch = nextSequentialBatch }: { itemId: string; files: File[]; captureMethod: CaptureMethod; purpose?: ChecklistImagePurpose; pickBatch?: PhotoBatchPicker }) => {
      setProgress(0);
      const saved: ChecklistInstanceImage[] = [];
      let skipped = 0;
      try {
        let cursor = 0;
        while (cursor < files.length) {
          const base = cursor;
          const { batch, next } = pickBatch(files, cursor, UPLOAD_BATCH);
          cursor = next;
          if (batch.length === 0) continue;
          const reply = await checklistInstanceApi.uploadImages(itemId, batch, captureMethod, purpose, (percent) => {
            setProgress(Math.round(((base + (percent / 100) * (next - base)) / files.length) * 100));
          });
          const images = reply.data;
          skipped += reply.skipped ?? 0;
          saved.push(...images);
          showUploadedPhotos(queryClient, instanceId, itemId, images);
        }
        if (skipped > 0) {
          toast.warning(
            skipped === 1
              ? 'One photo was too big to save. Take it again.'
              : `${skipped} photos were too big to save. Take them again.`,
            { duration: 10000 },
          );
        }
        return saved;
      } finally {
        setProgress(null);
      }
    },
    invalidateKeys: [KEYS.instanceDetail(instanceId)],
    // A photo taken for an answer shows on its question at once, so it needs no message.
    successMessage: (images) => (images.some((img) => (img.purpose ?? 'GENERAL') === 'GENERAL') ? 'Photos uploaded' : null),
    errorFallback: "Couldn't upload the photos. Try again.",
    retryable: true,
  });
  return { ...mutation, progress };
};

export const useReviewChecklistInstanceImageMutation = (instanceId: string) =>
  useEntityMutation({
    mutationFn: ({ id, ...payload }: { id: string } & ({ action: 'REJECT'; reason: PhotoReviewReason } | { action: 'ACCEPT' })) =>
      checklistInstanceApi.reviewImage(id, payload).then((r) => r.data),
    invalidateKeys: [KEYS.instanceDetail(instanceId)],
    successMessage: (image) => (image.reviewStatus === 'REJECTED' ? 'Photo rejected. Send the question back so they can add a clear one.' : 'Photo accepted'),
    errorFallback: "Couldn't save your decision on that photo. Try again.",
    retryable: true,
  });

const withoutImage = (instance: ChecklistInstance | undefined, imageId: string): ChecklistInstance | undefined => {
  if (!instance) return instance;
  return {
    ...instance,
    items: instance.items.map((item) => (item.images?.some((img) => img.id === imageId)
      ? { ...item, images: item.images.filter((img) => img.id !== imageId) }
      : item)),
  };
};

export const useDeleteChecklistInstanceImageMutation = (instanceId: string) =>
  useEntityMutation({
    mutationFn: (id: string) => checklistInstanceApi.deleteImage(id),
    optimisticUpdate: {
      keyPrefixes: [KEYS.instanceDetail(instanceId)],
      apply: (id: string) => (old) => withoutImage(old as ChecklistInstance | undefined, id),
    },
    invalidateKeys: [KEYS.instanceDetail(instanceId)],
    successMessage: 'Photo deleted',
    errorFallback: "Couldn't delete the photo. Try again.",
    retryable: true,
  });

export const useSetChecklistInstanceItemSubmissionDoneMutation = (_instanceId: string) =>
  useEntityMutation({
    mutationFn: ({ id, isDone, notApplicable, remarks }: { id: string; isDone: boolean; notApplicable?: boolean; remarks?: string }) =>
      checklistInstanceItemSubmissionApi.setDone(id, isDone, { notApplicable, remarks }).then(r => r.data),
    invalidateKeys: [['checklist-instances']],
    errorFallback: "Couldn't update the submission. Try again.",
    retryable: true,
  });

export const useUpdateChecklistInstanceItemSubmissionAccessoriesMutation = (instanceId: string) =>
  useEntityMutation({
    mutationFn: ({ id, accessories }: { id: string; accessories: ChecklistInstanceItemSubmissionAccessory[] }) =>
      checklistInstanceItemSubmissionApi.updateAccessories(id, accessories).then(r => r.data),
    invalidateKeys: [KEYS.instanceDetail(instanceId)],
    errorFallback: "Couldn't update the accessories. Try again.",
  });

export const useSetChecklistInstanceItemSubmissionDressTypeMutation = (instanceId: string) => {
  const queryClient = useQueryClient();
  const instanceKey = KEYS.instanceDetail(instanceId);
  return useMutation({
    mutationFn: ({ id, dressTypeId }: { id: string; dressTypeId: string | null }) =>
      checklistInstanceItemSubmissionApi.setDressType(id, dressTypeId).then(r => r.data),
    onSuccess: (data, { id }) => {
      queryClient.setQueryData<ChecklistInstance>(instanceKey, (current) => current && ({
        ...current,
        items: current.items.map(item => (item.submissions?.some(s => s.id === id)
          ? {
              ...item,
              submissions: item.submissions.map(s =>
                s.id === id ? { ...s, dressType: data.dressType ?? null, accessories: data.accessories } : s),
            }
          : item)),
      }));
      queryClient.invalidateQueries({ queryKey: instanceKey });
    },
    onError: (err) => notifyError(err, "Couldn't change the dress type. Try again."),
  });
};

export const useUpdateChecklistInstanceItemSubmissionRemarksMutation =(instanceId: string) =>
  useEntityMutation({
    mutationFn: ({ id, remarks }: { id: string; remarks: string | null }) =>
      checklistInstanceItemSubmissionApi.updateRemarks(id, remarks).then(r => r.data),
    invalidateKeys: [KEYS.instanceDetail(instanceId)],
    successMessage: 'Remarks saved',
    errorFallback: "Couldn't save the remarks. Try again.",
  });

export const useUploadChecklistInstanceItemSubmissionImagesMutation = (instanceId: string) => {
  const [progress, setProgress] = useState<number | null>(null);
  const mutation = useEntityMutation({
    mutationFn: async ({ submissionId, files, captureMethod }: { submissionId: string; files: File[]; captureMethod: CaptureMethod }) => {
      setProgress(0);
      try {
        return (await checklistInstanceItemSubmissionApi.uploadImages(submissionId, files, captureMethod, setProgress)).data;
      } finally {
        setProgress(null);
      }
    },
    invalidateKeys: [KEYS.instanceDetail(instanceId)],
    successMessage: 'Photos uploaded',
    errorFallback: "Couldn't upload the photos. Try again.",
    retryable: true,
  });
  return { ...mutation, progress };
};

export const useDeleteChecklistInstanceItemSubmissionImageMutation = (instanceId: string) =>
  useEntityMutation({
    mutationFn: (id: string) => checklistInstanceItemSubmissionApi.deleteImage(id),
    invalidateKeys: [KEYS.instanceDetail(instanceId)],
    successMessage: 'Photo deleted',
    errorFallback: "Couldn't delete the photo. Try again.",
    retryable: true,
  });

export const usePendingVerificationChecklistInstancesQuery = (limit: number, enabled = true) => {
  const { token } = useAuth();
  return useInfiniteQuery({
    queryKey: ['checklist-instances', 'pending-verification', limit],
    queryFn: ({ pageParam }) => checklistInstanceApi.getPendingVerification({ page: pageParam, limit }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage.meta?.hasNext ? lastPage.meta.page + 1 : undefined),
    enabled: !!token && enabled,
    retry: handleQueryRetry,
  });
};

export const useVerifyChecklistInstanceMutation = () =>
  useEntityMutation({
    mutationFn: ({ id, payload }: { id: string; payload: VerifyChecklistInstancePayload }) =>
      checklistInstanceApi.verify(id, payload).then(r => r.data),
    setDetailData: (updated) => ({ key: KEYS.instanceDetail(updated.id), data: updated }),
    invalidateKeys: [['checklist-instances']],
    successMessage: (updated) => (updated.verificationStatus === 'APPROVED' ? 'Checklist verified' : 'Checklist sent back'),
    errorFallback: "Couldn't save the review. Try again.",
    retryable: true,
  });

export const useSubmitChecklistInstanceMutation = () =>
  useEntityMutation({
    mutationFn: (id: string) => checklistInstanceApi.submit(id).then(r => r.data),
    setDetailData: (updated) => ({ key: KEYS.instanceDetail(updated.id), data: updated }),
    invalidateKeys: [['checklist-instances']],
    successMessage: (updated) => (isPointsScored(updated) ? 'Audit submitted' : 'Submitted for approval'),
    errorFallback: "Couldn't submit the checklist. Try again.",
    errorToast: false,
  });

export const useRevokeChecklistSubmissionMutation = () =>
  useEntityMutation({
    mutationFn: ({ id, itemId, note, keepAnswers }: { id: string; itemId?: string; note?: string; keepAnswers?: boolean }) => checklistInstanceApi.revoke(id, itemId, note, keepAnswers).then(r => r.data),
    setDetailData: (updated) => ({ key: KEYS.instanceDetail(updated.id), data: updated }),
    invalidateKeys: [['checklist-instances'], ['scores']],
    successMessage: (_updated, vars) => (vars.keepAnswers ? 'Taken back. Change what you need, then tap Submit again.' : vars.itemId ? 'Question reopened. Fix it, then tap Submit again.' : vars.note ? 'Revoked. The team was told and can answer it again.' : 'Taken back. Answer it again, then tap Submit.'),
    errorFallback: "Couldn't take it back. Try again.",
    errorToast: false,
  });

export const useResetChecklistRunMutation = () =>
  useEntityMutation({
    mutationFn: (id: string) => checklistInstanceApi.resetResponses(id).then(r => r.data),
    setDetailData: (updated) => ({ key: KEYS.instanceDetail(updated.id), data: updated }),
    invalidateKeys: [['checklist-instances'], ['scores']],
    successMessage: 'Answers reset. It is back to Not started.',
    successHaptic: 'warning',
    errorFallback: "Couldn't reset the answers. Try again.",
  });

export const useDeleteChecklistRunMutation = () =>
  useEntityMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => checklistInstanceApi.deleteRun(id, reason),
    removeKey: (_result, vars) => KEYS.instanceDetail(vars.id),
    invalidateKeys: [['checklist-instances'], ['scores']],
    successMessage: 'Run deleted. Scores and lists no longer count it.',
    successHaptic: 'warning',
    errorFallback: "Couldn't delete the run. Try again.",
  });

export const useRestoreChecklistRunMutation = () =>
  useEntityMutation({
    mutationFn: ({ id }: { id: string }) => checklistInstanceApi.restoreRun(id),
    invalidateKeys: [['checklist-instances'], ['scores']],
    successMessage: 'Run restored',
    errorFallback: "Couldn't restore the run. Try again.",
  });

export const usePurgeChecklistRunMutation = () =>
  useEntityMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => checklistInstanceApi.purgeRun(id, reason),
    removeKey: (_result, vars) => KEYS.instanceDetail(vars.id),
    invalidateKeys: [['checklist-instances'], ['scores']],
    successMessage: 'Deleted for good. Its photos are removed too.',
    successHaptic: 'warning',
    errorFallback: "Couldn't delete the run for good. Try again.",
  });

export const useDeleteTestRunsMutation = () =>
  useEntityMutation({
    mutationFn: (payload: TestRunFilter & { expectedCount: number; reason: string }) => checklistInstanceApi.deleteTestRuns(payload),
    invalidateKeys: [['checklist-instances'], ['scores']],
    successMessage: (result) => `${result.deleted} ${result.deleted === 1 ? 'run' : 'runs'} deleted.`,
    successHaptic: 'warning',
    errorFallback: "Couldn't delete those runs. Try again.",
  });

export const useSendBackChecklistInstanceMutation = () =>
  useEntityMutation({
    mutationFn: ({ id, payload }: { id: string; payload: SendBackChecklistInstancePayload }) =>
      checklistInstanceApi.sendBack(id, payload).then(r => r.data),
    setDetailData: (updated) => ({ key: KEYS.instanceDetail(updated.id), data: updated }),
    invalidateKeys: [['checklist-instances'], ['scores']],
    successMessage: 'Sent back to the team',
    errorFallback: "Couldn't send the questions back. Try again.",
    retryable: true,
  });

export const useRaiseChecklistTicketMutation = () =>
  useEntityMutation({
    mutationFn: ({ id, itemId, note, tatHours, priority }: { id: string; itemId: string; note: string; tatHours: number; priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' }) =>
      checklistInstanceApi.raiseTicket(id, itemId, { note, tatHours, priority }).then(r => r.data),
    setDetailData: (updated) => ({ key: KEYS.instanceDetail(updated.id), data: updated }),
    invalidateKeys: [['checklist-instances'], ['checklist-reports'], ['scores'], ['tickets']],
    successMessage: 'Ticket raised. It counts as a failed check.',
    errorFallback: "Couldn't raise the ticket. Try again.",
    retryable: true,
  });

export const useWaiveChecklistItemMutation = () =>
  useEntityMutation({
    mutationFn: ({ id, itemId, reason }: { id: string; itemId: string; reason: string }) =>
      checklistInstanceApi.waiveItem(id, itemId, reason).then(r => r.data),
    setDetailData: (updated) => ({ key: KEYS.instanceDetail(updated.id), data: updated }),
    invalidateKeys: [['checklist-instances'], ['checklist-reports'], ['scores']],
    successMessage: 'Question waived',
    errorFallback: "Couldn't waive the question. Try again.",
    retryable: true,
  });

export const useUnwaiveChecklistItemMutation = () =>
  useEntityMutation({
    mutationFn: ({ id, itemId }: { id: string; itemId: string }) => checklistInstanceApi.unwaiveItem(id, itemId).then(r => r.data),
    setDetailData: (updated) => ({ key: KEYS.instanceDetail(updated.id), data: updated }),
    invalidateKeys: [['checklist-instances'], ['checklist-reports'], ['scores']],
    successMessage: 'Waiver taken back',
    errorFallback: "Couldn't take the waiver back. Try again.",
    retryable: true,
  });

export const useCompleteAllMutation = () =>
  useEntityMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => checklistInstanceApi.completeAll(id, reason).then(r => r.data),
    setDetailData: (updated) => ({ key: KEYS.instanceDetail(updated.id), data: updated }),
    invalidateKeys: [['checklist-instances'], ['checklist-reports'], ['scores']],
    successMessage: 'Checklist completed',
    errorFallback: "Couldn't complete the checklist. Try again.",
    retryable: true,
  });

export const useMyChecklistDueDatesQuery = (from: string, to: string) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['checklist-instances', 'mine', 'due-dates', from, to] as const,
    queryFn: () => checklistInstanceApi.myDueDates(from, to),
    enabled: !!token,
    retry: handleQueryRetry,
    staleTime: 5 * 60_000,
  });
};

/** Weekly and longer checklists that are not open yet, soonest first. */
export const useUpcomingChecklistsQuery = (scope: 'mine' | 'team', cadence: ChecklistCadence) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['checklist-instances', 'upcoming', scope, cadence] as const,
    queryFn: () => checklistInstanceApi.upcoming(scope, cadence),
    enabled: !!token,
    retry: handleQueryRetry,
    staleTime: 5 * 60_000,
  });
};

/** Critical checklists a head's department still has to hand in. Asked only for heads. */
export const useHeadCriticalRunsQuery = (enabled = true) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['checklist-instances', 'team', 'critical'] as const,
    queryFn: () => checklistInstanceApi.headCritical(),
    enabled: !!token && enabled,
    retry: handleQueryRetry,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
};

export const useMyChecklistAlarmsQuery = () => {
  const { token } = useAuth();
  return useQuery({
    queryKey: CHECKLIST_ALARMS_KEY,
    queryFn: () => checklistInstanceApi.myAlarms(),
    enabled: !!token,
    retry: handleQueryRetry,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
};

export const useSnoozeAlarmMutation = () =>
  useEntityMutation({
    mutationFn: ({ id, choice }: { id: string; choice: AlarmSnoozeChoice }) => checklistInstanceApi.snoozeAlarm(id, choice),
    invalidateKeys: [CHECKLIST_ALARMS_KEY],
    successMessage: 'Alarm snoozed',
    errorFallback: "Couldn't snooze the alarm. Try again.",
    retryable: true,
  });

export const useReopenApprovalMutation = () =>
  useEntityMutation({
    mutationFn: (id: string) => checklistInstanceApi.reopenApproval(id).then(r => r.data),
    setDetailData: (updated) => ({ key: KEYS.instanceDetail(updated.id), data: updated }),
    invalidateKeys: [['checklist-instances']],
    successMessage: 'Approval reopened',
    errorFallback: "Couldn't reopen the approval. Try again.",
    retryable: true,
  });

export { useDepartmentsQuery, useStoresQuery, useAssignableUsersQuery } from '../tickets/hook';
export { useChecklistTemplatesQuery } from '../admin/hook';

export const useChecklistItemPreviousQuery = (instanceId: string, itemId: string, enabled: boolean) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['checklist-instances', 'item-previous', instanceId, itemId],
    queryFn: () => checklistItemHistoryApi.previous(instanceId, itemId).then((r) => r.data),
    enabled: !!token && enabled,
    retry: handleQueryRetry,
    staleTime: 5 * 60_000,
  });
};

export const useChecklistItemHistoryQuery = (instanceId: string, enabled: boolean) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['checklist-instances', 'item-history', instanceId],
    queryFn: () => checklistItemHistoryApi.get(instanceId).then((r) => r.data),
    enabled: !!token && enabled,
    retry: handleQueryRetry,
  });
};
