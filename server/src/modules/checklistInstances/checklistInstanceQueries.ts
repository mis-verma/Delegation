import { db } from "../../config/db.js"
import {
    checklistInstances,
    checklistInstanceAssignees,
    checklistInstanceReviewers,

    checklistInstanceItems,
    checklistInstanceImages,

    users,

    stores,

    auditLogs,

} from "../../db/schema/index.js"
import { eq, and, or, inArray, desc, asc, sql, gte, lt, ne, type SQL } from "drizzle-orm"
import { AppError } from "../../utils/AppError.js"
import { cached, cacheKey, versionTag } from "../../config/queryCache.js"
import { orgDayStartUtc } from "../../utils/orgDay.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { env } from "../../config/env.js"
import { runSelect, runGroupBy, runFlagsOf, loadExtraDayAssignees } from "../checklistReports/checklistReport.service.js"
import { orgLocalDate, utcSql, asOrgDay } from "./checklistReportRange.js"
import { loadOffDayRules } from "../scores/offDayRules.js"
import { runCompletionPct } from "../scores/scoreFormulas.js"
import { mayCompleteAsHead } from "./checklistHeadAccess.js"
import { instanceSearchCondition } from "./checklistInstanceSearch.js"
import type { ChecklistCadence } from "./checklistCadence.js"
import type { RunSort } from "./checklistInstance.validation.js"
import { isAdminOrPc } from "../../utils/roles.js"
import { type InstanceStatusFilter, type ChecklistPendingApprovalRow, hydrateInstances, getPopulatedInstanceById, describeItemChange, RUN_ACTION_LABEL, parentNotDeletedExpr, paginate, buildMeta, countInstances, isHod, assertCanView, DECISION_ACTIONS, type ChecklistDecision, type InstanceRecurrence, type InstanceVerificationStatus, type InstanceListFilter, instanceConditions, pendingApprovalScope, SUMMARY_TTL_SECONDS, CHECKLIST_SUMMARY_PREFIX, summaryOwnerKey, SUMMARY_VERSION_ALL, summaryVersionOf } from "./checklistInstanceShared.js"

export const getMine = async (userId: string, options: {
    status?: InstanceStatusFilter
    page?: number
    limit?: number
    storeId?: string
    recurrence?: InstanceRecurrence
    cadence?: ChecklistCadence
    verificationStatus?: InstanceVerificationStatus
    departmentId?: string
    assigneeIds?: string[]
    includeDeleted?: boolean
    from?: string
    to?: string
    hideEnded?: boolean
} = {}) => {
    const { status, page, limit, storeId, recurrence, cadence, verificationStatus, departmentId, assigneeIds, includeDeleted, from, to, hideEnded } = options
    const p = paginate(page, limit)
    const where = instanceConditions({ userId, status, storeId, recurrence, cadence, verificationStatus, departmentId, assigneeIds, includeDeleted, from, to, hideEnded })

    const total = await countInstances(where)
    const instanceRows = await db.select().from(checklistInstances)
        .where(where)
        .orderBy(desc(checklistInstances.periodStart), desc(checklistInstances.id))
        .limit(p.limit).offset(p.offset)

    return { data: await hydrateInstances(instanceRows), meta: buildMeta(p, total) }
}

const selectMineRows = (userId: string, options: { status?: InstanceStatusFilter; verificationStatus?: InstanceVerificationStatus; limit: number; hideEnded: boolean }) => {
    const p = paginate(1, options.limit)
    const where = instanceConditions({ userId, status: options.status, verificationStatus: options.verificationStatus, includeDeleted: false, hideEnded: options.hideEnded })
    return db.select().from(checklistInstances)
        .where(where)
        .orderBy(desc(checklistInstances.periodStart), desc(checklistInstances.id))
        .limit(p.limit).offset(p.offset)
}

export const getMyFocus = async (userId: string, options: { hideEnded: boolean }) => {
    const { hideEnded } = options
    const lists = await Promise.all([
        selectMineRows(userId, { verificationStatus: "REJECTED", limit: 50, hideEnded }),
        selectMineRows(userId, { status: "OVERDUE", limit: 50, hideEnded }),
        selectMineRows(userId, { status: "COMPLETED", verificationStatus: "NOT_SUBMITTED", limit: 50, hideEnded }),
        selectMineRows(userId, { status: "DUE", limit: 50, hideEnded }),
        selectMineRows(userId, { limit: 25, hideEnded }),
    ])
    const byId = new Map<string, (typeof lists)[number][number]>()
    for (const list of lists) for (const row of list) if (!byId.has(row.id)) byId.set(row.id, row)
    return hydrateInstances([...byId.values()])
}

const RUN_ORDER: Record<RunSort, SQL[]> = {
    recent: [desc(checklistInstances.periodStart), desc(checklistInstances.id)],
    // A run with no cut-off time stays open until its last day ends.
    due: [asc(checklistInstances.periodEnd), sql`COALESCE(${checklistInstances.cutoffTime}, '24:00')`, asc(checklistInstances.id)],
    title: [asc(checklistInstances.title), desc(checklistInstances.periodStart), desc(checklistInstances.id)],
}

export const listAll = async (filter: InstanceListFilter & { page?: number; limit?: number; q?: string; sort?: RunSort }) => {
    const p = paginate(filter.page, filter.limit)
    const where = filter.q ? and(instanceConditions(filter), instanceSearchCondition(filter.q)) : instanceConditions(filter)
    const total = await countInstances(where)
    const instanceRows = await db.select().from(checklistInstances)
        .where(where)
        .orderBy(...RUN_ORDER[filter.sort ?? "recent"])
        .limit(p.limit).offset(p.offset)

    return { data: await hydrateInstances(instanceRows), meta: buildMeta(p, total) }
}

const windowOf = (filter: InstanceListFilter) => {
    const today = orgLocalDate(new Date())
    const fromDay = filter.from ? asOrgDay(filter.from) : `${today.slice(0, 8)}01`
    const toDay = filter.to ? asOrgDay(filter.to) : today
    return { fromDay, toDay, windowed: { ...filter, from: fromDay, to: toDay } as InstanceListFilter }
}

/** Under a cadence tab a run counts as soon as it is open, so the figures match the list, which shows it days before it is due. */
export const runFlagsInWindow = async (filter: InstanceListFilter, now: Date = new Date()) => {
    const { fromDay, toDay, windowed } = windowOf(filter)
    const built = instanceConditions(windowed)
    const offDayRules = await loadOffDayRules(fromDay, toDay)
    const runRows = await db.select(runSelect)
        .from(checklistInstances)
        .leftJoin(checklistInstanceItems, eq(checklistInstanceItems.instanceId, checklistInstances.id))
        .where(built)
        .groupBy(...runGroupBy)
    const assigneesByRun = await loadExtraDayAssignees(runRows, offDayRules)
    const flagCtx = { offDayRules, assigneesByRun, offsetMs: env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000, now: now.getTime(), fromOpening: !!filter.cadence }
    return { built, fromDay, toDay, runRows, flags: runRows.map((r) => runFlagsOf(r, flagCtx)) }
}

export const summary = async (filter: InstanceListFilter) => {
    const { fromDay, toDay } = windowOf(filter)
    const owner = summaryOwnerKey(filter.userId)
    const version = await versionTag(SUMMARY_VERSION_ALL, summaryVersionOf(owner))
    return cached(
        cacheKey(
            CHECKLIST_SUMMARY_PREFIX, owner, `v${version}`, filter.includeDeleted ? "deleted" : "live", filter.hideEnded === false ? "all-ends" : "open-ends",
            filter.storeId, filter.assigneeId, filter.assigneeIds?.join(","), filter.definitionId, filter.status,
            filter.departmentId, filter.reviewerId ? `rev:${filter.reviewerId}` : undefined, filter.teamOf ? `team:${filter.teamOf.departmentId ?? "-"}:${filter.teamOf.reviewerId}` : undefined, filter.recurrence, filter.cadence, filter.verificationStatus, filter.excludeUserId ? `not:${filter.excludeUserId}` : undefined, fromDay, toDay,
        ),
        SUMMARY_TTL_SECONDS,
        async () => {
            const now = new Date()
            const { built, runRows, flags } = await runFlagsInWindow(filter, now)
            const counted = flags.filter((f) => !f.skip)
            const completed = counted.filter((f) => f.complete).length
            const missed = counted.filter((f) => !f.complete && f.missed).length
            const onTrack = counted.length - completed - missed
            const dueRuns = completed + missed

            const [fresh] = await db.select({ newToday: sql<number>`SUM(CASE WHEN ${checklistInstances.generatedAt} >= ${utcSql(orgDayStartUtc(now))} THEN 1 ELSE 0 END)` })
                .from(checklistInstances).where(built)

            const [items] = await db.select({
                totalItems: sql<number>`COUNT(*)`,
                doneItems: sql<number>`SUM(CASE WHEN ${checklistInstanceItems.isDone} THEN 1 ELSE 0 END)`,
            })
                .from(checklistInstanceItems)
                .innerJoin(checklistInstances, eq(checklistInstances.id, checklistInstanceItems.instanceId))
                .where(built)

            return {
                total: runRows.length,
                completed,
                pending: missed + onTrack,
                due: onTrack,
                overdue: missed,
                missed,
                dueRuns,
                completionPct: runCompletionPct({ completed, due: dueRuns }),
                notCounted: flags.length - counted.length,
                olderOpen: 0,
                totalItems: Number(items?.totalItems ?? 0),
                doneItems: Number(items?.doneItems ?? 0),
                newToday: Number(fresh?.newToday ?? 0),
                window: { from: fromDay, to: toDay, asOf: now.toISOString() },
            }
        },
    )
}

export const itemHistory = async (id: string, user: AccessTokenPayload) => {
    const instance = await getPopulatedInstanceById(id)
    if (!instance) throw AppError.notFound("Checklist instance not found")
    await assertCanView(instance, user)
    // Who changed which answer is for admins and process coordinators only, not fillers, reviewers or department heads.
    if (!isAdminOrPc(user.role)) throw AppError.forbidden()

    const itemIds = instance.items.map((item) => item.id)
    const runRows = and(eq(auditLogs.entityType, "ChecklistInstance"), eq(auditLogs.entityId, instance.id))
    const rows = await db
        .select()
        .from(auditLogs)
        .where(itemIds.length
            ? or(runRows, and(eq(auditLogs.entityType, "ChecklistInstanceItem"), inArray(auditLogs.entityId, itemIds)))
            : runRows)
        .orderBy(asc(auditLogs.createdAt))

    return rows.map((row) => {
        const onRun = row.entityType === "ChecklistInstance"
        return {
            id: row.id,
            itemId: onRun ? null : row.entityId,
            at: row.createdAt,
            actorName: row.actorName ?? "Someone",
            source: row.source,
            summary: onRun ? RUN_ACTION_LABEL[row.action] ?? "Changed the checklist" : describeItemChange(row.action, row.before, row.after),
        }
    })
}

export const itemPrevious = async (id: string, itemId: string, user: AccessTokenPayload) => {
    const instance = await getPopulatedInstanceById(id)
    if (!instance) throw AppError.notFound("Checklist instance not found")
    await assertCanView(instance, user)
    const oversees = isAdminOrPc(user.role) || user.role === "APPROVAL_MANAGER" || instance.reviewerIds.includes(user.sub)
    if (!oversees) throw AppError.forbidden()

    const current = instance.items.find((item) => item.id === itemId)
    if (!current) throw AppError.notFound("That question isn't on this checklist.")
    if (!current.definitionItemId) return null

    const [previous] = await db
        .select({
            itemId: checklistInstanceItems.id,
            runId: checklistInstances.id,
            periodStart: checklistInstances.periodStart,
        })
        .from(checklistInstanceItems)
        .innerJoin(checklistInstances, eq(checklistInstanceItems.instanceId, checklistInstances.id))
        .where(and(
            eq(checklistInstanceItems.definitionItemId, current.definitionItemId),
            eq(checklistInstances.definitionId, instance.definitionId),
            eq(checklistInstances.storeId, instance.storeId),
            ne(checklistInstances.id, instance.id),
            lt(checklistInstances.periodStart, instance.periodStart),
            eq(checklistInstanceItems.isDone, true),
        ))
        .orderBy(desc(checklistInstances.periodStart))
        .limit(1)
    if (!previous) return null

    const [row] = await db.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.id, previous.itemId)).limit(1)
    if (!row) return null
    const images = await db.select().from(checklistInstanceImages).where(eq(checklistInstanceImages.checklistInstanceItemId, row.id))
    const [who] = row.completedBy ? await db.select({ firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.id, row.completedBy)).limit(1) : []

    return {
        runId: previous.runId,
        periodStart: previous.periodStart,
        itemType: row.itemType,
        booleanAnswer: row.booleanAnswer,
        textValue: row.textValue,
        numericValue: row.numericValue,
        conditionalReasonValue: row.conditionalReasonValue,
        remarks: row.remarks,
        isNotApplicable: row.isNotApplicable,
        sendBackCount: row.sendBackCount,
        completedAt: row.completedAt,
        completedByName: who ? `${who.firstName}${who.lastName ? ` ${who.lastName}` : ""}` : null,
        images: images.map((img) => ({
            id: img.id,
            url: img.url,
            mimeType: img.mimeType,
            originalFilename: img.originalFilename,
            captureMethod: img.captureMethod,
            purpose: img.purpose,
            createdAt: img.createdAt,
        })),
    }
}

const runLabels = async (storeId: string | null, assigneeIds: string[]) => {
    const [storeRows, peopleRows] = await Promise.all([
        storeId ? db.select({ name: stores.name }).from(stores).where(eq(stores.id, storeId)).limit(1) : Promise.resolve([]),
        assigneeIds.length
            ? db.select({ firstName: users.firstName, lastName: users.lastName }).from(users).where(inArray(users.id, assigneeIds)).orderBy(asc(users.firstName))
            : Promise.resolve([]),
    ])
    return {
        storeName: storeRows[0]?.name ?? null,
        assigneeNames: peopleRows.map((u) => `${u.firstName}${u.lastName ? ` ${u.lastName}` : ""}`),
    }
}

export const getById = async (id: string, user: AccessTokenPayload) => {
    const instance = await getPopulatedInstanceById(id)
    if (!instance) throw AppError.notFound("Checklist instance not found")
    await assertCanView(instance, user)
    const [labels, canCompleteAsHead] = await Promise.all([runLabels(instance.storeId, instance.assigneeIds), mayCompleteAsHead(instance, user)])
    return { ...instance, ...labels, canCompleteAsHead }
}

export const listPendingVerification = async (user: AccessTokenPayload, page?: number, limit?: number) => {
    const p = paginate(page, limit)
    const conditions: SQL[] = [eq(checklistInstances.verificationStatus, "PENDING_APPROVAL"), parentNotDeletedExpr]

    const scope = await pendingApprovalScope(user)
    if (scope) conditions.push(scope)

    const where = and(...conditions)
    const total = await countInstances(where)
    const instanceRows = await db.select().from(checklistInstances)
        .where(where)
        .orderBy(asc(checklistInstances.updatedAt), asc(checklistInstances.id))
        .limit(p.limit).offset(p.offset)
    return { data: await hydrateInstances(instanceRows), meta: buildMeta(p, total) }
}

export const pendingApprovalPreview = async (user: AccessTokenPayload, limit = 8): Promise<{ data: ChecklistPendingApprovalRow[]; meta: { total: number; over24h: number } }> => {
    const conditions: SQL[] = [eq(checklistInstances.verificationStatus, "PENDING_APPROVAL"), parentNotDeletedExpr]
    const scope = await pendingApprovalScope(user)
    if (scope) conditions.push(scope)
    const where = and(...conditions)

    const [total, over24h, rows] = await Promise.all([
        countInstances(where),
        countInstances(and(where, lt(checklistInstances.updatedAt, new Date(Date.now() - 24 * 3_600_000)))),
        db.select({
            id: checklistInstances.id,
            title: checklistInstances.title,
            storeName: stores.name,
            submitterId: checklistInstances.submittedBy,
            submitterFirst: users.firstName,
            submitterLast: users.lastName,
            updatedAt: checklistInstances.updatedAt,
        })
            .from(checklistInstances)
            .leftJoin(stores, eq(checklistInstances.storeId, stores.id))
            .leftJoin(users, eq(checklistInstances.submittedBy, users.id))
            .where(where)
            .orderBy(asc(checklistInstances.updatedAt))
            .limit(limit),
    ])

    return {
        data: rows.map((r) => ({
            id: r.id,
            title: r.title,
            storeName: r.storeName ?? null,
            submittedById: r.submitterId ?? null,
            submittedBy: r.submitterFirst ? `${r.submitterFirst}${r.submitterLast ? ` ${r.submitterLast}` : ""}` : null,
            waitingSince: r.updatedAt.toISOString(),
        })),
        meta: { total, over24h },
    }
}

export const myApprovalStatus = async (user: AccessTokenPayload) => {
    const mine = sql`EXISTS (SELECT 1 FROM ${checklistInstanceAssignees} a WHERE a.instanceId = ${checklistInstances.id} AND a.userId = ${user.sub})`
    const [row] = await db.select({
        withApprover: sql<number>`COALESCE(SUM(CASE WHEN ${checklistInstances.verificationStatus} = 'PENDING_APPROVAL' THEN 1 ELSE 0 END), 0)`,
        sentBack: sql<number>`COALESCE(SUM(CASE WHEN ${checklistInstances.verificationStatus} = 'REJECTED' THEN 1 ELSE 0 END), 0)`,
        oldest: sql<string | null>`MIN(CASE WHEN ${checklistInstances.verificationStatus} = 'PENDING_APPROVAL' THEN ${checklistInstances.updatedAt} END)`,
    })
        .from(checklistInstances)
        .where(and(inArray(checklistInstances.verificationStatus, ["PENDING_APPROVAL", "REJECTED"]), parentNotDeletedExpr, mine))
    const withApprover = Number(row?.withApprover ?? 0)
    // Who it is waiting with: the department heads picked as reviewers on this person's waiting runs.
    const heads = withApprover > 0
        ? await db.selectDistinct({ id: users.id, firstName: users.firstName, lastName: users.lastName }).from(users)
            .innerJoin(checklistInstanceReviewers, eq(checklistInstanceReviewers.userId, users.id))
            .innerJoin(checklistInstances, eq(checklistInstances.id, checklistInstanceReviewers.instanceId))
            .where(and(
                inArray(users.role, ["MANAGER", "SENIOR"]), eq(users.isActive, true), ne(users.id, user.sub),
                eq(checklistInstances.verificationStatus, "PENDING_APPROVAL"), parentNotDeletedExpr, mine,
            ))
        : []
    return {
        withApprover,
        sentBack: Number(row?.sentBack ?? 0),
        oldestWaitingSince: row?.oldest ? new Date(row.oldest as unknown as string).toISOString() : null,
        heads: heads.map((h) => `${h.firstName}${h.lastName ? ` ${h.lastName}` : ""}`),
    }
}

const newerDecisionExists = sql`EXISTS (
    SELECT 1 FROM ${auditLogs} newer
    WHERE newer.entityType = 'ChecklistInstance' AND newer.entityId = ${auditLogs.entityId}
        AND newer.action IN ('APPROVE', 'REJECT', 'SEND_BACK') AND newer.createdAt > ${auditLogs.createdAt}
)`

/**
 * Approvals and send-backs between two dates (today when no date is given), newest first. `result` narrows the list
 * and its total; the approved and sent-back counts, per day and overall, always cover the whole span.
 */
export const decisions = async (user: AccessTokenPayload, query: { from?: string; to?: string; result?: "approved" | "sent_back"; page?: number; limit?: number } = {}) => {
    const paging = paginate(query.page, query.limit)
    const orgWide = isAdminOrPc(user.role)
    if (!orgWide && !isHod(user)) return { data: [], meta: { ...buildMeta(paging, 0), approved: 0, sentBack: 0, days: [] } }

    const offsetMs = env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000
    const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)
    const dayStart = (v: string) => Date.parse(`${v}T00:00:00.000Z`) - offsetMs
    const fromMs = query.from ? (isDay(query.from) ? dayStart(query.from) : Date.parse(query.from)) : dayStart(orgLocalDate(Date.now()))
    const toMs = query.to ? (isDay(query.to) ? dayStart(query.to) + 86_400_000 : Date.parse(query.to)) : null
    if (Number.isNaN(fromMs) || (toMs !== null && Number.isNaN(toMs))) throw AppError.badRequest("Use an ISO date or datetime.")

    const conditions = [
        eq(auditLogs.entityType, "ChecklistInstance"),
        inArray(auditLogs.action, [...DECISION_ACTIONS]),
        gte(auditLogs.createdAt, new Date(fromMs)),
        parentNotDeletedExpr,
    ]
    if (toMs !== null) conditions.push(lt(auditLogs.createdAt, new Date(toMs)))
    if (!orgWide) {
        // A department head's approval history covers the runs they are picked on as a reviewer.
        conditions.push(sql`EXISTS (
            SELECT 1 FROM ${checklistInstanceReviewers} r
            WHERE r.instanceId = ${checklistInstances.id} AND r.userId = ${user.sub}
        )`)
    }

    const resultCondition = query.result
        ? query.result === "approved" ? eq(auditLogs.action, "APPROVE") : ne(auditLogs.action, "APPROVE")
        : undefined

    const localDay = sql<string>`DATE_FORMAT(DATE_ADD(${auditLogs.createdAt}, INTERVAL ${sql.raw(String(env.CHECKLIST_TIMEZONE_OFFSET_MINUTES))} MINUTE), '%Y-%m-%d')`
    const dayCountsQuery = db.select({
        day: localDay,
        total: sql<number>`COUNT(*)`,
        approved: sql<number>`COALESCE(SUM(${auditLogs.action} = 'APPROVE'), 0)`,
    })
        .from(auditLogs)
        .innerJoin(checklistInstances, eq(checklistInstances.id, auditLogs.entityId))
        .where(and(...conditions))
        .groupBy(localDay)
        .orderBy(desc(localDay))

    const rowsQuery = db.select({
        id: auditLogs.id,
        instanceId: checklistInstances.id,
        title: checklistInstances.title,
        verificationStatus: checklistInstances.verificationStatus,
        replaced: sql<number>`${newerDecisionExists}`,
        storeName: stores.name,
        action: auditLogs.action,
        at: auditLogs.createdAt,
        actorName: auditLogs.actorName,
        actorFirstName: users.firstName,
        actorLastName: users.lastName,
        after: auditLogs.after,
    })
        .from(auditLogs)
        .innerJoin(checklistInstances, eq(checklistInstances.id, auditLogs.entityId))
        .leftJoin(stores, eq(stores.id, checklistInstances.storeId))
        .leftJoin(users, eq(users.id, auditLogs.actorId))
        .where(and(...conditions, resultCondition))
        .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
        .limit(paging.limit)
        .offset(paging.offset)

    const [dayCounts, rows] = await Promise.all([dayCountsQuery, rowsQuery])
    const days = dayCounts.map((d) => ({ day: d.day, approved: Number(d.approved), sentBack: Number(d.total) - Number(d.approved) }))
    const approved = days.reduce((sum, d) => sum + d.approved, 0)
    const sentBack = days.reduce((sum, d) => sum + d.sentBack, 0)
    const total = query.result === "approved" ? approved : query.result === "sent_back" ? sentBack : approved + sentBack

    const data = rows.map((r): ChecklistDecision => {
        let after: unknown = r.after
        if (typeof after === "string") {
            try { after = JSON.parse(after) } catch { after = null }
        }
        const a = (after && typeof after === "object" ? after : {}) as { note?: unknown; verificationNote?: unknown; sentBackItemIds?: unknown }
        const rawNote = r.action === "SEND_BACK" ? a.note : a.verificationNote
        const note = typeof rawNote === "string" && rawNote.trim() ? rawNote.trim() : null
        return {
            id: r.id,
            instanceId: r.instanceId,
            title: r.title,
            storeName: r.storeName ?? null,
            action: r.action as ChecklistDecision["action"],
            at: r.at.toISOString(),
            actorName: r.actorName ?? (r.actorFirstName ? `${r.actorFirstName}${r.actorLastName ? ` ${r.actorLastName}` : ""}` : "Unknown"),
            note,
            itemCount: r.action === "SEND_BACK" && Array.isArray(a.sentBackItemIds) ? a.sentBackItemIds.length : null,
            isLatest: !Number(r.replaced),
            isApprovedNow: r.verificationStatus === "APPROVED",
        }
    })
    return { data, meta: { ...buildMeta(paging, total), approved, sentBack, days } }
}
