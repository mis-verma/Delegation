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
  primaryKey,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core';
import { createId } from '@paralleldrive/cuid2';

export const ROLES = ['ADMIN', 'APPROVAL_MANAGER', 'SENIOR', 'MANAGER', 'AGENT', 'USER', 'PC', 'OWNER'] as const;
export const GENDERS = ['FEMALE', 'MALE'] as const;
export type Gender = (typeof GENDERS)[number];
export type Role = (typeof ROLES)[number];
export const EVENT_TYPES = ['DEADLINE', 'ANNOUNCEMENT', 'BROADCAST'] as const;

export const DEFAULT_RANK_BY_ROLE: Record<Role, number> = {
  ADMIN: 1,
  APPROVAL_MANAGER: 2,
  SENIOR: 3,
  MANAGER: 4,
  PC: 5,
  AGENT: 6,
  USER: 7,
  OWNER: 1,
};

export const stores = mysqlTable(
  'Store',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    name: varchar('name', { length: 191 }).notNull(),
    code: varchar('code', { length: 191 }),
    address: varchar('address', { length: 500 }),
    isActive: boolean('isActive').notNull().default(true),
    weekOffDays: json('weekOffDays').$type<number[]>(),
    /** Decides the leave of everyone who works at this store, whatever their department. */
    managerId: varchar('managerId', { length: 191 }).references((): AnyMySqlColumn => users.id, { onDelete: 'set null' }),
    /** Every question on checklists filled by people at this store may be marked not applicable. */
    checklistNaAllowed: boolean('checklistNaAllowed').notNull().default(false),
    /** Marking a question not applicable needs a written reason (only matters while N/A is allowed). */
    checklistNaCommentRequired: boolean('checklistNaCommentRequired').notNull().default(true),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex('Store_name_key').on(table.name)],
);

/** All day, or only the half before or after the split time in Settings. */
export const DAY_PARTS = ['FULL', 'FIRST_HALF', 'SECOND_HALF'] as const;

export const holidays = mysqlTable(
  'Holiday',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    date: varchar('date', { length: 10 }).notNull(),
    name: varchar('name', { length: 191 }).notNull(),
    /** The part of the day that is off. */
    dayPart: mysqlEnum('dayPart', DAY_PARTS).notNull().default('FULL'),
    /** Departments that still work that day, their sub-departments included. Empty means everyone is off. */
    openDepartmentIds: json('openDepartmentIds').$type<string[]>().notNull().default([]),
    createdBy: varchar('createdBy', { length: 191 }).notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex('Holiday_date_key').on(table.date)],
);

export const EXTRA_WORKING_DAY_SCOPES = ['ALL', 'DEPARTMENT', 'STORE', 'PEOPLE'] as const;
export const LEAVE_STATUSES = ['PENDING', 'PENDING_FINAL', 'APPROVED', 'DECLINED'] as const;

export const extraWorkingDays = mysqlTable(
  'ExtraWorkingDay',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    date: varchar('date', { length: 10 }).notNull(),
    reason: varchar('reason', { length: 191 }).notNull(),
    scope: mysqlEnum('scope', EXTRA_WORKING_DAY_SCOPES).notNull().default('ALL'),
    targetIds: json('targetIds').$type<string[]>().notNull(),
    createdBy: varchar('createdBy', { length: 191 }).notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index('ExtraWorkingDay_date_idx').on(table.date)],
);

export const dressTypes = mysqlTable(
  'DressType',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    name: varchar('name', { length: 80 }).notNull(),
    gender: mysqlEnum('gender', GENDERS),
    isActive: boolean('isActive').notNull().default(true),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex('DressType_name_key').on(table.name)],
);

export const departments = mysqlTable(
  'Department',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    /** The full name, unique everywhere: "Sales · Rohru", or "Sales › Gold · Rohru" for a sub-department. Built, never typed. */
    name: varchar('name', { length: 191 }).notNull(),
    /** The department's own name: "Sales", or "Gold" for the sub-department of Sales. */
    shortName: varchar('shortName', { length: 191 }).notNull(),
    isActive: boolean('isActive').notNull().default(true),
    /** The store this department sits in; none for a company-wide one. */
    storeId: varchar('storeId', { length: 191 }).references(() => stores.id),
    /** The department this one sits inside, one level deep. A sub-department is always in its parent's store. */
    parentId: varchar('parentId', { length: 191 }).references((): AnyMySqlColumn => departments.id),
    /** The department in any store this one reports to, one level deep. That head approves its checklists, and its score counts there. */
    reportsToId: varchar('reportsToId', { length: 191 }).references((): AnyMySqlColumn => departments.id),
    headOptional: boolean('headOptional').notNull().default(false),
    alarmReminders: boolean('alarmReminders').notNull().default(false),
    /** Every question on this team's checklists may be marked not applicable. */
    checklistNaAllowed: boolean('checklistNaAllowed').notNull().default(false),
    /** Marking a question not applicable needs a written reason (only matters while N/A is allowed). */
    checklistNaCommentRequired: boolean('checklistNaCommentRequired').notNull().default(true),
    /** This team's checklists may take existing photos from the gallery, not only the camera. */
    checklistGalleryAllowed: boolean('checklistGalleryAllowed').notNull().default(false),
    weekOffDays: json('weekOffDays').$type<number[]>(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex('Department_name_key').on(table.name)],
);

/** What people do in a department or sub-department, like Cashier. */
export const occupations = mysqlTable(
  'Occupation',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    departmentId: varchar('departmentId', { length: 191 }).notNull().references(() => departments.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 191 }).notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex('Occupation_departmentId_name_key').on(table.departmentId, table.name)],
);

export const customRoles = mysqlTable(
  'CustomRole',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    name: varchar('name', { length: 191 }).notNull(),
    baseRole: mysqlEnum('baseRole', ROLES).notNull(),
    description: varchar('description', { length: 255 }),
    isActive: boolean('isActive').notNull().default(true),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex('CustomRole_name_key').on(table.name)],
);

export const users = mysqlTable(
  'User',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    email: varchar('email', { length: 191 }).notNull(),
    passwordHash: varchar('passwordHash', { length: 191 }).notNull(),
    firstName: varchar('firstName', { length: 191 }).notNull(),
    lastName: varchar('lastName', { length: 191 }),
    role: mysqlEnum('role', ROLES).notNull().default('USER'),
    customRoleId: varchar('customRoleId', { length: 191 }).references(() => customRoles.id, { onDelete: 'set null' }),
    gender: mysqlEnum('gender', GENDERS),
    dressTypeId: varchar('dressTypeId', { length: 191 }).references(() => dressTypes.id, { onDelete: 'set null' }),
    departmentId: varchar('departmentId', { length: 191 }).references(() => departments.id),
    /** From their department's list, or the list of the department around it. */
    occupationId: varchar('occupationId', { length: 191 }).references(() => occupations.id, { onDelete: 'set null' }),
    storeId: varchar('storeId', { length: 191 }).references(() => stores.id),
    reportsToId: varchar('reportsToId', { length: 191 }).references((): AnyMySqlColumn => users.id, { onDelete: 'set null' }),
    isActive: boolean('isActive').notNull().default(true),
    rank: int('rank'),
    phone: varchar('phone', { length: 191 }),
    avatarUrl: varchar('avatarUrl', { length: 2048 }),
    lastActiveAt: datetime('lastActiveAt', { mode: 'date' }),
    weekOffDays: json('weekOffDays').$type<number[]>(),
    passwordChangedAt: datetime('passwordChangedAt', { mode: 'date' }),
    mustChangePassword: boolean('mustChangePassword').notNull().default(false),
    canCompleteAll: boolean('canCompleteAll').notNull().default(false),
    /** Admin/PC switch: My Checklists lists this person's questions by cadence and hides checklist names. */
    checklistQuestionView: boolean('checklistQuestionView').notNull().default(false),
    deactivatedAt: datetime('deactivatedAt', { mode: 'date' }),
    employeeId: varchar('employeeId', { length: 32 }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index('User_role_isActive_idx').on(table.role, table.isActive),
    uniqueIndex('User_email_key').on(table.email),
    uniqueIndex('User_phone_key').on(table.phone),
    uniqueIndex('User_employeeId_key').on(table.employeeId),
  ],
);

export const refreshTokens = mysqlTable(
  'RefreshToken',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id),
    tokenHash: varchar('tokenHash', { length: 191 }).notNull(),
    expiresAt: datetime('expiresAt', { mode: 'date' }).notNull(),
    revokedAt: datetime('revokedAt', { mode: 'date' }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index('RefreshToken_userId_idx').on(table.userId),
    uniqueIndex('RefreshToken_tokenHash_key').on(table.tokenHash),
  ],
);

export const passwordResetTokens = mysqlTable(
  'PasswordResetToken',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id),
    tokenHash: varchar('tokenHash', { length: 191 }).notNull(),
    expiresAt: datetime('expiresAt', { mode: 'date' }).notNull(),
    usedAt: datetime('usedAt', { mode: 'date' }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index('PasswordResetToken_userId_idx').on(table.userId),
    uniqueIndex('PasswordResetToken_tokenHash_key').on(table.tokenHash),
  ],
);

export const categories = mysqlTable(
  'Category',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    name: varchar('name', { length: 191 }).notNull(),
    isActive: boolean('isActive').notNull().default(true),
    departmentId: varchar('departmentId', { length: 191 }).notNull().references(() => departments.id),
    tatHours: float('tatHours'),
    priority: mysqlEnum('priority', ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
    icon: varchar('icon', { length: 32 }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex('Category_name_key').on(table.name)],
);

export const categorySubcategories = mysqlTable(
  'CategorySubcategory',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    categoryId: varchar('categoryId', { length: 191 }).notNull().references(() => categories.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 191 }).notNull(),
    priority: mysqlEnum('priority', ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
    tatHours: float('tatHours'),
    assigneeId: varchar('assigneeId', { length: 191 }).references(() => users.id),
    departmentId: varchar('departmentId', { length: 191 }).references(() => departments.id, { onDelete: 'set null' }),
    isActive: boolean('isActive').notNull().default(true),
    sortOrder: int('sortOrder').notNull().default(0),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex('CategorySubcategory_categoryId_name_key').on(table.categoryId, table.name),
    index('CategorySubcategory_categoryId_sortOrder_idx').on(table.categoryId, table.sortOrder),
  ],
);

export const categoryAssignees = mysqlTable(
  'CategoryAssignee',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    categoryId: varchar('categoryId', { length: 191 }).notNull().references(() => categories.id, { onDelete: 'cascade' }),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex('CategoryAssignee_categoryId_userId_key').on(table.categoryId, table.userId)],
);

export const events = mysqlTable('Event', {
  id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
  title: varchar('title', { length: 191 }).notNull(),
  description: text('description'),
  type: mysqlEnum('type', EVENT_TYPES).notNull().default('ANNOUNCEMENT'),
  eventDate: datetime('eventDate', { mode: 'date' }).notNull(),
  createdBy: varchar('createdBy', { length: 191 }).notNull().references(() => users.id),
  createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
});

export const settings = mysqlTable('Settings', {
  id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
  defaultTatHours: float('defaultTatHours').notNull().default(24),
  maxUploadSizeMb: float('maxUploadSizeMb').notNull().default(5),
  maxUploadFiles: int('maxUploadFiles').notNull().default(10),
  allowedImageTypes: json('allowedImageTypes').$type<string[]>().notNull().default(['image/jpeg', 'image/png', 'image/webp']),
  maintenanceMode: boolean('maintenanceMode').notNull().default(false),
  maintenanceMessage: varchar('maintenanceMessage', { length: 500 }),
  notifyTaskDeadlineReminders: boolean('notifyTaskDeadlineReminders').notNull().default(true),
  notifyChecklistOverdueReminders: boolean('notifyChecklistOverdueReminders').notNull().default(true),
  /** Where a half day splits: the first half ends and the second starts at this time. */
  halfDayTime: varchar('halfDayTime', { length: 5 }).notNull().default('14:00'),
  checklistAlarmTimes: json('checklistAlarmTimes').$type<string[]>().notNull().default(['11:00', '16:00']),
  liveOnlyAttachments: boolean('liveOnlyAttachments').notNull().default(false),
  requireAdminLoginCode: boolean('requireAdminLoginCode').notNull().default(false),
  accessTokenExpiresMinutes: int('accessTokenExpiresMinutes').notNull().default(15),
  refreshTokenExpiresDays: int('refreshTokenExpiresDays').notNull().default(30),
  orgName: varchar('orgName', { length: 191 }).notNull().default('Karya'),
  logoUrl: varchar('logoUrl', { length: 500 }),
  androidAppUrl: varchar('androidAppUrl', { length: 500 }),
  iosAppUrl: varchar('iosAppUrl', { length: 500 }),
  auditRetentionDays: int('auditRetentionDays').notNull().default(365),
  checklistAuditRetentionDays: int('checklistAuditRetentionDays').notNull().default(0),
  notificationRetentionDays: int('notificationRetentionDays').notNull().default(90),
  inboundMessageRetentionDays: int('inboundMessageRetentionDays').notNull().default(7),
  autoCloseDays: int('autoCloseDays').notNull().default(3),
  taskAutoApproveHours: int('taskAutoApproveHours').notNull().default(24),
  employeeIdPrefix: varchar('employeeIdPrefix', { length: 16 }).notNull().default('EMP'),
  employeeIdNext: int('employeeIdNext').notNull().default(1),
  categoryDepartmentId: varchar('categoryDepartmentId', { length: 191 }).references(() => departments.id, { onDelete: 'set null' }),
  categoryPriority: mysqlEnum('categoryPriority', ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  categoryTatHours: float('categoryTatHours'),
  categoryHeadWhenBlank: boolean('categoryHeadWhenBlank').notNull().default(true),
  createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
});

export const auditLogs = mysqlTable(
  'AuditLog',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    entityType: varchar('entityType', { length: 191 }).notNull(),
    entityId: varchar('entityId', { length: 191 }).notNull(),
    action: varchar('action', { length: 191 }).notNull(),
    actorId: varchar('actorId', { length: 191 }).notNull(),
    before: json('before').$type<unknown>(),
    after: json('after').$type<unknown>(),
    actorName: varchar('actorName', { length: 191 }),
    source: varchar('source', { length: 32 }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index('AuditLog_entityType_entityId_idx').on(table.entityType, table.entityId),
    index('AuditLog_createdAt_idx').on(table.createdAt),
    index('AuditLog_actorId_createdAt_idx').on(table.actorId, table.createdAt),
    index('AuditLog_action_createdAt_idx').on(table.action, table.createdAt),
  ],
);

export const OVERDUE_SNAPSHOT_KINDS = ['TICKETS', 'DELEGATIONS'] as const;

export const overdueSnapshots = mysqlTable(
  'OverdueSnapshot',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    day: varchar('day', { length: 10 }).notNull(),
    kind: mysqlEnum('kind', OVERDUE_SNAPSHOT_KINDS).notNull(),
    count: int('count').notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex('OverdueSnapshot_day_kind_key').on(table.day, table.kind)],
);

export const jobRuns = mysqlTable('JobRun', {
  name: varchar('name', { length: 100 }).primaryKey(),
  schedule: varchar('schedule', { length: 64 }).notNull(),
  expectedEveryMinutes: int('expectedEveryMinutes').notNull(),
  lastStartedAt: datetime('lastStartedAt', { mode: 'date' }).notNull(),
  lastFinishedAt: datetime('lastFinishedAt', { mode: 'date' }).notNull(),
  lastDurationMs: int('lastDurationMs').notNull().default(0),
  lastStatus: mysqlEnum('lastStatus', ['OK', 'FAILED']).notNull(),
  lastError: text('lastError'),
  runCount: int('runCount').notNull().default(0),
  failCount: int('failCount').notNull().default(0),
  lastFailedAt: datetime('lastFailedAt', { mode: 'date' }),
});

export const requestStats = mysqlTable(
  'RequestStat',
  {
    minute: datetime('minute', { mode: 'date' }).notNull(),
    workerId: int('workerId').notNull(),
    requests: int('requests').notNull().default(0),
    totalMs: int('totalMs').notNull().default(0),
    maxMs: int('maxMs').notNull().default(0),
    under100: int('under100').notNull().default(0),
    under300: int('under300').notNull().default(0),
    under1000: int('under1000').notNull().default(0),
    under3000: int('under3000').notNull().default(0),
    over3000: int('over3000').notNull().default(0),
    serverErrors: int('serverErrors').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.minute, table.workerId] })],
);

export const projects = mysqlTable('Project', {
  id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
  name: varchar('name', { length: 191 }).notNull(),
  description: text('description').notNull().default(''),
  ownerId: varchar('ownerId', { length: 191 }).notNull().references(() => users.id),
  createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
});

export const projectMembers = mysqlTable(
  'ProjectMember',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    projectId: varchar('projectId', { length: 191 }).notNull().references(() => projects.id, { onDelete: 'cascade' }),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex('ProjectMember_projectId_userId_key').on(table.projectId, table.userId)],
);

export const notifications = mysqlTable(
  'Notification',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    recipientId: varchar('recipientId', { length: 191 }).notNull().references(() => users.id),
    type: varchar('type', { length: 191 }).notNull(),
    title: varchar('title', { length: 191 }).notNull(),
    message: text('message').notNull(),
    ticketId: varchar('ticketId', { length: 191 }),
    taskId: varchar('taskId', { length: 191 }),
    checklistInstanceId: varchar('checklistInstanceId', { length: 191 }),
    isRead: boolean('isRead').notNull().default(false),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index('Notification_recipientId_idx').on(table.recipientId),
    index('Notification_recipientId_createdAt_idx').on(table.recipientId, table.createdAt),
    index('Notification_recipientId_isRead_idx').on(table.recipientId, table.isRead),
  ],
);

export const ACCESS_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'DECLINED'] as const;
export type AccessRequestStatus = (typeof ACCESS_REQUEST_STATUSES)[number];

export const accessRequests = mysqlTable(
  'AccessRequest',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    email: varchar('email', { length: 191 }).notNull(),
    firstName: varchar('firstName', { length: 191 }).notNull(),
    lastName: varchar('lastName', { length: 191 }),
    phone: varchar('phone', { length: 191 }),
    note: varchar('note', { length: 500 }),
    passwordHash: varchar('passwordHash', { length: 191 }),
    status: mysqlEnum('status', ACCESS_REQUEST_STATUSES).notNull().default('PENDING'),
    reviewedById: varchar('reviewedById', { length: 191 }).references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: datetime('reviewedAt', { mode: 'date' }),
    reviewNote: varchar('reviewNote', { length: 191 }),
    userId: varchar('userId', { length: 191 }).references(() => users.id, { onDelete: 'set null' }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index('AccessRequest_status_createdAt_idx').on(table.status, table.createdAt),
    index('AccessRequest_email_status_idx').on(table.email, table.status),
  ],
);

export const DRAFT_KINDS = ['TICKET', 'CHECKLIST'] as const;

export const drafts = mysqlTable(
  'Draft',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    kind: mysqlEnum('kind', DRAFT_KINDS).notNull(),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 191 }).notNull(),
    payload: json('payload').$type<Record<string, unknown>>().notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index('Draft_userId_kind_updatedAt_idx').on(table.userId, table.kind, table.updatedAt)],
);

export const PASSWORD_OTP_PURPOSES = ['SETUP', 'RESET', 'LOGIN'] as const;

export const passwordOtps = mysqlTable(
  'PasswordOtp',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
    purpose: mysqlEnum('purpose', PASSWORD_OTP_PURPOSES).notNull(),
    codeHash: varchar('codeHash', { length: 191 }).notNull(),
    attempts: int('attempts').notNull().default(0),
    expiresAt: datetime('expiresAt', { mode: 'date' }).notNull(),
    usedAt: datetime('usedAt', { mode: 'date' }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [index('PasswordOtp_userId_createdAt_idx').on(table.userId, table.createdAt)],
);

export const pushSubscriptions = mysqlTable(
  'PushSubscription',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
    endpointHash: varchar('endpointHash', { length: 64 }).notNull(),
    endpoint: text('endpoint').notNull(),
    p256dh: varchar('p256dh', { length: 255 }).notNull(),
    auth: varchar('auth', { length: 255 }).notNull(),
    userAgent: varchar('userAgent', { length: 255 }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    lastUsedAt: datetime('lastUsedAt', { mode: 'date' }),
  },
  (table) => [
    uniqueIndex('PushSubscription_endpointHash_key').on(table.endpointHash),
    index('PushSubscription_userId_idx').on(table.userId),
  ],
);

export const NATIVE_PUSH_PLATFORMS = ['ANDROID', 'IOS'] as const;
export type NativePushPlatform = (typeof NATIVE_PUSH_PLATFORMS)[number];

/** A phone running the KaryaOS store app: its Firebase (Android) or Apple (iPhone) push token. */
export const nativePushTokens = mysqlTable(
  'NativePushToken',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
    platform: mysqlEnum('platform', NATIVE_PUSH_PLATFORMS).notNull(),
    tokenHash: varchar('tokenHash', { length: 64 }).notNull(),
    token: text('token').notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    lastUsedAt: datetime('lastUsedAt', { mode: 'date' }),
  },
  (table) => [
    uniqueIndex('NativePushToken_tokenHash_key').on(table.tokenHash),
    index('NativePushToken_userId_idx').on(table.userId),
  ],
);

/** The server's own Web Push key pair, made once when .env has none. Never sent to clients except the public key. */
export const pushKeys = mysqlTable('PushKey', {
  id: varchar('id', { length: 32 }).primaryKey(),
  publicKey: varchar('publicKey', { length: 191 }).notNull(),
  privateKey: varchar('privateKey', { length: 191 }).notNull(),
  createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
});

export const notificationPreferences = mysqlTable('NotificationPreference', {
  userId: varchar('userId', { length: 191 }).primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  quietStart: varchar('quietStart', { length: 5 }),
  quietEnd: varchar('quietEnd', { length: 5 }),
  morningDigest: boolean('morningDigest').notNull().default(false),
  lastDigestOn: varchar('lastDigestOn', { length: 10 }),
  updatedAt: datetime('updatedAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
});

export const personLeaves = mysqlTable(
  'PersonLeave',
  {
    id: varchar('id', { length: 191 }).primaryKey().$defaultFn(() => createId()),
    userId: varchar('userId', { length: 191 }).notNull().references(() => users.id),
    startDate: varchar('startDate', { length: 10 }).notNull(),
    endDate: varchar('endDate', { length: 10 }).notNull(),
    /** Half a day only when it starts and ends on the same day. */
    dayPart: mysqlEnum('dayPart', DAY_PARTS).notNull().default('FULL'),
    reason: varchar('reason', { length: 191 }),
    status: mysqlEnum('status', LEAVE_STATUSES).notNull().default('APPROVED'),
    hodApprovedBy: varchar('hodApprovedBy', { length: 191 }),
    hodApprovedAt: datetime('hodApprovedAt', { mode: 'date' }),
    reminderSentAt: datetime('reminderSentAt', { mode: 'date' }),
    decidedBy: varchar('decidedBy', { length: 191 }),
    decidedAt: datetime('decidedAt', { mode: 'date' }),
    // Only on older leave: the system used to approve what nobody decided in time.
    autoApproved: boolean('autoApproved').notNull().default(false),
    declineNote: varchar('declineNote', { length: 191 }),
    createdBy: varchar('createdBy', { length: 191 }).notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
  },
  (table) => [
    index('PersonLeave_userId_idx').on(table.userId),
    index('PersonLeave_dates_idx').on(table.startDate, table.endDate),
    index('PersonLeave_status_idx').on(table.status),
  ],
);
