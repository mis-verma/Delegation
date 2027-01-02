import { startsVeryCritical } from "./veryCritical.js"
import { db } from "../../config/db.js"
import {
    checklistDefinitions,
    checklistDefinitionStores,
    checklistDefinitionAssignees,
    checklistDefinitionReviewers,
    checklistDefinitionItems,
    checklistDefinitionItemAuditUsers,
    checklistInstances,
    users,
} from "../../db/schema/index.js"
import { eq, and, asc, count, desc, inArray, ne, notInArray, isNull, isNotNull, sql } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import { AppError } from "../../utils/AppError.js"
import { groupBy } from "../../utils/groupBy.js"
import { mapLimit } from "../../utils/mapLimit.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import type { CreateChecklistDefinitionInput, UpdateChecklistDefinitionInput, SetChecklistDefinitionActiveInput, ApplyExhibitionRosterInput, StartNextExhibitionInput, ShareSettingsInput, SharedSetting } from "./checklistDefinition.validation.js"
import { accessoryPointsFor, criticalAccessoriesFor, goodAnswersFor } from "./checklistDefinition.validation.js"
import { clearSummariesForDefinition, dropUntouchedCurrentRunsFor, generateInstanceForDefinition, loadDefinitionForGeneration, syncLiveInstances, type LiveRunsSummary } from "../../jobs/checklistInstanceGenerator.job.js"
import { env } from "../../config/env.js"
import { definitionDayWindow, runHeadWindowFor, staysOpenFor, isBeforeToday, sameLocalDate, windowTimesFor } from "./lateWindow.js"
import { auditService } from "../audit/audit.service.js";
import { definitionOrder, emitToStores, NOT_DELETED, DEFAULT_WORKING_WEEKDAYS, pickedDaysFor, scheduleBounds, type ListChecklistDefinitionsFilter, type DefinitionScopeFilter, paginateDefinitions, buildDefinitionsMeta, hydrateDefinitions, assertUsersBelongToStores, closedForToday, countActiveUsers, assertReviewersValid, scopeConditionsFor, noAssigneesExpr } from "./checklistDefinitionSupport.js"
import { cached, cacheKey } from "../../config/queryCache.js"
import { startNextExhibition as startNextExhibitionRanges, type ExhibitionRange } from "../scores/workingDayRules.js"
import { orgLocalDate } from "../checklistInstances/checklistReportRange.js"

const SCORABLE_TYPES = new Set(["YES_NO", "PASS_FAIL", "MULTIPLE_CHOICE", "DROPDOWN", "NUMBER_ENTRY", "RATING"])
const SHARE_PARALLEL = 3
const RANGE_TYPES = new Set(["NUMBER_ENTRY", "RATING"])

const hasGoodAnswerRule = (item: { itemType: string; acceptableAnswers: string[] | null; acceptableMin: number | null; acceptableMax: number | null }) =>
    RANGE_TYPES.has(item.itemType)
        ? item.acceptableMin != null || item.acceptableMax != null
        : (item.acceptableAnswers?.length ?? 0) > 0

const GAP_LABELS_SHOWN = 5

export { listAllChecklistDefinitions, toItemInput } from "./checklistDefinitionSupport.js"
export type { ChecklistRecurrence, ListChecklistDefinitionsFilter } from "./checklistDefinitionSupport.js"

type DefinitionRow = typeof checklistDefinitions.$inferSelect

const SHARED_COLUMNS: Record<Exclude<SharedSetting, "reviewers">, (source: DefinitionRow) => Partial<DefinitionRow>> = {
    times: ({ opensTime, cutoffTime, lateUntilTime }) => ({ opensTime, cutoffTime, lateUntilTime }),
    activeWeekdays: ({ activeWeekdays }) => ({ activeWeekdays }),
    dayWindow: ({ earlyDays, lateDays, staysOpen }) => ({ earlyDays, lateDays, staysOpen }),
    critical: ({ isCritical, headGraceDays }) => ({ isCritical, headGraceDays }),
    veryCritical: ({ isVeryCritical }) => ({ isVeryCritical }),
    includeOnLeave: ({ includeOnLeave }) => ({ includeOnLeave }),
    responseMode: ({ responseMode }) => ({ responseMode }),
    scoringMode: ({ scoringMode }) => ({ scoringMode }),
}

/** The settings a share can touch, as the activity log compares them before and after. */
const sharedStateOf = async (id: string, keys: string[], withReviewers: boolean) => {
    const [row] = await db.select().from(checklistDefinitions).where(eq(checklistDefinitions.id, id)).limit(1)
    if (!row) return {}
    const reviewers = withReviewers
        ? await db.select({ userId: checklistDefinitionReviewers.userId }).from(checklistDefinitionReviewers).where(eq(checklistDefinitionReviewers.definitionId, id))
        : null
    return {
        version: row.version,
        ...Object.fromEntries(Object.entries(row).filter(([key]) => keys.includes(key))),
        ...(reviewers ? { reviewerIds: reviewers.map((r) => r.userId) } : {}),
    }
}

/**
 * Runs already missed follow a new critical mark or a new number of days too, so a head can pick them up at once.
 * One kept open by a checklist that no longer stays open closes as missed.
 */
const refreshWaitingRuns = async (definitionId: string) => {
    const [definition] = await db.select({ recurrence: checklistDefinitions.recurrence, isCritical: checklistDefinitions.isCritical, headGraceDays: checklistDefinitions.headGraceDays, staysOpen: checklistDefinitions.staysOpen })
        .from(checklistDefinitions).where(eq(checklistDefinitions.id, definitionId)).limit(1)
    if (!definition) return
    await db.update(checklistInstances).set({ ...runHeadWindowFor(definition.recurrence, definition), ...(staysOpenFor(definition.recurrence, definition) ? {} : { staysOpen: false }) })
        .where(and(eq(checklistInstances.definitionId, definitionId), inArray(checklistInstances.verificationStatus, ["NOT_SUBMITTED", "REJECTED"])))
}

/** Brings the runs already open in line with a definition that just changed. A failure is logged: the change itself is saved. */
const refreshLiveRuns = async (target: { id: string; isActive: boolean }, now: Date) => {
    if (!target.isActive) return
    try {
        const live = await loadDefinitionForGeneration(target.id)
        if (!live) return
        await syncLiveInstances(live, now)
        await generateInstanceForDefinition(live, now)
    } catch (err) {
        console.error(`[checklistDefinition] saved ${target.id} but could not refresh today's runs`, err)
    }
}

const hasRuns = async (definitionId: string): Promise<boolean> => {
    const [run] = await db.select({ id: checklistInstances.id }).from(checklistInstances).where(eq(checklistInstances.definitionId, definitionId)).limit(1)
    return !!run
}

type DefinitionCounts = { total: number; active: number; draft: number; paused: number; audit: number }

const sumCounts = (parts: readonly DefinitionCounts[]): DefinitionCounts => parts.reduce((sum, part) => ({
    total: sum.total + part.total,
    active: sum.active + part.active,
    draft: sum.draft + part.draft,
    paused: sum.paused + part.paused,
    audit: sum.audit + part.audit,
}), { total: 0, active: 0, draft: 0, paused: 0, audit: 0 })

export const checklistDefinitionService = {
    async scoringGaps() {
        const rows = await db
            .select({
                definitionId: checklistDefinitions.id,
                name: checklistDefinitions.name,
                recurrence: checklistDefinitions.recurrence,
                isActive: checklistDefinitions.isActive,
                label: checklistDefinitionItems.label,
                order: checklistDefinitionItems.order,
                itemType: checklistDefinitionItems.itemType,
                acceptableAnswers: checklistDefinitionItems.acceptableAnswers,
                acceptableMin: checklistDefinitionItems.acceptableMin,
                acceptableMax: checklistDefinitionItems.acceptableMax,
            })
            .from(checklistDefinitionItems)
            .innerJoin(checklistDefinitions, eq(checklistDefinitions.id, checklistDefinitionItems.definitionId))
            .where(and(isNull(checklistDefinitions.deletedAt), eq(checklistDefinitions.isActive, true), eq(checklistDefinitions.scoringMode, "RULE")))
            .orderBy(asc(checklistDefinitions.name), asc(checklistDefinitionItems.order))

        const byDefinition = new Map<string, { id: string; name: string; recurrence: string; scorable: number; unscored: number; labels: string[] }>()
        for (const r of rows) {
            if (!SCORABLE_TYPES.has(r.itemType)) continue
            const entry = byDefinition.get(r.definitionId) ?? { id: r.definitionId, name: r.name, recurrence: r.recurrence, scorable: 0, unscored: 0, labels: [] }
            entry.scorable += 1
            if (!hasGoodAnswerRule(r)) {
                entry.unscored += 1
                if (entry.labels.length < GAP_LABELS_SHOWN) entry.labels.push(r.label)
            }
            byDefinition.set(r.definitionId, entry)
        }
        return [...byDefinition.values()].filter((d) => d.unscored > 0).sort((a, b) => b.unscored - a.unscored || a.name.localeCompare(b.name))
    },

    async list(filter: ListChecklistDefinitionsFilter) {
        const p = paginateDefinitions(filter.page, filter.limit)
        const scope = await scopeConditionsFor(filter)
        if (!scope) return { data: [], meta: buildDefinitionsMeta(p, 0) }
        const conditions = [...scope]
        if (filter.isActive !== undefined) conditions.push(eq(checklistDefinitions.isActive, filter.isActive))
        if (filter.audit !== undefined) conditions.push(eq(checklistDefinitions.scoringMode, filter.audit ? "POINTS" : "RULE"))
        if (filter.draft !== undefined) {
            conditions.push(filter.draft ? and(eq(checklistDefinitions.isActive, false), noAssigneesExpr)! : sql`NOT (${checklistDefinitions.isActive} = 0 AND ${noAssigneesExpr})`)
        }

        const where = and(...conditions)
        const [[{ value: total } = { value: 0 }], definitionRows] = await Promise.all([
            db.select({ value: sql<number>`COUNT(*)` }).from(checklistDefinitions).where(where),
            db.select().from(checklistDefinitions)
                .where(where)
                .orderBy(...definitionOrder(filter.sort))
                .limit(p.limit).offset(p.offset),
        ])
        return { data: await hydrateDefinitions(definitionRows), meta: buildDefinitionsMeta(p, Number(total ?? 0)) }
    },

    /** How many are in each state, in all and for each way of repeating. */
    async summary(filter: DefinitionScopeFilter) {
        return cached(cacheKey("checklist-definitions-counts", filter.storeId, filter.departmentId, filter.assigneeId, filter.recurrence, filter.search, filter.createdFrom, filter.createdTo), 15, async () => {
            const scope = await scopeConditionsFor(filter)
            if (!scope) return { ...sumCounts([]), repeats: {} }
            const rows = await db.select({
                recurrence: checklistDefinitions.recurrence,
                total: sql<number>`COUNT(*)`,
                active: sql<number>`SUM(CASE WHEN ${checklistDefinitions.isActive} = 1 THEN 1 ELSE 0 END)`,
                draft: sql<number>`SUM(CASE WHEN ${checklistDefinitions.isActive} = 0 AND ${noAssigneesExpr} THEN 1 ELSE 0 END)`,
                audit: sql<number>`SUM(CASE WHEN ${checklistDefinitions.scoringMode} = 'POINTS' THEN 1 ELSE 0 END)`,
            }).from(checklistDefinitions).where(and(...scope)).groupBy(checklistDefinitions.recurrence)
            const repeats = Object.fromEntries(rows.map((row) => {
                const [total, active, draft, audit] = [Number(row.total), Number(row.active), Number(row.draft), Number(row.audit)]
                return [row.recurrence, { total, active, draft, paused: Math.max(0, total - active - draft), audit }]
            }))
            return { ...sumCounts(Object.values(repeats)), repeats }
        })
    },

    async getById(id: string) {
        const [definition] = await db.select().from(checklistDefinitions).where(and(eq(checklistDefinitions.id, id), NOT_DELETED)).limit(1)
        if (!definition) throw AppError.notFound("Checklist not found")
        const [hydrated] = await hydrateDefinitions([definition])
        if (!hydrated) throw AppError.notFound("Checklist not found")
        return hydrated
    },

    async create(input: CreateChecklistDefinitionInput, user: AccessTokenPayload) {
        if (input.recurrence === "ONE_TIME" && isBeforeToday(new Date(input.startDate), new Date(), env.CHECKLIST_TIMEZONE_OFFSET_MINUTES)) {
            throw AppError.badRequest("The due date of a one-time checklist can't be in the past.")
        }
        await assertUsersBelongToStores(input.assigneeIds, input.storeIds, "assignees")
        for (const item of input.items) {
            if (item.itemType === "AUDIT" && item.auditUserIds?.length) {
                await assertUsersBelongToStores(item.auditUserIds, input.storeIds, "people to audit")
            }
        }

        await assertReviewersValid(input.reviewerIds)
        const hasActivePeople = (await countActiveUsers(input.assigneeIds)) > 0

        const definitionId = createId()
        const isAudit = input.scoringMode === "POINTS"

        await db.transaction(async (tx) => {
            await tx.insert(checklistDefinitions).values({
                id: definitionId,
                name: input.name,
                description: input.description ?? null,
                recurrence: input.recurrence,
                scoringMode: input.scoringMode ?? 'RULE',
                exhibitionReset: input.exhibitionReset ?? 'EXHIBITION',
                ...scheduleBounds(input),
                ...windowTimesFor(input.recurrence, input),
                ...definitionDayWindow(input.recurrence, input),
                staysOpen: staysOpenFor(input.recurrence, input),
                isCritical: input.isCritical,
                isVeryCritical: input.isVeryCritical ?? startsVeryCritical(input.name, input.scoringMode),
                headGraceDays: input.headGraceDays,
                assigneeRoles: input.assigneeRoles ?? [],
                icon: input.icon,
                responseMode: input.responseMode ?? "SHARED",
                activeWeekdays: input.recurrence === "DAILY" ? (input.activeWeekdays === undefined ? DEFAULT_WORKING_WEEKDAYS : input.activeWeekdays) : null,
                occurrenceDays: pickedDaysFor(input.recurrence, input.occurrenceDays),
                includeOnLeave: input.includeOnLeave ?? false,
                isActive: hasActivePeople,
                createdBy: user.sub,
            })

            await tx.insert(checklistDefinitionStores).values(
                input.storeIds.map(storeId => ({ definitionId, storeId })),
            )
            if (input.assigneeIds.length) {
                await tx.insert(checklistDefinitionAssignees).values(
                    input.assigneeIds.map(userId => ({ definitionId, userId })),
                )
            }
            if (input.reviewerIds?.length) {
                await tx.insert(checklistDefinitionReviewers).values(
                    input.reviewerIds.map(userId => ({ definitionId, userId })),
                )
            }

            for (const [index, item] of input.items.entries()) {
                const itemId = createId()
                await tx.insert(checklistDefinitionItems).values({
                    id: itemId,
                    label: item.label,
                    order: item.order ?? index,
                    floor: item.floor ?? null,
                    section: item.section ?? null,
                    sectionOwnerId: item.sectionOwnerId ?? null,
                    requiredImageCount: item.requiredImageCount ?? 0,
                    maxImageCount: item.maxImageCount ?? null,
                    requiresLivePhoto: item.requiresLivePhoto ?? false,
                    referenceImageUrl: item.referenceImageUrl ?? null,
                    isCritical: item.isCritical ?? false,
                    allowNotApplicable: item.allowNotApplicable ?? true,
                    itemType: item.itemType ?? "STANDARD",
                    auditOccupations: item.itemType === "AUDIT" ? item.auditOccupations ?? null : null,
                    auditLeftOut: item.itemType === "AUDIT" && item.auditLeftOut?.length ? item.auditLeftOut : null,
                    accessories: item.accessories ?? null,
                    accessoriesFemale: item.accessoriesFemale ?? null,
                    accessoriesMale: item.accessoriesMale ?? null,
                    accessoriesByType: item.accessoriesByType ?? null,
                    criticalAccessories: criticalAccessoriesFor(item),
                    accessoryPoints: accessoryPointsFor(item),
                    auditPhotoOnlyOnMiss: item.itemType === "AUDIT" && (item.auditPhotoOnlyOnMiss ?? false),
                    numberEntryUnit: item.numberEntryUnit ?? null,
                    numberEntryMin: item.numberEntryMin ?? null,
                    numberEntryMax: item.numberEntryMax ?? null,
                    ratingScale: item.ratingScale ?? null,
                    options: item.options ?? null,
                    gpsTargetLat: item.gpsTargetLat ?? null,
                    gpsTargetLng: item.gpsTargetLng ?? null,
                    gpsRadiusMeters: item.gpsRadiusMeters ?? null,
                    signatureLabels: item.signatureLabels ?? null,
                    qrExpectedValue: item.qrExpectedValue ?? null,
                    cashExpectedAmount: item.cashExpectedAmount ?? null,
                    acceptableAnswers: goodAnswersFor(item, isAudit),
                    acceptableMin: item.acceptableMin ?? null,
                    acceptableMax: item.acceptableMax ?? null,
                    yesActions: item.yesActions ?? null,
                    noActions: item.noActions ?? null,
                    definitionId,
                })
                if (item.itemType === "AUDIT" && item.auditUserIds?.length) {
                    await tx.insert(checklistDefinitionItemAuditUsers).values(
                        item.auditUserIds.map(userId => ({ itemId, userId })),
                    )
                }
            }
        })

        if (hasActivePeople) {
            try {
                const definitionForGeneration = await loadDefinitionForGeneration(definitionId)
                if (definitionForGeneration) await generateInstanceForDefinition(definitionForGeneration, new Date())
            } catch (err) {
                console.error(`[checklistDefinition.create] saved ${definitionId} but could not generate today's runs`, err)
            }
        }

        const created = await this.getById(definitionId)
        await auditService.record({ entityType: "ChecklistDefinition", entityId: definitionId, action: "CREATE", actorId: user.sub, after: created })
        emitToStores("checklist-definition:created", created.storeIds, { definitionId })
        return created
    },

    async update(id: string, input: UpdateChecklistDefinitionInput, actorId: string) {
        const [current] = await db.select({ version: checklistDefinitions.version, recurrence: checklistDefinitions.recurrence, startDate: checklistDefinitions.startDate, scoringMode: checklistDefinitions.scoringMode }).from(checklistDefinitions).where(and(eq(checklistDefinitions.id, id), NOT_DELETED)).limit(1)
        if (!current) throw AppError.notFound("Checklist not found")
        if (current.version !== input.version) {
            throw AppError.conflict("Someone else saved this checklist while you were editing. Reload it to see their changes, then apply yours again.")
        }
        const offsetMinutes = env.CHECKLIST_TIMEZONE_OFFSET_MINUTES
        const newStart = new Date(input.startDate)
        const scheduleChanged = current.recurrence !== input.recurrence || !sameLocalDate(current.startDate, newStart, offsetMinutes)
        if (input.recurrence === "ONE_TIME" && scheduleChanged && isBeforeToday(newStart, new Date(), offsetMinutes)) {
            throw AppError.badRequest("The due date of a one-time checklist can't be in the past.")
        }
        await assertUsersBelongToStores(input.assigneeIds, input.storeIds, "assignees")
        for (const item of input.items) {
            if (item.itemType === "AUDIT" && item.auditUserIds?.length) {
                await assertUsersBelongToStores(item.auditUserIds, input.storeIds, "people to audit")
            }
        }

        const isAudit = (input.scoringMode ?? current.scoringMode) === "POINTS"
        let isActiveAfter = false
        let pausedForNoPeople = false
        let wentLive = false
        let lateToday = false
        const activePeopleCount = await countActiveUsers(input.assigneeIds)

        const oldStoreLinks = await db.select({ storeId: checklistDefinitionStores.storeId })
            .from(checklistDefinitionStores).where(eq(checklistDefinitionStores.definitionId, id))
        const before = await this.getById(id)
        const affectedStoreIds = [...new Set([...oldStoreLinks.map(l => l.storeId), ...input.storeIds])]
        const oldReviewerLinks = await db.select({ userId: checklistDefinitionReviewers.userId })
            .from(checklistDefinitionReviewers).where(eq(checklistDefinitionReviewers.definitionId, id))
        await assertReviewersValid(input.reviewerIds, oldReviewerLinks.map(l => l.userId))

        await db.transaction(async (tx) => {
            const [existing] = await tx
                .select({ id: checklistDefinitions.id, version: checklistDefinitions.version, isActive: checklistDefinitions.isActive })
                .from(checklistDefinitions)
                .where(and(eq(checklistDefinitions.id, id), NOT_DELETED))
                .for("update")
                .limit(1)
            if (!existing) throw AppError.notFound("Checklist not found")
            if (existing.version !== input.version) {
                throw AppError.conflict("Someone else saved this checklist while you were editing. Reload it to see their changes, then apply yours again.")
            }
            const [{ total: oldAssigneeCount } = { total: 0 }] = await tx.select({ total: count() }).from(checklistDefinitionAssignees).where(eq(checklistDefinitionAssignees.definitionId, id))
            const nowHasPeople = activePeopleCount > 0
            const nextActive = !nowHasPeople ? false : (!existing.isActive && Number(oldAssigneeCount) === 0) ? true : existing.isActive
            isActiveAfter = nextActive
            wentLive = nextActive && !existing.isActive
            pausedForNoPeople = existing.isActive && !nowHasPeople

            await tx.update(checklistDefinitions).set({
                name: input.name,
                description: input.description ?? null,
                recurrence: input.recurrence,
                ...(input.scoringMode ? { scoringMode: input.scoringMode } : {}),
                ...(input.exhibitionReset ? { exhibitionReset: input.exhibitionReset } : {}),
                ...scheduleBounds(input),
                ...windowTimesFor(input.recurrence, input),
                ...(input.earlyDays !== undefined ? { earlyDays: input.earlyDays } : {}),
                ...(input.lateDays !== undefined ? { lateDays: input.lateDays } : {}),
                ...(input.staysOpen !== undefined ? { staysOpen: staysOpenFor(input.recurrence, input) } : {}),
                isCritical: input.isCritical,
                ...(input.isVeryCritical !== undefined ? { isVeryCritical: input.isVeryCritical } : {}),
                headGraceDays: input.headGraceDays,
                assigneeRoles: input.assigneeRoles ?? [],
                icon: input.icon,
                ...(input.responseMode ? { responseMode: input.responseMode } : {}),
                occurrenceDays: pickedDaysFor(input.recurrence, input.occurrenceDays),
                ...(input.includeOnLeave !== undefined ? { includeOnLeave: input.includeOnLeave } : {}),
                ...(input.recurrence !== "DAILY" ? { activeWeekdays: null } : input.activeWeekdays !== undefined ? { activeWeekdays: input.activeWeekdays } : {}),
                isActive: nextActive,
                version: existing.version + 1,
                updatedAt: new Date(),
            }).where(eq(checklistDefinitions.id, id))
            await tx.delete(checklistDefinitionStores).where(eq(checklistDefinitionStores.definitionId, id))
            await tx.insert(checklistDefinitionStores).values(
                input.storeIds.map(storeId => ({ definitionId: id, storeId })),
            )
            await tx.delete(checklistDefinitionAssignees).where(eq(checklistDefinitionAssignees.definitionId, id))
            if (input.assigneeIds.length) {
                await tx.insert(checklistDefinitionAssignees).values(
                    input.assigneeIds.map(userId => ({ definitionId: id, userId })),
                )
            }
            await tx.delete(checklistDefinitionReviewers).where(eq(checklistDefinitionReviewers.definitionId, id))
            if (input.reviewerIds?.length) {
                await tx.insert(checklistDefinitionReviewers).values(
                    input.reviewerIds.map(userId => ({ definitionId: id, userId })),
                )
            }
            const existingItemRows = await tx.select({ id: checklistDefinitionItems.id }).from(checklistDefinitionItems)
                .where(eq(checklistDefinitionItems.definitionId, id))
            const existingItemIds = new Set(existingItemRows.map((r) => r.id))
            const claimedItemIds = new Set<string>()
            const newItemIds: string[] = []
            for (const [index, item] of input.items.entries()) {
                const keepsId = item.id !== undefined && existingItemIds.has(item.id) && !claimedItemIds.has(item.id)
                const itemId = keepsId ? item.id! : createId()
                claimedItemIds.add(itemId)
                newItemIds.push(itemId)
                const itemValues = {
                    label: item.label,
                    order: item.order ?? index,
                    floor: item.floor ?? null,
                    section: item.section ?? null,
                    sectionOwnerId: item.sectionOwnerId ?? null,
                    requiredImageCount: item.requiredImageCount ?? 0,
                    maxImageCount: item.maxImageCount ?? null,
                    requiresLivePhoto: item.requiresLivePhoto ?? false,
                    referenceImageUrl: item.referenceImageUrl ?? null,
                    isCritical: item.isCritical ?? false,
                    allowNotApplicable: item.allowNotApplicable ?? true,
                    itemType: item.itemType ?? "STANDARD",
                    auditOccupations: item.itemType === "AUDIT" ? item.auditOccupations ?? null : null,
                    // Not sent means an app that does not know about it yet, so it stays as it is.
                    auditLeftOut: item.itemType === "AUDIT" ? item.auditLeftOut : null,
                    accessories: item.accessories ?? null,
                    accessoriesFemale: item.accessoriesFemale ?? null,
                    accessoriesMale: item.accessoriesMale ?? null,
                    accessoriesByType: item.accessoriesByType ?? null,
                    criticalAccessories: criticalAccessoriesFor(item),
                    accessoryPoints: accessoryPointsFor(item),
                    auditPhotoOnlyOnMiss: item.itemType === "AUDIT" && (item.auditPhotoOnlyOnMiss ?? false),
                    numberEntryUnit: item.numberEntryUnit ?? null,
                    numberEntryMin: item.numberEntryMin ?? null,
                    numberEntryMax: item.numberEntryMax ?? null,
                    ratingScale: item.ratingScale ?? null,
                    options: item.options ?? null,
                    gpsTargetLat: item.gpsTargetLat ?? null,
                    gpsTargetLng: item.gpsTargetLng ?? null,
                    gpsRadiusMeters: item.gpsRadiusMeters ?? null,
                    signatureLabels: item.signatureLabels ?? null,
                    qrExpectedValue: item.qrExpectedValue ?? null,
                    cashExpectedAmount: item.cashExpectedAmount ?? null,
                    acceptableAnswers: goodAnswersFor(item, isAudit),
                    acceptableMin: item.acceptableMin ?? null,
                    acceptableMax: item.acceptableMax ?? null,
                    yesActions: item.yesActions ?? null,
                    noActions: item.noActions ?? null,
                }
                if (keepsId) {
                    await tx.update(checklistDefinitionItems).set({ ...itemValues, updatedAt: new Date() }).where(eq(checklistDefinitionItems.id, itemId))
                    await tx.delete(checklistDefinitionItemAuditUsers).where(eq(checklistDefinitionItemAuditUsers.itemId, itemId))
                } else {
                    await tx.insert(checklistDefinitionItems).values({ id: itemId, ...itemValues, definitionId: id })
                }
                if (item.itemType === "AUDIT" && item.auditUserIds?.length) {
                    await tx.insert(checklistDefinitionItemAuditUsers).values(
                        item.auditUserIds.map(userId => ({ itemId, userId })),
                    )
                }
            }
           
            await tx.delete(checklistDefinitionItems).where(
                newItemIds.length
                    ? and(eq(checklistDefinitionItems.definitionId, id), notInArray(checklistDefinitionItems.id, newItemIds))
                    : eq(checklistDefinitionItems.definitionId, id),
            )
        })

        let liveRuns: LiveRunsSummary = { refreshed: 0, updated: 0, kept: 0 }
        if (pausedForNoPeople) {
            try {
                await dropUntouchedCurrentRunsFor(id)
            } catch (err) {
                console.error(`[checklistDefinition.update] paused ${id} but could not clear today's runs`, err)
            }
        }
        const syncOneTimeRun = !isActiveAfter && input.recurrence === "ONE_TIME" && activePeopleCount > 0 && await hasRuns(id)
        if (isActiveAfter || syncOneTimeRun) {
            try {
                const definitionForGeneration = await loadDefinitionForGeneration(id)
                if (definitionForGeneration) {
                    const now = new Date()
                    liveRuns = await syncLiveInstances(definitionForGeneration, now)
                    // Moved to a later day, a one-time checklist loses the run nobody started. It goes live again, to make a new one that day.
                    if (syncOneTimeRun && !(await hasRuns(id))) {
                        await db.update(checklistDefinitions).set({ isActive: true, updatedAt: now }).where(eq(checklistDefinitions.id, id))
                        isActiveAfter = true
                    }
                    if (isActiveAfter) await generateInstanceForDefinition(definitionForGeneration, now)
                }
            } catch (err) {
                liveRuns = { refreshed: 0, updated: 0, kept: 0 }
                console.error(`[checklistDefinition.update] saved ${id} but could not refresh today's runs`, err)
            }
        }

        await refreshWaitingRuns(id)
        const updated = await this.getById(id)
        lateToday = wentLive && closedForToday(updated)
        await auditService.record({ entityType: "ChecklistDefinition", entityId: id, action: "UPDATE", actorId, before, after: updated })
        emitToStores("checklist-definition:updated", affectedStoreIds, { definitionId: id })
        return { definition: updated, liveRuns, wentLive, paused: pausedForNoPeople, lateToday }
    },

    /** Daily checklists on the given stores, newest edit first, with the roster the most recent one carries. */
    async exhibitionRosterFor(storeIds: string[], excludeId?: string) {
        const rows = await db.select({
            id: checklistDefinitions.id,
            name: checklistDefinitions.name,
            isActive: checklistDefinitions.isActive,
            exhibitionRanges: checklistDefinitions.exhibitionRanges,
        })
            .from(checklistDefinitions)
            .innerJoin(checklistDefinitionStores, eq(checklistDefinitionStores.definitionId, checklistDefinitions.id))
            .where(and(
                inArray(checklistDefinitionStores.storeId, storeIds),
                eq(checklistDefinitions.recurrence, "DAILY"),
                NOT_DELETED,
                excludeId ? ne(checklistDefinitions.id, excludeId) : undefined,
            ))
            .orderBy(desc(checklistDefinitions.updatedAt))
        const seen = new Set<string>()
        const definitions = rows.filter((r) => !seen.has(r.id) && seen.add(r.id))
        const roster = definitions.find((d) => d.exhibitionRanges?.length)?.exhibitionRanges ?? null
        const storeRows = definitions.length
            ? await db.select({ definitionId: checklistDefinitionStores.definitionId, storeId: checklistDefinitionStores.storeId })
                .from(checklistDefinitionStores)
                .where(inArray(checklistDefinitionStores.definitionId, definitions.map((d) => d.id)))
            : []
        const storesByDefinition = new Map<string, string[]>()
        for (const row of storeRows) storesByDefinition.set(row.definitionId, [...(storesByDefinition.get(row.definitionId) ?? []), row.storeId])
        return {
            roster,
            definitions: definitions.map((d) => ({
                id: d.id,
                name: d.name,
                isActive: d.isActive,
                hasRoster: !!d.exhibitionRanges?.length,
                exhibitionRanges: d.exhibitionRanges ?? null,
                storeIds: storesByDefinition.get(d.id) ?? [],
            })),
        }
    },

    /** One monthly roster for the picked daily checklists on these stores, or all of them. Each keeps its own questions, people and settings. */
    async applyExhibitionRoster(input: ApplyExhibitionRosterInput, actorId: string) {
        const { definitions } = await this.exhibitionRosterFor(input.storeIds, input.excludeId)
        const picked = input.definitionIds ? new Set(input.definitionIds) : null
        const targets = picked ? definitions.filter((d) => picked.has(d.id)) : definitions
        if (picked && targets.length === 0) throw AppError.badRequest("Those checklists are no longer on these stores")
        return this.saveRoster(targets, input.storeIds, input.exhibitionRanges, actorId)
    },

    /**
     * Starts a new exhibition today on this checklist's roster: the running one ends yesterday, so its run closes and
     * stays in history, and a fresh run opens for the new one. Every exhibition checklist on the same stores follows.
     */
    async startNextExhibition(id: string, input: StartNextExhibitionInput, actorId: string) {
        const [definition] = await db.select({ id: checklistDefinitions.id, exhibitionRanges: checklistDefinitions.exhibitionRanges })
            .from(checklistDefinitions).where(and(eq(checklistDefinitions.id, id), NOT_DELETED)).limit(1)
        if (!definition) throw AppError.notFound("Checklist not found")
        if (!definition.exhibitionRanges?.length) throw AppError.badRequest("This checklist has no exhibition roster")
        const result = startNextExhibitionRanges(definition.exhibitionRanges, orgLocalDate(new Date()), input)
        if ("problem" in result) throw AppError.badRequest(result.problem)
        const storeIds = (await db.select({ storeId: checklistDefinitionStores.storeId }).from(checklistDefinitionStores)
            .where(eq(checklistDefinitionStores.definitionId, id))).map((r) => r.storeId)
        const { definitions } = storeIds.length ? await this.exhibitionRosterFor(storeIds) : { definitions: [] }
        const targets = definitions.filter((d) => d.hasRoster || d.id === id)
        return this.saveRoster(targets, storeIds, result.ranges, actorId)
    },

    async saveRoster(definitions: { id: string; name: string; isActive: boolean }[], storeIds: string[], exhibitionRanges: ExhibitionRange[], actorId: string) {
        const now = new Date()
        const applied: { id: string; name: string }[] = []
        const bounds = scheduleBounds({ recurrence: "DAILY", startDate: now.toISOString(), exhibitionRanges })
        const rosterOf = (id: string) => db.select({
            version: checklistDefinitions.version,
            startDate: checklistDefinitions.startDate,
            endDate: checklistDefinitions.endDate,
            exhibitionRanges: checklistDefinitions.exhibitionRanges,
        }).from(checklistDefinitions).where(eq(checklistDefinitions.id, id)).limit(1)
        for (const target of definitions) {
            const [before] = await rosterOf(target.id)
            await db.update(checklistDefinitions).set({
                ...bounds,
                version: sql`${checklistDefinitions.version} + 1`,
                updatedAt: now,
            }).where(eq(checklistDefinitions.id, target.id))
            const [after] = await rosterOf(target.id)
            await refreshLiveRuns(target, now)
            await auditService.record({ entityType: "ChecklistDefinition", entityId: target.id, action: "UPDATE", actorId, before, after })
            applied.push({ id: target.id, name: target.name })
        }
        emitToStores("checklist-definition:updated", storeIds, { definitionId: applied[0]?.id ?? null })
        return { applied, exhibitionRanges }
    },

    /** Every other checklist that runs as often as this one, with the stores it is in and the departments that fill it. */
    async siblingsOf(id: string) {
        const [source] = await db.select({ recurrence: checklistDefinitions.recurrence }).from(checklistDefinitions).where(and(eq(checklistDefinitions.id, id), NOT_DELETED)).limit(1)
        if (!source) throw AppError.notFound("Checklist not found")
        const isSibling = and(eq(checklistDefinitions.recurrence, source.recurrence), ne(checklistDefinitions.id, id), NOT_DELETED)
        const [definitions, storeLinks, departmentLinks] = await Promise.all([
            db.select({ id: checklistDefinitions.id, name: checklistDefinitions.name, isActive: checklistDefinitions.isActive })
                .from(checklistDefinitions).where(isSibling).orderBy(asc(checklistDefinitions.name), asc(checklistDefinitions.id)),
            db.select({ definitionId: checklistDefinitionStores.definitionId, linkedId: checklistDefinitionStores.storeId })
                .from(checklistDefinitionStores)
                .innerJoin(checklistDefinitions, eq(checklistDefinitions.id, checklistDefinitionStores.definitionId))
                .where(isSibling),
            db.selectDistinct({ definitionId: checklistDefinitionAssignees.definitionId, linkedId: users.departmentId })
                .from(checklistDefinitionAssignees)
                .innerJoin(checklistDefinitions, eq(checklistDefinitions.id, checklistDefinitionAssignees.definitionId))
                .innerJoin(users, eq(users.id, checklistDefinitionAssignees.userId))
                .where(and(isSibling, eq(users.isActive, true), isNotNull(users.departmentId))),
        ])
        const storesOf = groupBy(storeLinks, (l) => l.definitionId)
        const departmentsOf = groupBy(departmentLinks, (l) => l.definitionId)
        return definitions.map((d) => ({
            ...d,
            storeIds: (storesOf.get(d.id) ?? []).map((l) => l.linkedId),
            departmentIds: (departmentsOf.get(d.id) ?? []).map((l) => l.linkedId!),
        }))
    },

    /** Copies the named settings from this saved checklist to the picked ones. Each keeps its own questions, people and stores. */
    async shareSettings(id: string, input: ShareSettingsInput, actorId: string) {
        const [source] = await db.select().from(checklistDefinitions).where(and(eq(checklistDefinitions.id, id), NOT_DELETED)).limit(1)
        if (!source) throw AppError.notFound("Checklist not found")
        const targets = await db.select({ id: checklistDefinitions.id, name: checklistDefinitions.name, isActive: checklistDefinitions.isActive })
            .from(checklistDefinitions)
            .where(and(inArray(checklistDefinitions.id, input.definitionIds), ne(checklistDefinitions.id, id), eq(checklistDefinitions.recurrence, source.recurrence), NOT_DELETED))
        if (!targets.length) throw AppError.badRequest("Those checklists are no longer there. Refresh and pick again.")

        const patch: Partial<DefinitionRow> = {}
        for (const setting of input.settings) if (setting !== "reviewers") Object.assign(patch, SHARED_COLUMNS[setting](source))
        const reviewerIds = input.settings.includes("reviewers")
            ? (await db.select({ userId: checklistDefinitionReviewers.userId }).from(checklistDefinitionReviewers).where(eq(checklistDefinitionReviewers.definitionId, id))).map((r) => r.userId)
            : null

        const now = new Date()
        const applied: { id: string; name: string }[] = []
        const failed: { id: string; name: string }[] = []
        await mapLimit(targets, SHARE_PARALLEL, async (target) => {
            try {
                const before = await sharedStateOf(target.id, Object.keys(patch), !!reviewerIds)
                await db.transaction(async (tx) => {
                    await tx.update(checklistDefinitions).set({ ...patch, version: sql`${checklistDefinitions.version} + 1`, updatedAt: now }).where(eq(checklistDefinitions.id, target.id))
                    if (patch.scoringMode === "POINTS") {
                        await tx.update(checklistDefinitionItems).set({ acceptableAnswers: ["YES"], updatedAt: now }).where(and(
                            eq(checklistDefinitionItems.definitionId, target.id),
                            inArray(checklistDefinitionItems.itemType, ["YES_NO", "PASS_FAIL"]),
                            sql`COALESCE(JSON_LENGTH(${checklistDefinitionItems.acceptableAnswers}), 0) = 0`,
                        ))
                    }
                    if (!reviewerIds) return
                    await tx.delete(checklistDefinitionReviewers).where(eq(checklistDefinitionReviewers.definitionId, target.id))
                    if (reviewerIds.length) await tx.insert(checklistDefinitionReviewers).values(reviewerIds.map((userId) => ({ definitionId: target.id, userId })))
                })
                const after = await sharedStateOf(target.id, Object.keys(patch), !!reviewerIds)
                await refreshLiveRuns(target, now)
                await refreshWaitingRuns(target.id)
                await auditService.record({ entityType: "ChecklistDefinition", entityId: target.id, action: "UPDATE", actorId, before, after: { ...after, copiedFrom: source.name } })
                applied.push({ id: target.id, name: target.name })
            } catch (err) {
                console.error(`[checklistDefinition.shareSettings] could not change ${target.id}`, err)
                failed.push({ id: target.id, name: target.name })
            }
        })
        if (applied.length) {
            const touched = await db.selectDistinct({ storeId: checklistDefinitionStores.storeId }).from(checklistDefinitionStores).where(inArray(checklistDefinitionStores.definitionId, applied.map((a) => a.id)))
            emitToStores("checklist-definition:updated", touched.map((t) => t.storeId), { definitionId: id })
        }
        return { applied, failed }
    },

    async setActive(id: string, input: SetChecklistDefinitionActiveInput, actorId: string) {
        const [existing] = await db.select({ id: checklistDefinitions.id, recurrence: checklistDefinitions.recurrence }).from(checklistDefinitions).where(and(eq(checklistDefinitions.id, id), NOT_DELETED)).limit(1)
        if (!existing) throw AppError.notFound("Checklist not found")
        if (input.isActive && existing.recurrence === "ONE_TIME") {
            if (await hasRuns(id)) throw AppError.badRequest("This one-time checklist has already run. Duplicate it to run it again.")
        }
        if (input.isActive) {
            const assigned = await db.select({ userId: checklistDefinitionAssignees.userId }).from(checklistDefinitionAssignees).where(eq(checklistDefinitionAssignees.definitionId, id))
            if ((await countActiveUsers(assigned.map((a) => a.userId))) === 0) throw AppError.badRequest("Nobody active is assigned to fill this checklist in yet. Edit it, add the people, and it goes live by itself.")
        }
        await db.update(checklistDefinitions).set({ isActive: input.isActive, updatedAt: new Date() }).where(eq(checklistDefinitions.id, id))
        try {
            if (!input.isActive) {
                await dropUntouchedCurrentRunsFor(id)
            } else {
                const definition = await loadDefinitionForGeneration(id)
                if (definition) await generateInstanceForDefinition(definition, new Date())
                await clearSummariesForDefinition(id)
            }
        } catch (err) {
            console.error(`[checklistDefinition.setActive] ${id} switched, but its current runs were not updated`, err)
        }
        const updated = await this.getById(id)
        await auditService.record({ entityType: "ChecklistDefinition", entityId: id, action: input.isActive ? "ACTIVATE" : "DEACTIVATE", actorId, after: updated })
        emitToStores("checklist-definition:updated", updated.storeIds, { definitionId: id })
        return updated
    },

    async remove(id: string, actorId: string) {
        const existing = await this.getById(id).catch(() => null)
        if (!existing) throw AppError.notFound("Checklist not found")
        const deletedAt = new Date()
        await db.update(checklistDefinitions).set({ deletedAt, updatedAt: deletedAt }).where(eq(checklistDefinitions.id, id))
        await auditService.record({ entityType: "ChecklistDefinition", entityId: id, action: "DELETE", actorId, before: existing })
        emitToStores("checklist-definition:deleted", existing.storeIds, { definitionId: id })
        return existing
    },

    async restore(id: string, actorId: string) {
        const [row] = await db.select({ id: checklistDefinitions.id }).from(checklistDefinitions)
            .where(and(eq(checklistDefinitions.id, id), isNotNull(checklistDefinitions.deletedAt))).limit(1)
        if (!row) throw AppError.notFound("That checklist is not deleted")
        await db.update(checklistDefinitions).set({ deletedAt: null, updatedAt: new Date() }).where(eq(checklistDefinitions.id, id))
        const restored = await this.getById(id)
        await refreshLiveRuns(restored, new Date())
        await auditService.record({ entityType: "ChecklistDefinition", entityId: id, action: "RESTORE", actorId, after: restored })
        emitToStores("checklist-definition:updated", restored.storeIds, { definitionId: id })
        return restored
    },
}
