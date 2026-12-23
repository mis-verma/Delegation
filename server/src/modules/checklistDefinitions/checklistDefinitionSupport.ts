import { exhibitionEnvelope, sortExhibitions, type ExhibitionRange } from "../scores/workingDayRules.js"
import { groupBy } from "../../utils/groupBy.js"
import { asRows } from "../../utils/dbErrors.js"
import { db } from "../../config/db.js"
import {
    checklistDefinitions,
    checklistDefinitionStores,
    checklistDefinitionAssignees,
    checklistDefinitionReviewers,
    checklistDefinitionItems,
    checklistDefinitionItemAuditUsers,
    stores,
    users,
    departments,
    type CHECKLIST_RECURRENCES,
} from "../../db/schema/index.js"
import { eq, and, asc, desc, count, gte, inArray, isNull, lte, sql, type SQL } from "drizzle-orm"
import type { DefinitionSort } from "./checklistDefinition.validation.js"
import { cached, cacheKey } from "../../config/queryCache.js"
import { ANSWER_PHOTO_ASKED_SQL, ANSWER_PHOTO_COUNT_SQL } from "../checklistInstances/answerPhotoSql.js"
import { env } from "../../config/env.js"
import { AppError } from "../../utils/AppError.js"
import type { UpdateChecklistDefinitionInput } from "./checklistDefinition.validation.js"
import { END_OF_DAY_CUTOFF, isOvernightWindow } from "./lateWindow.js"
import { emitChecklistEvent } from "../../sockets/checklistEvent.js"
import { GATED_BOOLEAN_ITEM_EXPR, FLAGGED_BOOLEAN_ANSWER_EXPR } from "../../utils/checklistBooleanFlags.js"

export const emitToStores = (event: string, storeIds: string[], payload: unknown) => {
    for (const storeId of storeIds) emitChecklistEvent(event, { storeId }, payload)
}

export const NOT_DELETED = isNull(checklistDefinitions.deletedAt)

export const DEFAULT_WORKING_WEEKDAYS = [1, 2, 3, 4, 5, 6]

const PICKED_DAY_RECURRENCES: readonly string[] = ["TWICE_WEEKLY", "TWICE_MONTHLY", "MONTHLY"]

export const pickedDaysFor = (recurrence: string, days: number[] | null | undefined): number[] | null => {
    if (!PICKED_DAY_RECURRENCES.includes(recurrence)) return null
    const picked = [...new Set(days ?? [])].sort((a, b) => a - b)
    return picked.length ? picked : null
}

type ScheduleBoundsInput = {
    recurrence: string
    startDate: string
    endDate?: string | null
    exhibitionRanges?: ExhibitionRange[] | null
}

/**
 * The start and last day a definition is stored with, and its roster. A roster is the source of truth: the first
 * day of the first exhibition and the last day of the last one become the definition's own start and last day, so
 * every other reader of those two columns keeps working. Only a daily checklist can end or have a roster.
 */
export const scheduleBounds = (input: ScheduleBoundsInput): { startDate: Date; endDate: Date | null; exhibitionRanges: ExhibitionRange[] | null } => {
    const roster = input.recurrence === "DAILY" && input.exhibitionRanges?.length ? sortExhibitions(input.exhibitionRanges) : null
    if (roster) {
        const { start, end } = exhibitionEnvelope(roster)
        return { startDate: new Date(start), endDate: new Date(end), exhibitionRanges: roster }
    }
    return {
        startDate: new Date(input.startDate),
        endDate: input.recurrence === "DAILY" && input.endDate ? new Date(input.endDate) : null,
        exhibitionRanges: null,
    }
}

export type ChecklistRecurrence = (typeof CHECKLIST_RECURRENCES)[number]

export type ListChecklistDefinitionsFilter = {
    storeId?: string
    departmentId?: string
    assigneeId?: string
    search?: string
    recurrence?: ChecklistRecurrence
    isActive?: boolean
    draft?: boolean
    createdFrom?: string
    createdTo?: string
    page?: number
    limit?: number
    sort?: DefinitionSort
}

export const DEFINITION_DEFAULT_PAGE_SIZE = 50

export const paginateDefinitions = (page?: number, limit?: number) => {
    const safePage = Math.max(1, Math.trunc(page ?? 1) || 1)
    const safeLimit = Math.min(200, Math.max(1, Math.trunc(limit ?? DEFINITION_DEFAULT_PAGE_SIZE) || DEFINITION_DEFAULT_PAGE_SIZE))
    return { page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit }
}

export const buildDefinitionsMeta = (p: { page: number; limit: number }, total: number) => ({
    page: p.page,
    limit: p.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / p.limit)),
    hasNext: p.page * p.limit < total,
})

export const noAssigneesExpr = sql`NOT EXISTS (SELECT 1 FROM ${checklistDefinitionAssignees} a WHERE a.definitionId = ${checklistDefinitions.id})`

// One search term matches the checklist name, any store it runs at, or any person assigned to it.
// Subqueries keep it a single round trip and never duplicate a checklist row.
const searchCondition = (term: string): SQL => {
    const pattern = `%${term}%`
    return sql`(${checklistDefinitions.name} LIKE ${pattern}
        OR ${checklistDefinitions.id} IN (
            SELECT ${checklistDefinitionStores.definitionId} FROM ${checklistDefinitionStores}
            INNER JOIN ${stores} ON ${stores.id} = ${checklistDefinitionStores.storeId}
            WHERE ${stores.name} LIKE ${pattern})
        OR ${checklistDefinitions.id} IN (
            SELECT ${checklistDefinitionAssignees.definitionId} FROM ${checklistDefinitionAssignees}
            INNER JOIN ${users} ON ${users.id} = ${checklistDefinitionAssignees.userId}
            WHERE CONCAT(${users.firstName}, ' ', COALESCE(${users.lastName}, '')) LIKE ${pattern}))`
}

// Stable order: the chosen key first, then id so pages never shuffle between requests.
export const definitionOrder = (sort: DefinitionSort = "name"): SQL[] => {
    const tie = asc(checklistDefinitions.id)
    switch (sort) {
        case "name-desc": return [desc(checklistDefinitions.name), tie]
        case "newest": return [desc(checklistDefinitions.createdAt), tie]
        case "oldest": return [asc(checklistDefinitions.createdAt), tie]
        default: return [asc(checklistDefinitions.name), tie]
    }
}

export type DefinitionScopeFilter =Pick<ListChecklistDefinitionsFilter, "storeId" | "departmentId" | "assigneeId" | "search" | "recurrence" | "createdFrom" | "createdTo">

export const scopeConditionsFor = async (filter: DefinitionScopeFilter): Promise<SQL[] | null> => {
    const conditions: SQL[] = [NOT_DELETED]
    if (filter.recurrence) conditions.push(eq(checklistDefinitions.recurrence, filter.recurrence))
    if (filter.storeId) {
        const links = await db.select({ definitionId: checklistDefinitionStores.definitionId })
            .from(checklistDefinitionStores)
            .where(eq(checklistDefinitionStores.storeId, filter.storeId))
        if (!links.length) return null
        conditions.push(inArray(checklistDefinitions.id, links.map((l) => l.definitionId)))
    }
    if (filter.assigneeId) {
        const links = await db.select({ definitionId: checklistDefinitionAssignees.definitionId })
            .from(checklistDefinitionAssignees)
            .where(eq(checklistDefinitionAssignees.userId, filter.assigneeId))
        if (!links.length) return null
        conditions.push(inArray(checklistDefinitions.id, links.map((l) => l.definitionId)))
    }
    if (filter.departmentId) {
        const links = await db.select({ definitionId: checklistDefinitionAssignees.definitionId })
            .from(checklistDefinitionAssignees)
            .innerJoin(users, eq(users.id, checklistDefinitionAssignees.userId))
            .where(eq(users.departmentId, filter.departmentId))
        if (!links.length) return null
        conditions.push(inArray(checklistDefinitions.id, links.map((l) => l.definitionId)))
    }
    if (filter.search?.trim()) conditions.push(searchCondition(filter.search.trim()))
    if (filter.createdFrom) {
        const from = new Date(filter.createdFrom)
        if (!Number.isNaN(from.getTime())) conditions.push(gte(checklistDefinitions.createdAt, from))
    }
    if (filter.createdTo) {
        const to = new Date(filter.createdTo)
        if (!Number.isNaN(to.getTime())) conditions.push(lte(checklistDefinitions.createdAt, to))
    }
    return conditions
}

export type DefinitionStats = { completionRate: number | null; qualityRate: number | null; issueRate: number | null; currentRate: number | null }

export const statsByDefinition = async (definitionIds: string[]): Promise<Map<string, DefinitionStats>> => {
    const map = new Map<string, DefinitionStats>()
    if (!definitionIds.length) return map

    const localNow = new Date(Date.now() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)
    const rows = await cached(
        cacheKey("checklist-definition-stats", [...definitionIds].sort().join(",")),
        30,
        async () => {
            const [rows] = await db.execute(sql`
                SELECT
                    ci.definitionId AS definitionId,
                    COUNT(*) AS totalItems,
                    SUM(cii.isDone) AS doneItems,
                    SUM(CASE WHEN ci.periodStart <= ${localNow} AND ci.periodEnd >= ${localNow} THEN 1 ELSE 0 END) AS currentItems,
                    SUM(CASE WHEN ci.periodStart <= ${localNow} AND ci.periodEnd >= ${localNow} THEN cii.isDone ELSE 0 END) AS currentDone,
                    SUM(cii.requiredImageCount > 0 OR (cii.isDone = 1 AND ${ANSWER_PHOTO_ASKED_SQL})) AS itemsRequiringPhotos,
                    SUM(
                        CASE
                            WHEN cii.requiredImageCount > 0 THEN
                                (CASE WHEN cii.requiresLivePhoto THEN COALESCE(img.liveCount, 0) ELSE COALESCE(img.totalCount, 0) END) >= cii.requiredImageCount
                            WHEN cii.isDone = 1 AND ${ANSWER_PHOTO_ASKED_SQL} THEN ${ANSWER_PHOTO_COUNT_SQL} >= 1
                            ELSE 0
                        END
                    ) AS photoCompliantItems,
                    SUM(CASE WHEN ${GATED_BOOLEAN_ITEM_EXPR} THEN 1 ELSE 0 END) AS gatedBooleanItems,
                    SUM(CASE WHEN ${FLAGGED_BOOLEAN_ANSWER_EXPR} THEN 1 ELSE 0 END) AS flaggedItems
                FROM ChecklistInstanceItem cii
                JOIN ChecklistInstance ci ON ci.id = cii.instanceId
                LEFT JOIN (
                    SELECT checklistInstanceItemId, COUNT(*) AS totalCount, SUM(captureMethod = 'LIVE') AS liveCount
                    FROM ChecklistInstanceImage WHERE purpose = 'GENERAL' GROUP BY checklistInstanceItemId
                ) img ON img.checklistInstanceItemId = cii.id
                WHERE ci.definitionId IN (${sql.join(definitionIds.map((id) => sql`${id}`), sql`, `)})
                GROUP BY ci.definitionId
            `)
            return asRows(rows)
        },
    )

    for (const r of rows) {
        const totalItems = Number(r.totalItems)
        const itemsRequiringPhotos = Number(r.itemsRequiringPhotos)
        const gatedBooleanItems = Number(r.gatedBooleanItems)
        const currentItems = Number(r.currentItems)
        map.set(r.definitionId as string, {
            currentRate: currentItems ? Math.round((Number(r.currentDone) / currentItems) * 100) : null,
            completionRate: totalItems ? Math.round((Number(r.doneItems) / totalItems) * 1000) / 10 : null,
            qualityRate: itemsRequiringPhotos ? Math.round((Number(r.photoCompliantItems) / itemsRequiringPhotos) * 1000) / 10 : null,
            issueRate: gatedBooleanItems ? Math.round((Number(r.flaggedItems) / gatedBooleanItems) * 1000) / 10 : null,
        })
    }
    return map
}

export const hydrateDefinitions = async (definitionRows: (typeof checklistDefinitions.$inferSelect)[]) => {
    if (!definitionRows.length) return []
    const definitionIds = definitionRows.map((d) => d.id)
    const [stats, storeLinks, assigneeLinks, reviewerLinks, items] = await Promise.all([
        statsByDefinition(definitionIds),
        db.select().from(checklistDefinitionStores).where(inArray(checklistDefinitionStores.definitionId, definitionIds)),
        db.select().from(checklistDefinitionAssignees).where(inArray(checklistDefinitionAssignees.definitionId, definitionIds)),
        db.select().from(checklistDefinitionReviewers).where(inArray(checklistDefinitionReviewers.definitionId, definitionIds)),
        db.select().from(checklistDefinitionItems).where(inArray(checklistDefinitionItems.definitionId, definitionIds)).orderBy(asc(checklistDefinitionItems.order)),
    ])
    const assigneeIdList = [...new Set(assigneeLinks.map((l) => l.userId))]
    const itemIds = items.map((i) => i.id)
    const [assigneeDepartments, auditUserLinks] = await Promise.all([
        assigneeIdList.length
            ? db.select({ userId: users.id, departmentName: departments.name })
                .from(users)
                .innerJoin(departments, eq(departments.id, users.departmentId))
                .where(inArray(users.id, assigneeIdList))
            : [],
        itemIds.length ? db.select().from(checklistDefinitionItemAuditUsers).where(inArray(checklistDefinitionItemAuditUsers.itemId, itemIds)) : [],
    ])

    const storeIdsByDefinition = new Map<string, string[]>()
    for (const link of storeLinks) {
        const list = storeIdsByDefinition.get(link.definitionId) ?? []
        list.push(link.storeId)
        storeIdsByDefinition.set(link.definitionId, list)
    }

    const assigneeIdsByDefinition = new Map<string, string[]>()
    for (const link of assigneeLinks) {
        const list = assigneeIdsByDefinition.get(link.definitionId) ?? []
        list.push(link.userId)
        assigneeIdsByDefinition.set(link.definitionId, list)
    }

    const departmentByUser = new Map(assigneeDepartments.map((r) => [r.userId, r.departmentName]))

    const reviewerIdsByDefinition = new Map<string, string[]>()
    for (const link of reviewerLinks) {
        const list = reviewerIdsByDefinition.get(link.definitionId) ?? []
        list.push(link.userId)
        reviewerIdsByDefinition.set(link.definitionId, list)
    }

    const auditUserIdsByItem = new Map<string, string[]>()
    for (const link of auditUserLinks) {
        const list = auditUserIdsByItem.get(link.itemId) ?? []
        list.push(link.userId)
        auditUserIdsByItem.set(link.itemId, list)
    }

    const itemsByDefinition = groupBy(
        items.map((item) => ({ ...item, auditUserIds: auditUserIdsByItem.get(item.id) ?? [] })),
        (item) => item.definitionId,
    )

    return definitionRows.map((definition) => ({
        ...definition,
        storeIds: storeIdsByDefinition.get(definition.id) ?? [],
        assigneeIds: assigneeIdsByDefinition.get(definition.id) ?? [],
        departmentNames: [...new Set((assigneeIdsByDefinition.get(definition.id) ?? []).map((id) => departmentByUser.get(id)).filter((n): n is string => !!n))].sort((a, b) => a.localeCompare(b)),
        reviewerIds: reviewerIdsByDefinition.get(definition.id) ?? [],
        items: itemsByDefinition.get(definition.id) ?? [],
        currentRate: stats.get(definition.id)?.currentRate ?? null,
        completionRate: stats.get(definition.id)?.completionRate ?? null,
        qualityRate: stats.get(definition.id)?.qualityRate ?? null,
        issueRate: stats.get(definition.id)?.issueRate ?? null,
    }))
}

export const assertUsersBelongToStores = async (userIds: string[], storeIds: string[], roleLabel: string) => {
    if (!userIds.length) return
    const uniqueIds = [...new Set(userIds)]
    const rows = await db.select({ id: users.id, storeId: users.storeId, firstName: users.firstName, lastName: users.lastName })
        .from(users)
        .where(inArray(users.id, uniqueIds))

    const foundIds = new Set(rows.map((r) => r.id))
    const missing = uniqueIds.filter((id) => !foundIds.has(id))
    if (missing.length) throw AppError.badRequest(`Unknown ${roleLabel} id(s): ${missing.join(", ")}`)

    const storeSet = new Set(storeIds)
    const outOfScope = rows.filter((r) => !r.storeId || !storeSet.has(r.storeId))
    if (outOfScope.length) {
        const names = outOfScope.map((r) => `${r.firstName} ${r.lastName ?? ""}`.trim()).join(", ")
        throw AppError.badRequest(`These ${roleLabel} don't belong to any of the selected stores: ${names}`)
    }
}

export const closedForToday = (def: { recurrence: string; opensTime: string | null; cutoffTime: string | null }): boolean => {
    if (def.recurrence !== "DAILY" || !def.cutoffTime) return false
    if (def.cutoffTime === END_OF_DAY_CUTOFF || isOvernightWindow(def.opensTime, def.cutoffTime)) return false
    const local = new Date(Date.now() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000).toISOString().slice(11, 16)
    return local >= def.cutoffTime
}

export const countActiveUsers = async (userIds: string[]): Promise<number> => {
    const unique = [...new Set(userIds)]
    if (!unique.length) return 0
    const [row] = await db.select({ total: count() }).from(users).where(and(inArray(users.id, unique), eq(users.isActive, true)))
    return Number(row?.total ?? 0)
}

export const assertReviewersValid = async (reviewerIds: string[] | undefined, alreadyLinked: string[] = []) => {
    const fresh = [...new Set(reviewerIds ?? [])].filter((id) => !alreadyLinked.includes(id))
    if (!fresh.length) return
    const rows = await db.select({ id: users.id }).from(users).where(and(inArray(users.id, fresh), eq(users.isActive, true)))
    if (rows.length !== fresh.length) throw AppError.badRequest("Some reviewers don't exist or have left.")
}

export type StoredDefinitionItem = Awaited<ReturnType<typeof hydrateDefinitions>>[number]["items"][number]
export const toItemInput = (item: StoredDefinitionItem): UpdateChecklistDefinitionInput["items"][number] => {
    const { createdAt: _createdAt, updatedAt: _updatedAt, definitionId: _definitionId, ...columns } = item
    return {
        ...columns,
        accessories: item.accessories ?? undefined,
        accessoriesFemale: item.accessoriesFemale ?? undefined,
        accessoriesMale: item.accessoriesMale ?? undefined,
        accessoriesByType: item.accessoriesByType ?? undefined,
        criticalAccessories: item.criticalAccessories ?? undefined,
        accessoryPoints: item.accessoryPoints ?? undefined,
        options: item.options ?? undefined,
        signatureLabels: item.signatureLabels ?? undefined,
        yesActions: item.yesActions ?? undefined,
        noActions: item.noActions ?? undefined,
    }
}

export const listAllChecklistDefinitions = async (filter: Pick<ListChecklistDefinitionsFilter, "storeId" | "recurrence" | "isActive"> = {}) => {
    const conditions = [NOT_DELETED]
    if (filter.recurrence) conditions.push(eq(checklistDefinitions.recurrence, filter.recurrence))
    if (filter.isActive !== undefined) conditions.push(eq(checklistDefinitions.isActive, filter.isActive))
    if (filter.storeId) {
        const links = await db
            .select({ definitionId: checklistDefinitionStores.definitionId })
            .from(checklistDefinitionStores)
            .where(eq(checklistDefinitionStores.storeId, filter.storeId))
        if (!links.length) return []
        conditions.push(inArray(checklistDefinitions.id, links.map(l => l.definitionId)))
    }

    const definitionRows = await db.select().from(checklistDefinitions)
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(asc(checklistDefinitions.name))
    return hydrateDefinitions(definitionRows)
}

