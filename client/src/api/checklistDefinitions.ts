import { apiFetch } from './http';
import { shrinkImages } from '../lib/compressImage';
import { arrayField, withArrayDefaults, normalizeWith, n } from './normalize';

export const CHECKLIST_SCORING_MODES = ['RULE', 'POINTS'] as const;
export type ChecklistScoringMode = (typeof CHECKLIST_SCORING_MODES)[number];

export type ChecklistExhibitionReset = 'EXHIBITION' | 'DAILY';

export type ChecklistRecurrence = 'DAILY' | 'TWICE_WEEKLY' | 'WEEKLY' | 'TWICE_MONTHLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY' | 'ONE_TIME';

export type ChecklistItemType =
  | 'STANDARD' | 'AUDIT' | 'NUMBER_ENTRY' | 'RATING'
  | 'YES_NO' | 'PASS_FAIL' | 'MULTIPLE_CHOICE' | 'DROPDOWN' | 'TEXT_BOX' | 'DATE_TIME'
  | 'GPS' | 'SIGNATURE' | 'DUAL_SIGNATURE' | 'QR_SCAN' | 'CASH_TALLY' | 'VIDEO_UPLOAD';

export type ChecklistAssigneeRole =
  | 'STORE_MANAGER' | 'FLOOR_MANAGER' | 'CASHIER' | 'SECURITY' | 'HOUSEKEEPING' | 'OPERATIONS';

export type ChecklistIcon =
  | 'store' | 'clock' | 'star' | 'check' | 'shield' | 'alert-triangle' | 'hash' | 'shield-check' | 'calendar'
  | 'gem' | 'sparkles' | 'key' | 'lock' | 'sun' | 'moon' | 'brush' | 'package' | 'truck' | 'wrench' | 'camera' | 'banknote';

export type ChecklistConditionalAction = 'REQUIRE_PHOTO' | 'ASK_REASON' | 'CREATE_ISSUE' | 'NOTIFY_AREA_MANAGER';

export type ChecklistResponseMode = 'SHARED' | 'PER_DEPARTMENT' | 'PER_USER';

export type ChecklistDefinitionItem = {
  id: string;
  label: string;
  order: number;
  floor: string | null;
  section: string | null;
  sectionOwnerId: string | null;
  requiredImageCount: number;
  maxImageCount: number | null;
  requiresLivePhoto: boolean;
  referenceImageUrl?: string | null;
  isCritical: boolean;
  allowNotApplicable?: boolean;
  itemType: ChecklistItemType;
  auditUserIds: string[];
  auditOccupations: string[];
  auditLeftOut: string[];
  accessories: string[];
  accessoriesFemale: string[];
  accessoriesMale: string[];
  accessoriesByType: Record<string, string[]> | null;
  criticalAccessories: string[];
  accessoryPoints?: Record<string, number> | null;
  auditPhotoOnlyOnMiss?: boolean;
  numberEntryUnit: string | null;
  numberEntryMin: number | null;
  numberEntryMax: number | null;
  ratingScale: number | null;
  options: string[];
  gpsTargetLat: number | null;
  gpsTargetLng: number | null;
  gpsRadiusMeters: number | null;
  signatureLabels: string[];
  qrExpectedValue: string | null;
  cashExpectedAmount: number | null;
  acceptableAnswers: string[] | null;
  acceptableMin: number | null;
  acceptableMax: number | null;
  yesActions: ChecklistConditionalAction[];
  noActions: ChecklistConditionalAction[];
  definitionId: string;
};

export type ChecklistDefinition = {
  id: string;
  name: string;
  description: string | null;
  storeIds: string[];
  recurrence: ChecklistRecurrence;
  scoringMode?: ChecklistScoringMode;
  startDate: string;
  opensTime: string | null;
  cutoffTime: string | null;
  lateUntilTime: string | null;
  isActive: boolean;
  assigneeIds: string[];
  reviewerIds: string[];
  assigneeRoles: ChecklistAssigneeRole[];
  icon: ChecklistIcon;
  activeWeekdays: number[] | null;
  occurrenceDays: number[] | null;
  endDate?: string | null;
  exhibitionRanges?: ExhibitionRange[] | null;
  exhibitionReset?: ChecklistExhibitionReset;
  earlyDays?: number;
  lateDays?: number;
  staysOpen?: boolean;
  isCritical?: boolean;
  isVeryCritical?: boolean;
  headGraceDays?: number;
  includeOnLeave?: boolean;
  responseMode: ChecklistResponseMode;
  departmentNames: string[];
  version: number;
  createdBy: string;
  createdAt: string;
  items: ChecklistDefinitionItem[];
  completionRate: number | null;
  currentRate: number | null;
  qualityRate: number | null;
  issueRate: number | null;
};

export type ChecklistRevisionPart = { label: string; from: string | null; to: string | null };

export type ChecklistRevisionChange = {
  group: 'setup' | 'questions' | 'people';
  kind: 'added' | 'removed' | 'changed';
  label: string;
  from?: string | null;
  to?: string | null;
  names?: string[];
  parts?: ChecklistRevisionPart[];
};

export type ChecklistRevision = {
  id: string;
  action: 'created' | 'revised' | 'paused' | 'resumed' | 'deleted' | 'restored';
  version: number | null;
  at: string;
  actor: { name: string; avatarUrl: string | null };
  /** Null when the log no longer holds what came before this save. */
  changes: ChecklistRevisionChange[] | null;
};

export type ChecklistRevisionPage = { revisionCount: number; entries: ChecklistRevision[]; nextPage: number | null };

export type ApiResponse<T> = { success: boolean; data: T };

export type LiveRunsSummary = { refreshed: number; updated: number; kept: number };

export type CreateChecklistDefinitionItemPayload = {
  id?: string;
  label: string;
  order?: number;
  floor?: string | null;
  section?: string | null;
  sectionOwnerId?: string | null;
  requiredImageCount?: number;
  maxImageCount?: number;
  requiresLivePhoto?: boolean;
  referenceImageUrl?: string | null;
  isCritical?: boolean;
  allowNotApplicable?: boolean;
  itemType?: ChecklistItemType;
  auditUserIds?: string[];
  auditOccupations?: string[];
  auditLeftOut?: string[];
  accessories?: string[];
  accessoriesFemale?: string[];
  accessoriesMale?: string[];
  accessoriesByType?: Record<string, string[]>;
  criticalAccessories?: string[];
  accessoryPoints?: Record<string, number>;
  auditPhotoOnlyOnMiss?: boolean;
  numberEntryUnit?: string;
  numberEntryMin?: number;
  numberEntryMax?: number;
  ratingScale?: number;
  options?: string[];
  gpsTargetLat?: number;
  gpsTargetLng?: number;
  gpsRadiusMeters?: number;
  signatureLabels?: string[];
  qrExpectedValue?: string;
  cashExpectedAmount?: number;
  acceptableAnswers?: string[];
  acceptableMin?: number;
  acceptableMax?: number;
  yesActions?: ChecklistConditionalAction[];
  noActions?: ChecklistConditionalAction[];
};

/** One exhibition of a roster: inclusive YYYY-MM-DD days and where it is held. */
export type ExhibitionRange = { start: string; end: string; location?: string; venue?: string; venueClass?: string };

/** The other daily checklists on some stores, and the roster the most recently edited one carries. */
export type ExhibitionSibling = {
  id: string;
  name: string;
  isActive: boolean;
  hasRoster: boolean;
  exhibitionRanges: ExhibitionRange[] | null;
  storeIds: string[];
};

export type ExhibitionSiblings = {
  roster: ExhibitionRange[] | null;
  definitions: ExhibitionSibling[];
};

/** Settings one checklist can hand to others. Questions, people and stores always stay each checklist's own. */
export type SharedSetting = 'times' | 'activeWeekdays' | 'dayWindow' | 'critical' | 'veryCritical' | 'includeOnLeave' | 'responseMode' | 'scoringMode' | 'reviewers';

/** Another checklist that runs as often, with the stores it is in and the departments that fill it. */
export type ChecklistSibling = {
  id: string;
  name: string;
  isActive: boolean;
  storeIds: string[];
  departmentIds: string[];
};

export type ShareSettingsResult = Record<'applied' | 'failed', { id: string; name: string }[]>;

export type CreateChecklistDefinitionPayload = {
  name: string;
  description?: string;
  storeIds: string[];
  recurrence: ChecklistRecurrence;
  scoringMode?: ChecklistScoringMode;
  startDate: string;
  opensTime?: string;
  cutoffTime?: string;
  lateUntilTime?: string;
  assigneeIds: string[];
  reviewerIds?: string[];
  assigneeRoles?: ChecklistAssigneeRole[];
  icon?: ChecklistIcon;
  activeWeekdays?: number[] | null;
  occurrenceDays?: number[] | null;
  endDate?: string | null;
  exhibitionRanges?: ExhibitionRange[] | null;
  exhibitionReset?: ChecklistExhibitionReset;
  earlyDays?: number;
  lateDays?: number;
  staysOpen?: boolean;
  isCritical?: boolean;
  isVeryCritical?: boolean;
  headGraceDays?: number;
  includeOnLeave?: boolean;
  responseMode?: ChecklistResponseMode;
  items: CreateChecklistDefinitionItemPayload[];
};

export type UpdateChecklistDefinitionPayload = CreateChecklistDefinitionPayload & { version: number };

export type DefinitionSort = 'name' | 'name-desc' | 'newest' | 'oldest';

export type ListChecklistDefinitionsParams = {
  storeId?: string;
  departmentId?: string;
  assigneeId?: string;
  search?: string;
  recurrence?: ChecklistRecurrence;
  isActive?: boolean;
  draft?: boolean;
  /** Only audits, the ones scored in marks. */
  audit?: boolean;
  createdFrom?: string;
  createdTo?: string;
  sort?: DefinitionSort;
  page?: number;
  limit?: number;
};

export type ChecklistDefinitionsPage = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
};

export type ChecklistDefinitionCounts = {
  total: number;
  active: number;
  draft: number;
  paused: number;
  /** Audits in any state, so these are counted above too. */
  audit: number;
};

export type ChecklistDefinitionsSummary = ChecklistDefinitionCounts & {
  /** The same for each way of repeating. One that no checklist has is left out. */
  repeats: Partial<Record<ChecklistRecurrence, ChecklistDefinitionCounts>>;
};

export type ChecklistDefinitionsSummaryParams = Pick<ListChecklistDefinitionsParams, 'storeId' | 'departmentId' | 'assigneeId' | 'search' | 'recurrence' | 'createdFrom' | 'createdTo'>;

const buildQuery = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, value);
  }
  const query = search.toString();
  return query ? `?${query}` : '';
};

const definitionItemDefaults = withArrayDefaults({
  auditUserIds: arrayField(n.string()),
  auditOccupations: arrayField(n.string()),
  auditLeftOut: arrayField(n.string()),
  accessories: arrayField(n.string()),
  accessoriesFemale: arrayField(n.string()),
  accessoriesMale: arrayField(n.string()),
  accessoriesByType: n.record(n.array(n.string())).nullable().catch(null),
  criticalAccessories: arrayField(n.string()),
  options: arrayField(n.string()),
  signatureLabels: arrayField(n.string()),
  yesActions: arrayField(n.string()),
  noActions: arrayField(n.string()),
});

const definitionDefaults = withArrayDefaults({
  storeIds: arrayField(n.string()),
  assigneeIds: arrayField(n.string()),
  departmentNames: arrayField(n.string()),
  reviewerIds: arrayField(n.string()),
  assigneeRoles: arrayField(n.string()),
  items: arrayField(definitionItemDefaults),
});

const normalizeDefinition = (raw: unknown) => normalizeWith<ChecklistDefinition>(definitionDefaults, raw);
const normalizeDefinitions = (raw: unknown[]) => raw.map(normalizeDefinition);

export type ChecklistScoringGap = {
  id: string;
  name: string;
  recurrence: ChecklistRecurrence;
  scoringMode?: ChecklistScoringMode;
  scorable: number;
  unscored: number;
  labels: string[];
};

export const checklistDefinitionApi = {
  uploadReferenceImage: async (file: File) => {
    const formData = new FormData();
    const [shrunk] = await shrinkImages([file]);
    formData.append('image', shrunk ?? file);
    return apiFetch<ApiResponse<{ url: string }>>('/checklist-definitions/reference-image', { method: 'POST', body: formData }).then((r) => r.data.url);
  },

  getExhibitionSiblings: (storeIds: string[], excludeId?: string) =>
    apiFetch<ApiResponse<ExhibitionSiblings>>(`/checklist-definitions/exhibition-roster${buildQuery({ storeIds: storeIds.join(','), excludeId })}`).then((r) => r.data),

  applyExhibitionRoster: (payload: { storeIds: string[]; excludeId?: string; definitionIds: string[]; exhibitionRanges: ExhibitionRange[] }) =>
    apiFetch<ApiResponse<{ applied: { id: string; name: string }[] }>>('/checklist-definitions/exhibition-roster', { method: 'POST', body: JSON.stringify(payload) }).then((r) => r.data),

  startNextExhibition: (id: string, payload: { end: string; location?: string; venue?: string; venueClass?: string }) =>
    apiFetch<ApiResponse<{ applied: { id: string; name: string }[]; exhibitionRanges: ExhibitionRange[] }>>(`/checklist-definitions/${id}/next-exhibition`, { method: 'POST', body: JSON.stringify(payload) }).then((r) => r.data),

  getSiblings: (id: string) =>
    apiFetch<ApiResponse<ChecklistSibling[]>>(`/checklist-definitions/${id}/siblings`).then((r) => r.data),

  shareSettings: (id: string, payload: { settings: SharedSetting[]; definitionIds: string[] }) =>
    apiFetch<ApiResponse<ShareSettingsResult>>(`/checklist-definitions/${id}/share-settings`, { method: 'POST', body: JSON.stringify(payload) }).then((r) => r.data),

  getScoringGaps: () => apiFetch<ApiResponse<ChecklistScoringGap[]>>('/checklist-definitions/scoring-gaps'),

  getAll: (params: ListChecklistDefinitionsParams = {}) =>
    apiFetch<ApiResponse<ChecklistDefinition[]> & { meta: ChecklistDefinitionsPage }>(`/checklist-definitions${buildQuery({
      storeId: params.storeId,
      departmentId: params.departmentId,
      assigneeId: params.assigneeId,
      search: params.search,
      recurrence: params.recurrence,
      isActive: params.isActive === undefined ? undefined : String(params.isActive),
      draft: params.draft === undefined ? undefined : String(params.draft),
      audit: params.audit === undefined ? undefined : String(params.audit),
      createdFrom: params.createdFrom,
      createdTo: params.createdTo,
      sort: params.sort,
      page: params.page === undefined ? undefined : String(params.page),
      limit: params.limit === undefined ? undefined : String(params.limit),
    })}`).then((r) => ({ ...r, data: normalizeDefinitions(r.data) })),

  getSummary: (params: ChecklistDefinitionsSummaryParams = {}) =>
    apiFetch<ApiResponse<ChecklistDefinitionsSummary>>(`/checklist-definitions/summary${buildQuery({
      storeId: params.storeId,
      departmentId: params.departmentId,
      assigneeId: params.assigneeId,
      search: params.search,
      recurrence: params.recurrence,
      createdFrom: params.createdFrom,
      createdTo: params.createdTo,
    })}`).then((r) => r.data),

  getOne: (id: string) =>
    apiFetch<ApiResponse<ChecklistDefinition>>(`/checklist-definitions/${id}`).then((r) => ({
      ...r,
      data: normalizeDefinition(r.data),
    })),

  getRevisions: (id: string, page: number) =>
    apiFetch<ApiResponse<ChecklistRevisionPage>>(`/checklist-definitions/${id}/revisions${buildQuery({ page: String(page) })}`).then((r) => r.data),

  create: (payload: CreateChecklistDefinitionPayload) =>
    apiFetch<ApiResponse<ChecklistDefinition>>('/checklist-definitions', { method: 'POST', body: JSON.stringify(payload) })
      .then((r) => ({ ...r, data: normalizeDefinition(r.data) })),

  update: (id: string, payload: UpdateChecklistDefinitionPayload) =>
    apiFetch<ApiResponse<ChecklistDefinition> & { liveRuns?: LiveRunsSummary; wentLive?: boolean; paused?: boolean; lateToday?: boolean }>(`/checklist-definitions/${id}`, { method: 'PUT', body: JSON.stringify(payload) })
      .then((r) => ({ ...r, data: normalizeDefinition(r.data) })),

  setActive: (id: string, isActive: boolean) =>
    apiFetch<ApiResponse<ChecklistDefinition>>(`/checklist-definitions/${id}/active`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }).then((r) => ({ ...r, data: normalizeDefinition(r.data) })),

  remove: (id: string) =>
    apiFetch<ApiResponse<{ deleted: boolean }>>(`/checklist-definitions/${id}`, { method: 'DELETE' }),

  restore: (id: string) =>
    apiFetch<ApiResponse<unknown>>(`/checklist-definitions/${id}/restore`, { method: 'POST' }),
};
