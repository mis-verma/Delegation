import {
  mysqlTable,
  varchar,
  text,
  int,
  float,
  boolean,
  datetime,
  json,
  mysqlEnum,
  index,
  uniqueIndex,
  foreignKey,
} from 'drizzle-orm/mysql-core';
import { createId } from '@paralleldrive/cuid2';
import { users, stores, dressTypes } from './core.js';
import { CAPTURE_METHODS } from './task.js';
import { tickets } from './ticket.js';
import {
  checklistDefinitions,
  CHECKLIST_RECURRENCES,
  CHECKLIST_SCORING_MODES,
  CHECKLIST_ITEM_TYPES,
  CHECKLIST_CONDITIONAL_ACTIONS,
  YES_NO_VALUES,
  DEFAULT_EARLY_DAYS,
} from './checklistDefinition.js';

export const CHECKLIST_VERIFICATION_STATUSES = ['NOT_SUBMITTED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED'] as const;

export const checklistInstances = mysqlTable(
  'ChecklistInstance',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    definitionId: varchar('definitionId', { length: 191 })
      .notNull()
      .references(() => checklistDefinitions.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 191 }).notNull(),
    recurrence: mysqlEnum('recurrence', CHECKLIST_RECURRENCES).notNull(),
    scoringMode: mysqlEnum('scoringMode', CHECKLIST_SCORING_MODES).notNull().default('RULE'),
    storeId: varchar('storeId', { length: 191 }).notNull().references(() => stores.id),
    opensTime: varchar('opensTime', { length: 5 }), 
    cutoffTime: varchar('cutoffTime', { length: 5 }), 
    lateUntilTime: varchar('lateUntilTime', { length: 5 }),
    lateEndNotifiedAt: datetime('lateEndNotifiedAt', { mode: 'date' }),
    lateReminderNotifiedAt: datetime('lateReminderNotifiedAt', { mode: 'date' }),
    dueSoonNotifiedAt: datetime('dueSoonNotifiedAt', { mode: 'date' }),
    /** No longer written: dueNoticeDaysLeft tracks every reminder. */
    upcomingNotifiedAt: datetime('upcomingNotifiedAt', { mode: 'date' }),
    openedNotifiedAt: datetime('openedNotifiedAt', { mode: 'date' }),
    earlyDays: int('earlyDays').notNull().default(DEFAULT_EARLY_DAYS),
    lateDays: int('lateDays').notNull().default(0),
    /** Never closes by itself: it stays fillable, late after its due date, until it is submitted. */
    staysOpen: boolean('staysOpen').notNull().default(false),
    isCritical: boolean('isCritical').notNull().default(false),
    headGraceDays: int('headGraceDays').notNull().default(0),
    /** The last reminder day sent, counted down to the due day: 5, 2, 1, -1, -5. Null before the first. */
    dueNoticeDaysLeft: int('dueNoticeDaysLeft'),
    periodKey: varchar('periodKey', { length: 191 }).notNull(),
    scopeKey: varchar('scopeKey', { length: 191 }).notNull().default(''),
    periodStart: datetime('periodStart', { mode: 'date' }).notNull(),
    periodEnd: datetime('periodEnd', { mode: 'date' }).notNull(),
    generatedAt: datetime('generatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    verificationStatus: mysqlEnum('verificationStatus', CHECKLIST_VERIFICATION_STATUSES)
      .notNull()
      .default('NOT_SUBMITTED'),
    submittedAt: datetime('submittedAt', { mode: 'date' }),
    submittedBy: varchar('submittedBy', { length: 191 }).references(() => users.id),
    verifiedBy: varchar('verifiedBy', { length: 191 }).references(() => users.id),
    verifiedAt: datetime('verifiedAt', { mode: 'date' }),
    verificationNote: text('verificationNote'),
    approvalStage: mysqlEnum('approvalStage', ['HOD', 'PC']),
    hodApprovedBy: varchar('hodApprovedBy', { length: 191 }).references(() => users.id),
    hodApprovedAt: datetime('hodApprovedAt', { mode: 'date' }),
    rejectionCount: int('rejectionCount').notNull().default(0),
    sentBackAt: datetime('sentBackAt', { mode: 'date' }),
    sentBackFixBy: datetime('sentBackFixBy', { mode: 'date' }),
    overdueNotifiedAt: datetime('overdueNotifiedAt', { mode: 'date' }),
    draftReminderSentAt: datetime('draftReminderSentAt', { mode: 'date' }),
    submitReminderSentAt: datetime('submitReminderSentAt', { mode: 'date' }),
    completedFirstAt: datetime('completedFirstAt', { mode: 'date' }),
    approvalReminderSentAt: datetime('approvalReminderSentAt', { mode: 'date' }),
    approvalEscalatedAt: datetime('approvalEscalatedAt', { mode: 'date' }),
    deletedAt: datetime('deletedAt', { mode: 'date' }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex('ChecklistInstance_definitionId_storeId_periodKey_scopeKey_key').on(
      table.definitionId,
      table.storeId,
      table.periodKey,
      table.scopeKey,
    ),
    index('ChecklistInstance_periodStart_idx').on(table.periodStart),
    index('ChecklistInstance_storeId_periodStart_idx').on(table.storeId, table.periodStart),
    index('ChecklistInstance_verificationStatus_idx').on(table.verificationStatus),
    index('ChecklistInstance_overdueNotifiedAt_idx').on(table.overdueNotifiedAt),
    index('ChecklistInstance_draftReminderSentAt_idx').on(table.draftReminderSentAt),
    index('ChecklistInstance_deletedAt_idx').on(table.deletedAt),
    index('ChecklistInstance_staysOpen_verificationStatus_idx').on(table.staysOpen, table.verificationStatus),
    index('ChecklistInstance_isCritical_periodStart_idx').on(table.isCritical, table.periodStart),
  ],
);

export const checklistInstanceAssignees = mysqlTable(
  'ChecklistInstanceAssignee',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    instanceId: varchar('instanceId', { length: 191 })
      .notNull()
      .references(() => checklistInstances.id, { onDelete: 'cascade' }),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id),
    alarmRungAt: datetime('alarmRungAt', { mode: 'date' }),
    alarmSnoozedUntil: datetime('alarmSnoozedUntil', { mode: 'date' }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex('ChecklistInstanceAssignee_instanceId_userId_key').on(table.instanceId, table.userId),
    index('ChecklistInstanceAssignee_userId_idx').on(table.userId),
  ],
);

/** The alarm of a missed critical run, per department head: heads aren't on the run, so their ring and snooze live here. */
export const checklistInstanceHeadAlarms = mysqlTable(
  'ChecklistInstanceHeadAlarm',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    instanceId: varchar('instanceId', { length: 191 }).notNull(),
    userId: varchar('userId', { length: 191 }).notNull(),
    rungAt: datetime('rungAt', { mode: 'date' }).notNull(),
    snoozedUntil: datetime('snoozedUntil', { mode: 'date' }),
  },
  (table) => [
    uniqueIndex('ChecklistInstanceHeadAlarm_instanceId_userId_key').on(table.instanceId, table.userId),
    index('ChecklistInstanceHeadAlarm_userId_idx').on(table.userId),
    foreignKey({ columns: [table.instanceId], foreignColumns: [checklistInstances.id], name: 'ChklistHeadAlarm_instanceId_fk' }).onDelete('cascade'),
    foreignKey({ columns: [table.userId], foreignColumns: [users.id], name: 'ChklistHeadAlarm_userId_fk' }).onDelete('cascade'),
  ],
);

export const checklistInstanceReviewers = mysqlTable(
  'ChecklistInstanceReviewer',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    instanceId: varchar('instanceId', { length: 191 })
      .notNull()
      .references(() => checklistInstances.id, { onDelete: 'cascade' }),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex('ChecklistInstanceReviewer_instanceId_userId_key').on(table.instanceId, table.userId),
    index('ChecklistInstanceReviewer_userId_idx').on(table.userId),
  ],
);

export const checklistInstanceItems = mysqlTable(
  'ChecklistInstanceItem',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    label: text('label').notNull(),
    order: int('order').notNull().default(0),
    floor: varchar('floor', { length: 120 }),
    section: varchar('section', { length: 120 }),
    sectionOwnerId: varchar('sectionOwnerId', { length: 191 }),
    isDone: boolean('isDone').notNull().default(false),
    completedAt: datetime('completedAt', { mode: 'date' }),
    completedBy: varchar('completedBy', { length: 191 }).references(() => users.id),
    requiredImageCount: int('requiredImageCount').notNull().default(0),
    maxImageCount: int('maxImageCount'),
    requiresLivePhoto: boolean('requiresLivePhoto').notNull().default(false),
    referenceImageUrl: varchar('referenceImageUrl', { length: 2048 }),
    isCritical: boolean('isCritical').notNull().default(false),
    allowNotApplicable: boolean('allowNotApplicable').notNull().default(true),
    /** Marking this question N/A needs a reason. Stamped from the department and store N/A rules. */
    naCommentRequired: boolean('naCommentRequired').notNull().default(true),
    auditPhotoOnlyOnMiss: boolean('auditPhotoOnlyOnMiss').notNull().default(false),
    itemType: mysqlEnum('itemType', CHECKLIST_ITEM_TYPES).notNull().default('STANDARD'),
    accessories: json('accessories').$type<string[]>(),
    numberEntryUnit: varchar('numberEntryUnit', { length: 191 }),
    numberEntryMin: float('numberEntryMin'),
    numberEntryMax: float('numberEntryMax'),
    ratingScale: int('ratingScale'),
    numericValue: float('numericValue'),
    options: json('options').$type<string[]>(),
    booleanAnswer: mysqlEnum('booleanAnswer', YES_NO_VALUES),
    textValue: text('textValue'),
    dateValue: datetime('dateValue', { mode: 'date' }),
    gpsTargetLat: float('gpsTargetLat'),
    gpsTargetLng: float('gpsTargetLng'),
    gpsRadiusMeters: float('gpsRadiusMeters'),
    gpsLat: float('gpsLat'),
    gpsLng: float('gpsLng'),
    gpsAccuracy: float('gpsAccuracy'),
    gpsCapturedAt: datetime('gpsCapturedAt', { mode: 'date' }),
    signatureLabels: json('signatureLabels').$type<string[]>(),
    signatureValue: text('signatureValue'),
    secondSignatureValue: text('secondSignatureValue'), 
    qrExpectedValue: varchar('qrExpectedValue', { length: 191 }),
    cashExpectedAmount: float('cashExpectedAmount'),
    acceptableAnswers: json('acceptableAnswers').$type<string[]>(),
    acceptableMin: float('acceptableMin'),
    acceptableMax: float('acceptableMax'),
    yesActions: json('yesActions').$type<(typeof CHECKLIST_CONDITIONAL_ACTIONS)[number][]>(),
    noActions: json('noActions').$type<(typeof CHECKLIST_CONDITIONAL_ACTIONS)[number][]>(),
    conditionalReasonValue: text('conditionalReasonValue'),
    remarks: text('remarks'),
    isNotApplicable: boolean('isNotApplicable').notNull().default(false),
    /** The reviewer's own note on this question, left when they approved the run. */
    reviewRemark: text('reviewRemark'),
    sendBackNote: text('sendBackNote'),
    sendBackCount: int('sendBackCount').notNull().default(0),
    sendBackPhotoOnly: boolean('sendBackPhotoOnly').notNull().default(false),
    sentBackFrom: varchar('sentBackFrom', { length: 191 }),
    waivedAt: datetime('waivedAt', { mode: 'date' }),
    waivedBy: varchar('waivedBy', { length: 191 }),
    waiveReason: text('waiveReason'),
    definitionItemId: varchar('definitionItemId', { length: 191 }),
    issueId: varchar('issueId', { length: 191 }).references(() => tickets.id),
    reviewTicketId: varchar('reviewTicketId', { length: 191 }).references(() => tickets.id),
    instanceId: varchar('instanceId', { length: 191 })
      .notNull()
      .references(() => checklistInstances.id, { onDelete: 'cascade' }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index('ChecklistInstanceItem_instanceId_idx').on(table.instanceId)],
);

export const checklistInstanceItemSubmissions = mysqlTable(
  'ChecklistInstanceItemSubmission',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    itemId: varchar('itemId', { length: 191 }).notNull(),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id),
    remarks: text('remarks'),
    isDone: boolean('isDone').notNull().default(false),
    isNotApplicable: boolean('isNotApplicable').notNull().default(false),
    dressTypeId: varchar('dressTypeId', { length: 191 }).references(() => dressTypes.id, { onDelete: 'set null' }),
    completedAt: datetime('completedAt', { mode: 'date' }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex('ChecklistInstanceItemSubmission_itemId_userId_key').on(table.itemId, table.userId),
    foreignKey({
      columns: [table.itemId],
      foreignColumns: [checklistInstanceItems.id],
      name: 'ChklistInstItemSubmission_itemId_fk',
    }).onDelete('cascade'),
  ],
);

export const checklistInstanceItemSubmissionAccessories = mysqlTable(
  'ChecklistInstanceItemSubmissionAccessory',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    submissionId: varchar('submissionId', { length: 191 }).notNull(),
    name: varchar('name', { length: 191 }).notNull(),
    checked: boolean('checked').notNull().default(false),
    isCritical: boolean('isCritical').notNull().default(false),
    points: int('points').notNull().default(1),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index('ChecklistInstanceItemSubmissionAccessory_submissionId_idx').on(table.submissionId),
    foreignKey({
      columns: [table.submissionId],
      foreignColumns: [checklistInstanceItemSubmissions.id],
      name: 'ChklistInstItemSubAccessory_subId_fk',
    }).onDelete('cascade'),
  ],
);

export const INSTANCE_IMAGE_PURPOSES = ['GENERAL', 'CONDITIONAL_YES', 'CONDITIONAL_NO'] as const;
export const PHOTO_REVIEW_STATUSES = ['NONE', 'REJECTED', 'ACCEPTED'] as const;

export const checklistInstanceImages = mysqlTable(
  'ChecklistInstanceImage',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    url: varchar('url', { length: 2048 }).notNull(),
    originalFilename: varchar('originalFilename', { length: 191 }),
    sizeBytes: int('sizeBytes').notNull(),
    mimeType: varchar('mimeType', { length: 191 }).notNull(),
    captureMethod: mysqlEnum('captureMethod', CAPTURE_METHODS).notNull(),
    purpose: mysqlEnum('purpose', INSTANCE_IMAGE_PURPOSES).notNull().default('GENERAL'),
    contentHash: varchar('contentHash', { length: 32 }),
    similarToId: varchar('similarToId', { length: 191 }),
    qualityFlags: varchar('qualityFlags', { length: 64 }),
    reviewStatus: mysqlEnum('reviewStatus', PHOTO_REVIEW_STATUSES).notNull().default('NONE'),
    reviewReason: varchar('reviewReason', { length: 32 }),
    reviewedBy: varchar('reviewedBy', { length: 191 }),
    reviewedAt: datetime('reviewedAt', { mode: 'date' }),
    takenAt: datetime('takenAt', { mode: 'date' }),
    checklistInstanceItemId: varchar('checklistInstanceItemId', { length: 191 }).notNull(),
    uploadedBy: varchar('uploadedBy', { length: 191 }).notNull().references(() => users.id),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index('ChecklistInstanceImage_checklistInstanceItemId_idx').on(table.checklistInstanceItemId),
    index('ChecklistInstanceImage_contentHash_idx').on(table.contentHash),
    foreignKey({
      columns: [table.checklistInstanceItemId],
      foreignColumns: [checklistInstanceItems.id],
      name: 'ChklistInstImage_instItemId_fk',
    }).onDelete('cascade'),
  ],
);

export const checklistInstanceItemSubmissionImages = mysqlTable(
  'ChecklistInstanceItemSubmissionImage',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    url: varchar('url', { length: 2048 }).notNull(),
    originalFilename: varchar('originalFilename', { length: 191 }),
    sizeBytes: int('sizeBytes').notNull(),
    mimeType: varchar('mimeType', { length: 191 }).notNull(),
    captureMethod: mysqlEnum('captureMethod', CAPTURE_METHODS).notNull(),
    submissionId: varchar('submissionId', { length: 191 }).notNull(),
    uploadedBy: varchar('uploadedBy', { length: 191 }).notNull().references(() => users.id),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index('ChecklistInstanceItemSubmissionImage_submissionId_idx').on(table.submissionId),
    foreignKey({
      columns: [table.submissionId],
      foreignColumns: [checklistInstanceItemSubmissions.id],
      name: 'ChklistInstItemSubImage_subId_fk',
    }).onDelete('cascade'),
  ],
);
