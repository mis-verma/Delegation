import { shrinkImages } from '../lib/compressImage';
import { apiFetch, type PendingApprovalPreview, type UploadProgress } from './http';
import { fileParts, uploadKeepingCopy } from '../lib/persistentUpload';
import { captureTimeOf } from '../lib/captureTime';
import { arrayField, withArrayDefaults, normalizeWith, n } from './normalize';
import type { ApiResponse, ChecklistRecurrence, ChecklistScoringMode, ChecklistItemType, ChecklistConditionalAction } from './checklistDefinitions';

/** A cadence tab on the checklist lists; Weekly covers twice-weekly runs and Monthly twice-monthly ones (server-side). */
export type ChecklistCadence = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
import type { CaptureMethod } from './ticket';

export type ChecklistRunSort = 'recent' | 'due' | 'title';

export type ChecklistInstanceStatus = 'OPEN' | 'DUE' | 'COMPLETED' | 'OVERDUE';
export type ChecklistVerificationStatus = 'NOT_SUBMITTED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

export type ChecklistImagePurpose = 'GENERAL' | 'CONDITIONAL_YES' | 'CONDITIONAL_NO';

export type ChecklistInstanceImage = {
  id:                      string;
  url:                     string;
  originalFilename:        string | null;
  mimeType:                string;
  sizeBytes:               number;
  captureMethod:           CaptureMethod;
  purpose:                 ChecklistImagePurpose;
  checklistInstanceItemId: string;
  uploadedBy:              string;
  createdAt:               string;
  takenAt?:                string | null;
  reusedFromEarlier?:      boolean;
  takenBeforeRun?:         boolean;
  qualityFlags?:           string | null;
  reviewStatus?:           PhotoReviewStatus;
  reviewReason?:           string | null;
  reviewedBy?:             string | null;
  reviewedAt?:             string | null;
};

export type PhotoReviewStatus = 'NONE' | 'REJECTED' | 'ACCEPTED';
export type PhotoReviewReason = 'BLURRY' | 'TEXT_UNREADABLE' | 'CROPPED' | 'OTHER';

export type ChecklistInstanceItemSubmissionImage = {
  id:             string;
  url:            string;
  originalFilename: string | null;
  mimeType:       string;
  sizeBytes:      number;
  captureMethod:  CaptureMethod;
  submissionId:   string;
  uploadedBy:     string;
  createdAt:      string;
};

export type ChecklistInstanceItemSubmissionAccessory = { name: string; checked: boolean; isCritical?: boolean; points?: number };

export type ChecklistInstanceItemSubmissionUser = {
  id:        string;
  firstName: string;
  lastName:  string | null;
  storeId:   string | null;
  isActive?: boolean;
  gender?:   'FEMALE' | 'MALE' | null;
};

export type ChecklistAuditDressTypeOption = { id: string; name: string; gender: 'FEMALE' | 'MALE' | null };

export type ChecklistInstanceItemSubmission = {
  id:          string;
  itemId:      string;
  userId:      ChecklistInstanceItemSubmissionUser;
  accessories: ChecklistInstanceItemSubmissionAccessory[];
  remarks:     string | null;
  isDone:      boolean;
  isNotApplicable: boolean;
  completedAt: string | null;
  images:      ChecklistInstanceItemSubmissionImage[];
  dressType?:  { id: string; name: string } | null;
};

export type ChecklistInstanceItem = {
  id:                 string;
  label:              string;
  order:              number;
  /** The level above section, so a building's floors group their own areas. */
  floor:              string | null;
  section:            string | null;
  /** Who answers for this section. */
  sectionOwnerId:     string | null;
  isDone:             boolean;
  completedAt:        string | null;
  completedBy:        string | null;
  definitionItemId?:  string | null;
  referenceImageUrl?: string | null;
  completedByName:    string | null;
  requiredImageCount: number;
  maxImageCount:      number | null;
  requiresLivePhoto:  boolean;
  isCritical:         boolean;
  allowNotApplicable?: boolean;
  /** False when this run's departments and stores let people mark N/A without writing why. */
  naCommentRequired?: boolean;
  auditPhotoOnlyOnMiss?: boolean;
  itemType:           ChecklistItemType;
  accessories:        string[];
  numberEntryUnit:    string | null;
  numberEntryMin:     number | null;
  numberEntryMax:     number | null;
  ratingScale:        number | null;
  numericValue:       number | null;
  options:            string[];
  booleanAnswer:      'YES' | 'NO' | null;
  textValue:          string | null;
  dateValue:          string | null;
  gpsTargetLat:       number | null;
  gpsTargetLng:       number | null;
  gpsRadiusMeters:    number | null;
  gpsLat:             number | null;
  gpsLng:             number | null;
  gpsAccuracy:        number | null;
  gpsCapturedAt:      string | null;
  signatureLabels:    string[];
  signatureValue:     string | null;
  secondSignatureValue: string | null;
  qrExpectedValue:    string | null;
  cashExpectedAmount: number | null;
  yesActions:         ChecklistConditionalAction[];
  noActions:          ChecklistConditionalAction[];
  acceptableAnswers:  string[] | null;
  acceptableMin:      number | null;
  acceptableMax:      number | null;
  conditionalReasonValue: string | null;
  remarks:            string | null;
  isNotApplicable:    boolean;
  /** The reviewer's own note on this question, left when they approved the run. */
  reviewRemark:       string | null;
  sendBackNote:       string | null;
  sendBackCount:      number;
  sendBackPhotoOnly?: boolean;
  waivedAt:           string | null;
  waivedBy:           string | null;
  waiveReason:        string | null;
  issueId:            string | null;
  reviewTicketId?:    string | null;
  instanceId:         string;
  images:             ChecklistInstanceImage[];
  submissions:        ChecklistInstanceItemSubmission[];
  dressTypeOptions?:  ChecklistAuditDressTypeOption[];
};

export type ChecklistInstance = {
  id:               string;
  definitionId:     string;
  title:            string;
  recurrence:       ChecklistRecurrence;
  scoringMode?:     ChecklistScoringMode;
  storeId:          string;
  opensTime:        string | null;
  cutoffTime:       string | null;
  lateUntilTime?:   string | null;
  earlyDays?:       number;
  lateDays?:        number;
  /** Never closes by itself: it can be filled, late after its due date, until it is submitted. */
  staysOpen?:       boolean;
  /** Its department head may complete it once their team misses it. */
  isCritical?:      boolean;
  headClosesAt?:    string | null;
  /** The viewer is that head and may complete it now. Only the run's own page sends it. */
  canCompleteAsHead?: boolean;
  assigneeIds:      string[];
  reviewerIds:      string[];
  periodKey:        string;
  periodStart:      string;
  periodEnd:        string;
  generatedAt:      string;
  verificationStatus: ChecklistVerificationStatus;
  completedFirstAt?:  string | null;
  submittedAt:        string | null;
  submittedBy:        string | null;
  submittedByName:    string | null;
  isMissed?:          boolean;
  isEnded?:           boolean;
  isLate?:            boolean;
  endedAt?:           string;
  verifiedBy:         string | null;
  /** The verifier's name, resolved by the server. verifiedBy on its own is only an id. */
  verifiedByName?:    string | null;
  verifiedAt:         string | null;
  verificationNote:   string | null;
  approvalStage?:     'HOD' | 'PC' | null;
  hodApprovedBy?:     string | null;
  hodApprovedAt?:     string | null;
  sentBackAt?:        string | null;
  sentBackFixBy?:     string | null;
  coordinatorRun?:    boolean;
  /** A run on an exhibition day: one for the whole exhibition, or a fresh one each exhibition day. */
  exhibition?:        boolean;
  rejectionCount?:    number;
  items:            ChecklistInstanceItem[];
};

export type SendBackChecklistInstancePayload = { itemIds: string[]; note: string; photoOnlyItemIds?: string[]; fixByHours?: number };
export type VerifyChecklistInstancePayload = { action: 'APPROVE' | 'REJECT'; note?: string; fixByHours?: number };

export type ComplianceReportGroupBy = 'day' | 'week' | 'month' | 'year' | 'none';

export type ComplianceReportRow = {
  bucket: string;
  totalItems: number;
  doneItems: number;
  completionRate: number | null;
  itemsRequiringPhotos: number;
  qualityRate: number | null;
  gatedBooleanItems: number;
  issueRate: number | null;
  submittedInstances: number;
  firstAttemptApproved: number;
  approvalRate: number | null;
  complianceRate: number | null;
  scoredAnswers: number;
  dueRuns: number;
  pendingRuns?: number;
  weightedGood?: number;
  weightedScored?: number;
  itemsDonePct?: number | null;
  itemsDone?: number;
  itemsApplicable?: number;
  rankable?: boolean;
};

export type ChecklistStoreDailyRow = {
  storeId: string;
  storeName: string;
  day: string;
  completionRate: number | null;
  complianceRate: number | null;
  doneItems: number;
  totalItems: number;
  weightedGood: number;
  weightedScored: number;
  itemsDonePct?: number | null;
  itemsDone?: number;
  itemsApplicable?: number;
  rankable?: boolean;
  dueRuns: number;
};

export type ChecklistDepartmentMonthlyRow = {
  departmentId: string;
  departmentName: string;
  month: string;
  completionRate: number | null;
  complianceRate: number | null;
  doneItems: number;
  totalItems: number;
  weightedGood: number;
  weightedScored: number;
  itemsDonePct?: number | null;
  itemsDone?: number;
  itemsApplicable?: number;
  rankable?: boolean;
  dueRuns: number;
};

export type ChecklistScoreRun = {
  id: string;
  title: string;
  storeName: string;
  day: string;
  doneItems: number;
  totalItems: number;
  completionRate: number | null;
  complianceRate: number | null;
  verificationStatus: string;
};

export type ChecklistStoreComplianceRow = {
  storeId: string;
  storeName: string;
  completionRate: number | null;
  qualityRate: number | null;
  approvalRate: number | null;
  complianceRate: number | null;
  dueRuns: number;
  items: number;
  itemsDonePct?: number | null;
  itemsDone?: number;
  itemsApplicable?: number;
  weightedGood?: number;
  weightedScored?: number;
  rankable?: boolean;
};

const buildQuery = (params: Record<string, string | number | boolean | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
};

export const toDayParam = (value: string): string => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const checklistInstanceArrayDefaults = withArrayDefaults({
  assigneeIds: arrayField(n.string()),
  reviewerIds: arrayField(n.string()),
  items: arrayField(n.unknown()),
});
const normalizeInstance = (raw: unknown) => normalizeWith<ChecklistInstance>(checklistInstanceArrayDefaults, raw);
const normalizeInstances = (raw: unknown[]) => raw.map(normalizeInstance);

export type ChecklistInstancePage = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
};

type PageParams = { page?: number; limit?: number };

export type ApprovalResponseStatus = 'pending' | 'approved' | 'sent_back';

export type ApprovalCounts = { total: number; pending: number; approved: number; sentBack: number };

/** One checklist at one store, with how many responses came in and how many still wait for the viewer. */
export type ApprovalBoardEntry = ApprovalCounts & { definitionId: string; storeId: string; name: string; storeName: string; latestDay: string };

/** canDecide: it is this viewer's turn to approve it or send it back. */
export type ApprovalResponse = ChecklistInstance & { canDecide: boolean };

export type ApprovalResponsesPage = {
  data: ApprovalResponse[];
  meta: ChecklistInstancePage & { checklist: { name: string; storeName: string } | null; counts: ApprovalCounts };
};

export type ChecklistInstanceSummary = {
  total: number;
  completed: number;
  pending: number;
  due: number;
  overdue: number;
  olderOpen?: number;
  missed: number;
  dueRuns: number;
  completionPct: number | null;
  notCounted: number;
  window: { from: string; to: string; asOf: string };
  totalItems: number;
  doneItems: number;
  newToday: number;
};

export type MyApprovalStatus = {
  withApprover: number;
  sentBack: number;
  oldestWaitingSince: string | null;
  heads: string[];
};

export type FormerPerson = {
  id:             string;
  firstName:      string;
  lastName:       string | null;
  role:           string;
  departmentName: string | null;
  storeName:      string | null;
  leftAt:         string;
  runsAssigned:   number;
  runsWorked:     number;
  auditsOnThem:   number;
};

export type FormerPersonName = {
  id:        string;
  firstName: string;
  lastName:  string | null;
  email:     string;
};

export type PersonRun = {
  id:                 string;
  title:              string;
  storeName:          string | null;
  periodStart:        string;
  verificationStatus: ChecklistVerificationStatus;
  total:              number;
  done:               number;
  theirs:             number;
};

export type AuditHistoryRow = {
  id:              string;
  itemLabel:       string;
  checklistTitle:  string;
  periodStart:     string;
  completedAt:     string | null;
  remarks:         string | null;
  isNotApplicable: boolean;
  storeId:         string;
  storeName:       string | null;
  personFirstName: string;
  personLastName:  string | null;
  personIsActive:  boolean;
  accessories:    ChecklistInstanceItemSubmissionAccessory[];
  images:         Pick<ChecklistInstanceItemSubmissionImage, 'id' | 'url' | 'originalFilename' | 'captureMethod' | 'createdAt'>[];
};

export type ChecklistPendingApproval = {
  id: string;
  title: string;
  storeName: string | null;
  submittedBy?: string | null;
  submittedById?: string | null;
  waitingSince: string;
};

// 'partial' is a day of a folded checklist where some people filled it and some did not.
export type WeeklyCellState = 'done' | 'late' | 'missed' | 'open' | 'partial' | 'holiday' | 'off' | 'noExhibition' | 'upcoming' | 'summary';
// 'scope' gives one row per person's copy of a checklist. 'checklist' folds them into one row per checklist.
export type PeriodReportGrouping = 'scope' | 'checklist';
export type WeeklyCell = {
  date: string;
  state: WeeklyCellState;
  runId: string | null;
  done: number;
  total: number;
  compliance: number | null;
  due?: number;
  onTime?: number;
  late?: number;
  missed?: number;
  open?: number;
  rate?: number | null;
  completion?: number | null;
} & Partial<FillCounts>;
export type FillCounts = {
  questionsDue: number;
  questionsDone: number;
  questionsPct: number | null;
  answersGood: number;
  answersChecked: number;
};
export type ReportScore = {
  due: number;
  completed: number;
  onTime: number;
  late: number;
  missed: number;
  open: number;
  rate: number | null;
  completion: number | null;
  compliance: number | null;
  onTimeOfFinishedPct: number | null;
  metDeadlinePct: number | null;
  rankable: boolean;
} & Partial<FillCounts>;
export type StoreScore = ReportScore & { storeId: string; storeName: string };
export type DepartmentScore = ReportScore & { departmentId: string; departmentName: string };
export type WeeklyReport = {
  from: string;
  to: string;
  weekStart: string;
  kind: 'day' | 'month';
  columns: { key: string; label: string }[];
  days: string[];
  holidays: Record<string, string>;
  rows: (ReportScore & { definitionId: string; scopeKey: string; name: string; recurrence?: ChecklistRecurrence; storeId: string; storeName: string; cells: WeeklyCell[] })[];
  byStore: StoreScore[];
  summary: ReportScore;
};

export type ChecklistDueDate = {
  definitionId: string;
  name: string;
  recurrence: ChecklistRecurrence;
  dueOn: string;
  earlyDays: number;
  lateDays: number;
};

/** A weekly or longer checklist that is not open yet: the next day it opens and is due. */
export type UpcomingChecklist = {
  definitionId: string;
  name: string;
  recurrence: ChecklistRecurrence;
  opensOn: string;
  dueOn: string;
  assigneeIds: string[];
  storeIds: string[];
};

/** A critical checklist of a head's department that isn't handed in yet. */
export type HeadCriticalRun = {
  id: string;
  title: string;
  recurrence: ChecklistRecurrence;
  storeName: string | null;
  assigneeNames: string[];
  dueOn: string;
  sentBack: boolean;
  /** The team missed it, so the head may complete it. */
  canComplete: boolean;
  headClosesAt: string;
  totalItems: number;
  doneItems: number;
};

export type AlarmSnoozeChoice = '10m' | '30m' | '2h' | 'tomorrow';

export type ChecklistAlarm = {
  instanceId: string;
  title: string;
  kind: 'CLOSING' | 'DUE';
  deadlineAt: string;
  closesAt: string;
  late: boolean;
  staysOpen: boolean;
  /** The viewer's team missed this critical checklist, and it is theirs to complete now. */
  asHead: boolean;
  openItems: number;
  /** The open questions in checklist order; at most 30, so `openItems` can be larger. */
  openQuestions: string[];
  snoozeChoices: AlarmSnoozeChoice[];
  snoozedUntil: string | null;
  /** When the server last rang it (an alarm time, 30 min before a daily one closes, or when a snooze ran out); the app rings once for each new value. */
  rungAt: string | null;
};

export const checklistInstanceApi = {
  getMine: (
    filter: {
      status?: ChecklistInstanceStatus; storeId?: string; recurrence?: ChecklistRecurrence; cadence?: ChecklistCadence; verificationStatus?: ChecklistVerificationStatus; departmentId?: string; assigneeIds?: string[];
      from?: string; to?: string;
    } = {},
    paging: PageParams = {},
  ) =>
    apiFetch<ApiResponse<ChecklistInstance[]> & { meta: ChecklistInstancePage }>(
      `/checklist-instances/mine${buildQuery({
        ...filter,
        assigneeIds: filter.assigneeIds?.length ? filter.assigneeIds.join(',') : undefined,
        ...paging,
      })}`,
    ).then(r => ({ ...r, data: normalizeInstances(r.data) })),

  getMyFocus: () =>
    apiFetch<ApiResponse<ChecklistInstance[]>>('/checklist-instances/mine/focus').then(r => normalizeInstances(r.data)),

  getFormerPeople: () =>
    apiFetch<ApiResponse<FormerPerson[]>>('/checklist-instances/former-people').then(r => r.data),

  getFormerPeopleNames: () =>
    apiFetch<ApiResponse<FormerPersonName[]>>('/checklist-instances/former-people/names').then(r => r.data),

  getPersonRuns: (userId: string, paging: PageParams = {}) =>
    apiFetch<ApiResponse<PersonRun[]> & { meta: ChecklistInstancePage }>(
      `/checklist-instances/former-people/${userId}/runs${buildQuery({ ...paging })}`,
    ),

  getAuditHistory: (filter: { storeId?: string; personId?: string; from?: string; to?: string } = {}, paging: PageParams = {}) =>
    apiFetch<ApiResponse<AuditHistoryRow[]> & { meta: ChecklistInstancePage }>(
      `/checklist-instances/audit-history${buildQuery({ ...filter, from: filter.from ? toDayParam(filter.from) : undefined, to: filter.to ? toDayParam(filter.to) : undefined, ...paging })}`,
    ),

  getSummary: (filter: {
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
  } = {}) =>
    apiFetch<ApiResponse<ChecklistInstanceSummary>>(
      `/checklist-instances/summary${buildQuery({
        mine: filter.mine ? '1' : undefined,
        scope: filter.scope,
        excludeOwn: filter.excludeOwn ? '1' : undefined,
        storeId: filter.storeId,
        assigneeId: filter.assigneeId,
        assigneeIds: filter.assigneeIds?.length ? filter.assigneeIds.join(',') : undefined,
        definitionId: filter.definitionId,
        recurrence: filter.recurrence,
        cadence: filter.cadence,
        verificationStatus: filter.verificationStatus,
        departmentId: filter.departmentId,
        from: filter.from ? toDayParam(filter.from) : undefined,
        to: filter.to ? toDayParam(filter.to) : undefined,
        includeDeleted: filter.includeDeleted ? '1' : undefined,
      })}`,
    ),

  getMyApprovalStatus: (): Promise<MyApprovalStatus> =>
    apiFetch<ApiResponse<MyApprovalStatus>>('/checklist-instances/mine/approval-status').then(r => r.data),

  getPendingApprovalPreview: (): Promise<PendingApprovalPreview<ChecklistPendingApproval>> =>
    apiFetch<ApiResponse<ChecklistPendingApproval[]> & { meta?: { total: number; over24h?: number } }>('/checklist-instances/pending-approval-preview')
      .then(r => ({ rows: r.data, total: r.meta?.total ?? r.data.length, over24h: r.meta?.over24h ?? 0 })),

  getOne: (id: string) =>
    apiFetch<ApiResponse<ChecklistInstance>>(`/checklist-instances/${id}`)
      .then(r => ({ ...r, data: normalizeInstance(r.data) })),

  /** Every repeating checklist, or only the daily ones with `daily`. */
  getPeriodReport: (from: string, to: string, storeId?: string, departmentId?: string, groupBy?: PeriodReportGrouping, daily = false) =>
    apiFetch<ApiResponse<WeeklyReport>>(`/checklist-instances/reports/period${buildQuery({ from, to, storeId, departmentId, groupBy, daily: daily ? '1' : undefined })}`),

  getDepartmentScores: (from: string, to: string, storeId?: string) =>
    apiFetch<ApiResponse<DepartmentScore[]>>(`/checklist-instances/reports/departments${buildQuery({ from, to, storeId })}`),

  getForDefinition: (definitionId: string, paging: PageParams = {}) =>
    apiFetch<ApiResponse<ChecklistInstance[]> & { meta: ChecklistInstancePage }>(
      `/checklist-instances${buildQuery({ definitionId, ...paging })}`,
    ).then(r => ({ ...r, data: normalizeInstances(r.data) })),

  list: (filter: { storeId?: string; assigneeId?: string; definitionId?: string; status?: ChecklistInstanceStatus; cadence?: ChecklistCadence; from?: string; to?: string; includeDeleted?: boolean; excludeOwn?: boolean; sort?: ChecklistRunSort; q?: string } & PageParams = {}) =>
    apiFetch<ApiResponse<ChecklistInstance[]> & { meta: ChecklistInstancePage }>(
      `/checklist-instances${buildQuery({
        ...filter,
        excludeOwn: filter.excludeOwn ? '1' : undefined,
        from: filter.from ? toDayParam(filter.from) : undefined,
        to: filter.to ? toDayParam(filter.to) : undefined,
      })}`,
    ).then(r => ({ ...r, data: normalizeInstances(r.data) })),

  getPendingVerification: (paging: PageParams = {}) =>
    apiFetch<ApiResponse<ChecklistInstance[]> & { meta: ChecklistInstancePage }>(
      `/checklist-instances/pending-verification${buildQuery(paging)}`,
    ).then(r => ({ ...r, data: normalizeInstances(r.data) })),

  getApprovalBoard: (days: number) =>
    apiFetch<ApiResponse<ApprovalBoardEntry[]>>(`/checklist-instances/approvals/checklists${buildQuery({ days })}`).then((r) => r.data),

  getApprovalResponses: (definitionId: string, query: PageParams & { storeId: string; days: number; status?: ApprovalResponseStatus }) =>
    apiFetch<{ success: boolean } & ApprovalResponsesPage>(`/checklist-instances/approvals/checklists/${definitionId}${buildQuery(query)}`)
      .then((r) => ({ ...r, data: r.data.map((run) => ({ ...normalizeInstance(run), canDecide: run.canDecide })) })),

  setItemDone: (itemId: string, isDone: boolean, values?: {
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
  }) =>
    apiFetch<ApiResponse<ChecklistInstanceItem>>(`/checklist-instance-items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isDone, ...values }),
    }),

  verify: (id: string, payload: VerifyChecklistInstancePayload) =>
    apiFetch<ApiResponse<ChecklistInstance>>(`/checklist-instances/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }).then(r => ({ ...r, data: normalizeInstance(r.data) })),

  deleteRun: (id: string, reason: string) =>
    apiFetch<ApiResponse<{ deleted: number }>>(`/checklist-instances/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) }).then(r => r.data),

  restoreRun: (id: string) =>
    apiFetch<ApiResponse<{ restored: number }>>(`/checklist-instances/${id}/restore`, { method: 'POST' }).then(r => r.data),

  purgeRun: (id: string, reason: string) =>
    apiFetch<ApiResponse<{ purged: number }>>(`/checklist-instances/${id}/purge`, { method: 'POST', body: JSON.stringify({ reason }) }).then(r => r.data),

  listRecycled: (filter: { storeId?: string; departmentId?: string; assigneeId?: string; q?: string } & PageParams = {}) =>
    apiFetch<ApiResponse<RecycledRun[]> & { meta: ChecklistInstancePage }>(
      `/checklist-instances/admin/recycle${buildQuery({ ...filter })}`,
    ),

  cleanupChecklists: () =>
    apiFetch<ApiResponse<CleanupChecklist[]>>('/checklist-instances/admin/test-runs/checklists').then(r => r.data),

  cleanupPeople: (filter: Omit<TestRunFilter, 'userIds'>) => {
    const params = new URLSearchParams();
    if (filter.definitionIds?.length) params.set('definitionIds', filter.definitionIds.join(','));
    if (filter.storeId) params.set('storeId', filter.storeId);
    if (filter.departmentId) params.set('departmentId', filter.departmentId);
    if (filter.fromDate) params.set('fromDate', filter.fromDate);
    if (filter.toDate) params.set('toDate', filter.toDate);
    return apiFetch<ApiResponse<CleanupPerson[]>>(`/checklist-instances/admin/test-runs/people?${params.toString()}`).then(r => r.data);
  },

  previewTestRuns: (filter: TestRunFilter) =>
    apiFetch<ApiResponse<TestRunPreview>>('/checklist-instances/admin/test-runs/preview', { method: 'POST', body: JSON.stringify(filter) }).then(r => r.data),

  deleteTestRuns: (payload: TestRunFilter & { expectedCount: number; reason: string }) =>
    apiFetch<ApiResponse<{ deleted: number }>>('/checklist-instances/admin/test-runs/delete', { method: 'POST', body: JSON.stringify(payload) }).then(r => r.data),

  revoke: (id: string, itemId?: string, note?: string, keepAnswers?: boolean) =>
    apiFetch<ApiResponse<ChecklistInstance>>(`/checklist-instances/${id}/revoke`, { method: 'POST', body: JSON.stringify({ ...(itemId ? { itemId } : {}), ...(note ? { note } : {}), ...(keepAnswers ? { keepAnswers } : {}) }) }),
  submit: (id: string) =>
    apiFetch<ApiResponse<ChecklistInstance>>(`/checklist-instances/${id}/submit`, { method: 'PATCH' })
      .then(r => ({ ...r, data: normalizeInstance(r.data) })),

  waiveItem: (id: string, itemId: string, reason: string) =>
    apiFetch<ApiResponse<ChecklistInstance>>(`/checklist-instances/${id}/items/${itemId}/waive`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    }).then(r => ({ ...r, data: normalizeInstance(r.data) })),

  unwaiveItem: (id: string, itemId: string) =>
    apiFetch<ApiResponse<ChecklistInstance>>(`/checklist-instances/${id}/items/${itemId}/waive`, { method: 'DELETE' })
      .then(r => ({ ...r, data: normalizeInstance(r.data) })),

  completeAll: (id: string, reason: string) =>
    apiFetch<ApiResponse<ChecklistInstance>>(`/checklist-instances/${id}/complete-all`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }).then(r => ({ ...r, data: normalizeInstance(r.data) })),

  headCritical: () => apiFetch<ApiResponse<HeadCriticalRun[]>>('/checklist-instances/team/critical').then(r => r.data),

  myAlarms: () => apiFetch<ApiResponse<ChecklistAlarm[]>>('/checklist-instances/mine/alarms').then(r => r.data),

  myDueDates: (from: string, to: string) =>
    apiFetch<ApiResponse<ChecklistDueDate[]>>(`/checklist-instances/mine/due-dates?${new URLSearchParams({ from, to })}`).then(r => r.data),

  upcoming: (scope: 'mine' | 'team', cadence: ChecklistCadence) =>
    apiFetch<ApiResponse<UpcomingChecklist[]>>(`/checklist-instances/upcoming?${new URLSearchParams({ scope, cadence })}`).then(r => r.data),

  snoozeAlarm: (id: string, choice: AlarmSnoozeChoice) =>
    apiFetch<ApiResponse<{ instanceId: string; snoozedUntil: string }>>(`/checklist-instances/${id}/alarm/snooze`, {
      method: 'POST',
      body: JSON.stringify({ choice }),
    }).then(r => r.data),

  raiseTicket: (id: string, itemId: string, payload: { note: string; tatHours: number; priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' }) =>
    apiFetch<ApiResponse<ChecklistInstance>>(`/checklist-instances/${id}/items/${itemId}/raise-ticket`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then(r => ({ ...r, data: normalizeInstance(r.data) })),

  sendBack: (id: string, payload: SendBackChecklistInstancePayload) =>
    apiFetch<ApiResponse<ChecklistInstance>>(`/checklist-instances/${id}/send-back`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }).then(r => ({ ...r, data: normalizeInstance(r.data) })),

  /** Admin/PC: wipe every answer, remark, N/A mark and photo on a run and put it back to Not started. */
  resetResponses: (id: string) =>
    apiFetch<ApiResponse<ChecklistInstance>>(`/checklist-instances/${id}/reset`, { method: 'POST' })
      .then(r => ({ ...r, data: normalizeInstance(r.data) })),

  reopenApproval: (id: string) =>
    apiFetch<ApiResponse<ChecklistInstance>>(`/checklist-instances/${id}/reopen-approval`, { method: 'PATCH' })
      .then(r => ({ ...r, data: normalizeInstance(r.data) })),

  uploadImages: async (itemId: string, files: File[], captureMethod: CaptureMethod, purpose: ChecklistImagePurpose = 'GENERAL', onProgress?: UploadProgress) => {
    const taken = await Promise.all(files.map(captureTimeOf));
    const shrunk = await shrinkImages(files);
    return uploadKeepingCopy<ApiResponse<ChecklistInstanceImage[]> & { skipped?: number }>(files, {
      path: `/checklist-instance-items/${itemId}/images`,
      files: fileParts(shrunk, 'images'),
      fields: [
        ...taken.map((at): [string, string] => ['takenAt', at.toISOString()]),
        ['captureMethod', captureMethod],
        ['purpose', purpose],
      ],
    }, onProgress);
  },

  deleteImage: (id: string) =>
    apiFetch<ApiResponse<{ deleted: boolean }>>(`/checklist-instance-images/${id}`, { method: 'DELETE' }),

  reviewImage: (id: string, payload: { action: 'REJECT'; reason: PhotoReviewReason } | { action: 'ACCEPT' }) =>
    apiFetch<ApiResponse<ChecklistInstanceImage>>(`/checklist-instance-images/${id}/review`, { method: 'POST', body: JSON.stringify(payload) }),

  getComplianceReport: (groupBy: ComplianceReportGroupBy = 'month', storeId?: string, from?: string, to?: string, includeDeleted?: boolean, assigneeId?: string) => {
    const params = new URLSearchParams({ groupBy });
    if (storeId) params.set('storeId', storeId);
    if (from) params.set('from', toDayParam(from));
    if (to) params.set('to', toDayParam(to));
    if (includeDeleted) params.set('includeDeleted', '1');
    if (assigneeId) params.set('assigneeId', assigneeId);
    return apiFetch<ApiResponse<ComplianceReportRow[]>>(`/checklist-instances/reports/compliance?${params.toString()}`);
  },

  getComplianceByStore: (from?: string, to?: string) =>
    apiFetch<ApiResponse<ChecklistStoreComplianceRow[]>>(
      `/checklist-instances/reports/by-store${buildQuery({ from: from ? toDayParam(from) : undefined, to: to ? toDayParam(to) : undefined })}`,
    ),

  getScoreRuns: (from: string, to: string, storeId?: string, departmentId?: string) =>
    apiFetch<ApiResponse<{ runs: ChecklistScoreRun[]; total: number | null }>>(
      `/checklist-instances/reports/score-runs${buildQuery({ from: toDayParam(from), to: toDayParam(to), storeId, departmentId })}`,
    ),

  getDepartmentMonthly: (from: string, to: string) =>
    apiFetch<ApiResponse<ChecklistDepartmentMonthlyRow[]>>(
      `/checklist-instances/reports/department-monthly${buildQuery({ from: toDayParam(from), to: toDayParam(to) })}`,
    ),

  getStoreDaily: (from: string, to: string) =>
    apiFetch<ApiResponse<ChecklistStoreDailyRow[]>>(
      `/checklist-instances/reports/store-daily${buildQuery({ from: toDayParam(from), to: toDayParam(to) })}`,
    ),
};

export type ChecklistItemHistoryEvent = {
  id: string;
  /** null for an event on the whole run (submitted, approved, reset...). */
  itemId: string | null;
  at: string;
  actorName: string;
  source: string | null;
  summary: string;
};

export type ChecklistItemPrevious = {
  runId: string;
  periodStart: string;
  itemType: string;
  booleanAnswer: 'YES' | 'NO' | null;
  textValue: string | null;
  numericValue: number | null;
  conditionalReasonValue: string | null;
  remarks: string | null;
  isNotApplicable: boolean;
  sendBackCount: number;
  completedAt: string | null;
  completedByName: string | null;
  images: { id: string; url: string; mimeType: string; originalFilename: string | null; captureMethod: CaptureMethod; purpose: ChecklistImagePurpose; createdAt: string }[];
};

export const checklistItemHistoryApi = {
  get: (instanceId: string) =>
    apiFetch<ApiResponse<ChecklistItemHistoryEvent[]>>(`/checklist-instances/${instanceId}/item-history`),
  previous: (instanceId: string, itemId: string) =>
    apiFetch<ApiResponse<ChecklistItemPrevious | null>>(`/checklist-instances/${instanceId}/items/${itemId}/previous`),
};

export type TestRunFilter = { userIds?: string[]; definitionIds?: string[]; storeId?: string; departmentId?: string; fromDate?: string; toDate?: string };

export type RecycledRun = {
  id: string;
  title: string;
  storeId: string;
  storeName: string | null;
  periodStart: string;
  verificationStatus: ChecklistVerificationStatus;
  deletedAt: string;
  assigneeNames: string[];
  departmentNames: string[];
};

export type CleanupPerson = { id: string; name: string; isActive: boolean; runs: number };

export type CleanupChecklist = { id: string; title: string; runs: number };

export type TestRunPreview = {
  total: number;
  notSubmitted: number;
  pending: number;
  approved: number;
  sample: {
    id: string;
    title: string;
    periodStart: string;
    verificationStatus: ChecklistInstance['verificationStatus'];
    storeName: string | null;
    assigneeNames: string[];
    departmentNames: string[];
  }[];
};
