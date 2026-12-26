import { scheduleJob } from '../utils/jobTracker.js';
import { isDuplicateEntryError } from '../utils/dbErrors.js';
import { createId } from "@paralleldrive/cuid2"
import { eq, and, inArray, notInArray, asc, lte, gte, gt, isNull, ne, or, sql } from "drizzle-orm"
import { db } from "../config/db.js"
import {
    checklistDefinitions,
    checklistDefinitionStores,
    checklistDefinitionAssignees,
    checklistDefinitionReviewers,
    checklistDefinitionItems,
    checklistDefinitionItemAuditUsers,
    checklistInstances,
    checklistInstanceAssignees,
    checklistInstanceReviewers,
    checklistInstanceItems,
    checklistInstanceImages,
    checklistInstanceItemSubmissions,
    checklistInstanceItemSubmissionAccessories,
    checklistInstanceItemSubmissionImages,
    users,
    departments,
    stores,
} from "../db/schema/index.js"
import { effectiveWeekOff } from "../modules/users/orgWeekOff.js"
import { MAX_EARLY_LATE_DAYS, type ChecklistExhibitionReset, type ChecklistRecurrence, type ChecklistResponseMode, type ChecklistScoringMode } from "../db/schema/checklistDefinition.js"
import { applyDepartmentPolicy, naCommentRequiredFor } from "../modules/checklistDefinitions/departmentPolicy.js"
import type { Gender } from "../db/schema/core.js"
import { getCurrentPeriod, getOpenCycle, getUpcomingPeriod, type Period } from "../utils/period.js"
import { env } from "../config/env.js"
import { emitChecklistEvent } from "../sockets/checklistEvent.js"
import { syncVerificationStatus, dropChecklistSummaries, deadlineExpr, localNowExpr } from "../modules/checklistInstances/checklistInstance.service.js"
import { leaveUserIdsOn } from "../modules/leave/leaveLookup.js"
import { exhibitionTitle, firstWorkingDate, holidayApplies, isInExhibitions, isPastEndDate, isScheduledDay, missingIds, storesWithoutAssigneesOn, workingPeople, type ExhibitionRange } from "../modules/scores/workingDayRules.js"
import { isOvernightWindow, runDayWindowFor, runHeadWindowFor, staysOpenFor, windowTimesFor } from "../modules/checklistDefinitions/lateWindow.js"
import { orgLocalDate } from "../modules/checklistInstances/checklistReportRange.js"
import { loadExtraDays, loadHolidays, withSubDepartments, type HolidayRule } from "../modules/scores/offDayRules.js"
import { runDeadlineMs } from "../modules/checklistInstances/checklistRunEnd.js"
import { runClosingSql } from "../modules/checklistInstances/checklistMissedRun.js"
import { exhibitionSpan, planDailyExhibitionRuns, planExhibitionRuns, type PlanRun } from "../modules/checklistInstances/exhibitionRunPlan.js"
import { groupBy, groupValues } from "../utils/groupBy.js"

/** `earlyDays` comes with a period that is open all week or month: how long before its due day it opens. */
type RunPeriod = Period & { earlyDays?: number }

const timeWindowFor = (definition: Pick<GenerationDefinition, "recurrence" | "opensTime" | "cutoffTime" | "lateUntilTime" | "earlyDays" | "lateDays" | "staysOpen" | "isCritical" | "headGraceDays">, period: RunPeriod) => {
    const staysOpen = staysOpenFor(definition.recurrence, definition)
    return {
        ...windowTimesFor(definition.recurrence, definition),
        ...runDayWindowFor(definition.recurrence, staysOpen ? { earlyDays: period.earlyDays ?? definition.earlyDays, lateDays: 0 } : definition),
        ...runHeadWindowFor(definition.recurrence, definition),
        staysOpen,
    }
}

const GENERATOR_BATCH_SIZE = 500;

type GenerationItem = {
    id: string
    label: string
    order: number
    floor: string | null
    section: string | null
    sectionOwnerId: string | null
    requiredImageCount: number
    maxImageCount: number | null
    requiresLivePhoto: boolean
    referenceImageUrl: string | null
    isCritical: boolean
    allowNotApplicable: boolean
    /** Set by the department and store N/A rules; a reason is needed when absent. */
    naCommentRequired?: boolean
    itemType: (typeof checklistDefinitionItems.$inferSelect)["itemType"]
    accessories: string[] | null
    accessoriesFemale: string[] | null
    accessoriesMale: string[] | null
    accessoriesByType: Record<string, string[]> | null
    criticalAccessories: string[] | null
    accessoryPoints: Record<string, number> | null
    auditPhotoOnlyOnMiss: boolean
    numberEntryUnit: string | null
    numberEntryMin: number | null
    numberEntryMax: number | null
    ratingScale: number | null
    options: string[] | null
    gpsTargetLat: number | null
    gpsTargetLng: number | null
    gpsRadiusMeters: number | null
    signatureLabels: string[] | null
    qrExpectedValue: string | null
    cashExpectedAmount: number | null
    acceptableAnswers: string[] | null
    acceptableMin: number | null
    acceptableMax: number | null
    yesActions: (typeof checklistDefinitionItems.$inferSelect)["yesActions"]
    noActions: (typeof checklistDefinitionItems.$inferSelect)["noActions"]
    auditUserIds: string[]
}

export type GenerationDefinition = {
    id: string
    name: string
    recurrence: ChecklistRecurrence
    scoringMode: ChecklistScoringMode
    startDate: Date
    opensTime: string | null
    cutoffTime: string | null
    lateUntilTime: string | null
    earlyDays: number
    lateDays: number
    staysOpen: boolean
    isCritical: boolean
    headGraceDays: number
    activeWeekdays: number[] | null
    occurrenceDays: number[] | null
    endDate: Date | null
    exhibitionRanges: ExhibitionRange[] | null
    exhibitionReset: ChecklistExhibitionReset
    includeOnLeave: boolean
    responseMode: ChecklistResponseMode
    storeIds: string[]
    assigneeIds: string[]
    reviewerIds: string[]
    items: GenerationItem[]
}

export const loadDefinitionForGeneration = async (definitionId: string): Promise<GenerationDefinition | null> =>
    (await loadDefinitionsForGeneration([definitionId])).get(definitionId) ?? null

export const loadDefinitionsForGeneration = async (definitionIds: string[]): Promise<Map<string, GenerationDefinition>> => {
    const result = new Map<string, GenerationDefinition>()
    if (!definitionIds.length) return result

    const rows = await db.select().from(checklistDefinitions).where(and(inArray(checklistDefinitions.id, definitionIds), isNull(checklistDefinitions.deletedAt)))
    const storeLinks = await db.select({ definitionId: checklistDefinitionStores.definitionId, storeId: checklistDefinitionStores.storeId })
        .from(checklistDefinitionStores)
        .where(inArray(checklistDefinitionStores.definitionId, definitionIds))
    const assigneeLinks = await db.select({ definitionId: checklistDefinitionAssignees.definitionId, userId: checklistDefinitionAssignees.userId })
        .from(checklistDefinitionAssignees)
        .innerJoin(users, eq(users.id, checklistDefinitionAssignees.userId))
        .where(and(inArray(checklistDefinitionAssignees.definitionId, definitionIds), eq(users.isActive, true)))
    const reviewerLinks = await db.select({ definitionId: checklistDefinitionReviewers.definitionId, userId: checklistDefinitionReviewers.userId })
        .from(checklistDefinitionReviewers)
        .innerJoin(users, eq(users.id, checklistDefinitionReviewers.userId))
        .where(and(inArray(checklistDefinitionReviewers.definitionId, definitionIds), eq(users.isActive, true)))

    const itemRows = await db.select().from(checklistDefinitionItems)
        .where(inArray(checklistDefinitionItems.definitionId, definitionIds))
        .orderBy(asc(checklistDefinitionItems.order))
    const itemIds = itemRows.map((i) => i.id)
    const auditLinks = itemIds.length
        ? await db.select().from(checklistDefinitionItemAuditUsers).where(inArray(checklistDefinitionItemAuditUsers.itemId, itemIds))
        : []
    const auditUserIdsByItem = new Map<string, string[]>()
    for (const link of auditLinks) {
        const list = auditUserIdsByItem.get(link.itemId) ?? []
        list.push(link.userId)
        auditUserIdsByItem.set(link.itemId, list)
    }

    const groupBy = <T,>(rows: T[], key: (row: T) => string): Map<string, T[]> => {
        const map = new Map<string, T[]>()
        for (const row of rows) {
            const list = map.get(key(row)) ?? []
            list.push(row)
            map.set(key(row), list)
        }
        return map
    }
    const storesByDef = groupBy(storeLinks, (l) => l.definitionId)
    const assigneesByDef = groupBy(assigneeLinks, (l) => l.definitionId)
    const reviewersByDef = groupBy(reviewerLinks, (l) => l.definitionId)
    const itemsByDef = groupBy(itemRows, (i) => i.definitionId)

    for (const row of rows) {
        result.set(row.id, {
            id: row.id,
            name: row.name,
            recurrence: row.recurrence,
            scoringMode: row.scoringMode,
            startDate: row.startDate,
            // A roster run has no open and close times: it stays open to the end of its last day, the exhibition's or its own.
            opensTime: row.exhibitionRanges?.length ? null : row.opensTime,
            cutoffTime: row.exhibitionRanges?.length ? null : row.cutoffTime,
            lateUntilTime: row.exhibitionRanges?.length ? null : row.lateUntilTime,
            earlyDays: row.earlyDays,
            lateDays: row.lateDays,
            staysOpen: row.staysOpen,
            isCritical: row.isCritical,
            headGraceDays: row.headGraceDays,
            activeWeekdays: row.activeWeekdays ?? null,
            occurrenceDays: row.occurrenceDays ?? null,
            endDate: row.endDate ?? null,
            exhibitionRanges: row.exhibitionRanges?.length ? row.exhibitionRanges : null,
            exhibitionReset: row.exhibitionReset,
            includeOnLeave: row.includeOnLeave,
            responseMode: row.responseMode,
            storeIds: (storesByDef.get(row.id) ?? []).map((l) => l.storeId),
            assigneeIds: (assigneesByDef.get(row.id) ?? []).map((l) => l.userId),
            reviewerIds: (reviewersByDef.get(row.id) ?? []).map((l) => l.userId),
            items: (itemsByDef.get(row.id) ?? []).map((item) => ({ ...item, auditUserIds: auditUserIdsByItem.get(item.id) ?? [] })),
        })
    }
    return result
}

const periodRoster = (definition: { exhibitionRanges?: ExhibitionRange[] | null; exhibitionReset?: ChecklistExhibitionReset }) =>
    definition.exhibitionReset === "DAILY" ? null : definition.exhibitionRanges ?? null

/** The period a day falls in: its own due day, or the whole week or month for a checklist that stays open. */
const currentPeriodOf = (definition: GenerationDefinition, now: Date): RunPeriod | null => {
    const offset = env.CHECKLIST_TIMEZONE_OFFSET_MINUTES
    return staysOpenFor(definition.recurrence, definition)
        ? getOpenCycle(definition.recurrence, definition.startDate, now, offset)
        : getCurrentPeriod(definition.recurrence, definition.startDate, now, offset, definition.occurrenceDays, periodRoster(definition))
}

/** The next period when it is already open early. One that stays open never opens ahead of its first day. */
const upcomingPeriodOf = (definition: GenerationDefinition, now: Date): RunPeriod | null =>
    staysOpenFor(definition.recurrence, definition)
        ? null
        : getUpcomingPeriod(definition.recurrence, definition.startDate, now, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES, definition.earlyDays, definition.occurrenceDays, periodRoster(definition))

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

const stampPeople = async (tx: Tx, instanceId: string, definition: GenerationDefinition) => {
    if (definition.assigneeIds.length) {
        await tx.insert(checklistInstanceAssignees).values(
            definition.assigneeIds.map((userId) => ({ instanceId, userId })),
        )
    }
    if (definition.reviewerIds.length) {
        await tx.insert(checklistInstanceReviewers).values(
            definition.reviewerIds.map((userId) => ({ instanceId, userId })),
        )
    }
}

export const defaultAcceptableAnswers = (item: Pick<GenerationItem, "itemType" | "acceptableAnswers">): string[] | null =>
    item.acceptableAnswers?.length ? item.acceptableAnswers : item.itemType === "YES_NO" || item.itemType === "PASS_FAIL" ? ["YES"] : item.acceptableAnswers

const definitionConfig = (item: GenerationItem) => ({
    floor: item.floor ?? null,
    sectionOwnerId: item.sectionOwnerId ?? null,
    requiredImageCount: item.requiredImageCount,
    maxImageCount: item.maxImageCount,
    requiresLivePhoto: item.requiresLivePhoto,
    referenceImageUrl: item.referenceImageUrl ?? null,
    isCritical: item.isCritical,
    allowNotApplicable: item.allowNotApplicable,
    naCommentRequired: item.naCommentRequired ?? true,
    auditPhotoOnlyOnMiss: item.itemType === "AUDIT" && item.auditPhotoOnlyOnMiss,
    accessories: item.accessories ?? [],
    numberEntryUnit: item.numberEntryUnit,
    numberEntryMin: item.numberEntryMin,
    numberEntryMax: item.numberEntryMax,
    ratingScale: item.ratingScale,
    options: item.options,
    gpsTargetLat: item.gpsTargetLat,
    gpsTargetLng: item.gpsTargetLng,
    gpsRadiusMeters: item.gpsRadiusMeters,
    signatureLabels: item.signatureLabels,
    qrExpectedValue: item.qrExpectedValue,
    cashExpectedAmount: item.cashExpectedAmount,
    acceptableAnswers: defaultAcceptableAnswers(item),
    acceptableMin: item.acceptableMin,
    acceptableMax: item.acceptableMax,
    yesActions: item.yesActions,
    noActions: item.noActions,
})

export const accessoriesForPerson = (
    item: Pick<GenerationItem, "accessories" | "accessoriesFemale" | "accessoriesMale" | "accessoriesByType">,
    person: { gender: Gender | null; dressTypeId: string | null },
): string[] => {
    const byType = person.dressTypeId ? item.accessoriesByType?.[person.dressTypeId] : null
    if (Array.isArray(byType) && byType.length) return byType
    const specific = person.gender === "FEMALE" ? item.accessoriesFemale : person.gender === "MALE" ? item.accessoriesMale : null
    return specific?.length ? specific : (item.accessories ?? [])
}

type PersonLook = { gender: Gender | null; dressTypeId: string | null }

export const isCriticalAccessory = (item: { criticalAccessories?: string[] | null }, name: string): boolean =>
    !!item.criticalAccessories?.includes(name)

export const accessoryPointsFor = (item: { accessoryPoints?: Record<string, number> | null }, name: string): number => {
    const value = item.accessoryPoints?.[name]
    return typeof value === "number" && Number.isInteger(value) && value >= 1 ? Math.min(value, 100) : 1
}

export const accessoryRowFor = (item: { criticalAccessories?: string[] | null; accessoryPoints?: Record<string, number> | null }, submissionId: string, name: string) => ({
    id: createId(),
    submissionId,
    name,
    checked: false,
    isCritical: isCriticalAccessory(item, name),
    points: accessoryPointsFor(item, name),
})

type ListSource = Parameters<typeof accessoriesForPerson>[0]

export const typeHasList = (item: Pick<ListSource, "accessoriesByType">, dressTypeId: string | null | undefined): dressTypeId is string => {
    if (!dressTypeId) return false
    const list = item.accessoriesByType?.[dressTypeId]
    return Array.isArray(list) && list.length > 0
}

export const loadAuditListSource = async (definitionItemId: string, executor: Pick<typeof db, "select"> = db): Promise<(ListSource & { criticalAccessories: string[] | null; accessoryPoints: Record<string, number> | null }) | null> => {
    const [row] = await executor.select({
        accessories: checklistDefinitionItems.accessories,
        accessoriesFemale: checklistDefinitionItems.accessoriesFemale,
        accessoriesMale: checklistDefinitionItems.accessoriesMale,
        accessoriesByType: checklistDefinitionItems.accessoriesByType,
        criticalAccessories: checklistDefinitionItems.criticalAccessories,
        accessoryPoints: checklistDefinitionItems.accessoryPoints,
    }).from(checklistDefinitionItems).where(eq(checklistDefinitionItems.id, definitionItemId)).limit(1)
    return row ?? null
}

const peopleOf = async (tx: Tx, userIds: string[]): Promise<Map<string, PersonLook>> => {
    if (!userIds.length) return new Map()
    const rows = await tx.select({ id: users.id, gender: users.gender, dressTypeId: users.dressTypeId }).from(users).where(inArray(users.id, userIds))
    return new Map(rows.map((r) => [r.id, { gender: r.gender, dressTypeId: r.dressTypeId }]))
}

const stampAuditPeople = async (tx: Tx, itemId: string, userIds: string[], item: GenerationItem) => {
    if (!userIds.length) return
    const people = await peopleOf(tx, userIds)
    const drafts = userIds.map((userId) => {
        const person = people.get(userId) ?? { gender: null, dressTypeId: null }
        const dressTypeId = typeHasList(item, person.dressTypeId) ? person.dressTypeId : null
        return { id: createId(), itemId, userId, dressTypeId, look: { gender: person.gender, dressTypeId } }
    })
    await tx.insert(checklistInstanceItemSubmissions).values(drafts.map(({ look: _look, ...row }) => row))
    const accessoryRows = drafts.flatMap((d) =>
        accessoriesForPerson(item, d.look).map((name) => accessoryRowFor(item, d.id, name)),
    )
    if (accessoryRows.length) {
        await tx.insert(checklistInstanceItemSubmissionAccessories).values(accessoryRows)
    }
}

/** Applies the N/A and gallery switches of the run's people's departments and stores to each question. */
const withDepartmentPolicy = async (
    tx: Tx,
    items: GenerationItem[],
    assigneeIds: string[],
): Promise<GenerationItem[]> => {
    if (!items.length) return items
    const people = assigneeIds.length
        ? await tx.select({ departmentId: users.departmentId, storeId: users.storeId }).from(users).where(inArray(users.id, assigneeIds))
        : []
    const departmentIds = [...new Set(people.flatMap((p) => (p.departmentId ? [p.departmentId] : [])))]
    const storeIds = [...new Set(people.flatMap((p) => (p.storeId ? [p.storeId] : [])))]
    const teams = departmentIds.length
        ? await tx.select({
            naAllowed: departments.checklistNaAllowed,
            naCommentRequired: departments.checklistNaCommentRequired,
            galleryAllowed: departments.checklistGalleryAllowed,
        }).from(departments).where(inArray(departments.id, departmentIds))
        : []
    const shops = storeIds.length
        ? await tx.select({ naAllowed: stores.checklistNaAllowed, naCommentRequired: stores.checklistNaCommentRequired })
            .from(stores).where(inArray(stores.id, storeIds))
        : []
    const sources = [...teams, ...shops]
    const policy = {
        naAllowed: sources.some((t) => t.naAllowed),
        galleryAllowed: teams.some((t) => t.galleryAllowed),
        naCommentRequired: naCommentRequiredFor(sources),
    }
    if (!policy.naAllowed && !policy.galleryAllowed && policy.naCommentRequired) return items
    return items.map((item) => applyDepartmentPolicy(item, policy))
}

const stampItems = async (tx: Tx, instanceId: string, items: GenerationItem[]) => {
    if (!items.length) return

    const itemIds = items.map(() => createId())
    await tx.insert(checklistInstanceItems).values(
        items.map((item, index) => ({
            id: itemIds[index],
            label: item.label,
            order: item.order,
            section: item.section,
            itemType: item.itemType,
            definitionItemId: item.id,
            ...definitionConfig(item),
            instanceId,
        })),
    )

    for (const [index, item] of items.entries()) {
        const itemId = itemIds[index]
        if (item.itemType === "AUDIT" && itemId) await stampAuditPeople(tx, itemId, item.auditUserIds, item)
    }
}

const stampInstanceContents = async (tx: Tx, instanceId: string, definition: GenerationDefinition) => {
    await stampPeople(tx, instanceId, definition)
    const items = await withDepartmentPolicy(tx, definition.items, definition.assigneeIds)
    await stampItems(tx, instanceId, items)
}

export type RunScope = { key: string; assigneeIds: string[]; title: string }

const scopedTitle = (name: string, label: string) => `${name} · ${label}`.slice(0, 191)

// A checklist on several stores gives each store's copy only that store's own staff. People with no store, or a store the
// checklist doesn't cover, used to be added to every store's copy, so one person saw the same checklist once per store.
export const peopleAtStore = <P extends { storeId: string | null }>(people: P[], storeId: string, storeIds: readonly string[]): P[] =>
    storeIds.length > 1 ? people.filter((p) => p.storeId === storeId) : people

export const buildScopeResolver = async (definition: GenerationDefinition): Promise<(storeId: string) => RunScope[]> => {
    const multiStore = definition.storeIds.length > 1
    if (definition.responseMode === "SHARED" && !multiStore) {
        return () => [{ key: "", assigneeIds: definition.assigneeIds, title: definition.name }]
    }
    const people = definition.assigneeIds.length
        ? await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName, departmentId: users.departmentId, storeId: users.storeId })
            .from(users).where(and(inArray(users.id, definition.assigneeIds), eq(users.isActive, true)))
        : []
    const departmentIds = [...new Set(people.map((p) => p.departmentId).filter((id): id is string => !!id))]
    const departmentRows = departmentIds.length
        ? await db.select({ id: departments.id, name: departments.name }).from(departments).where(inArray(departments.id, departmentIds))
        : []
    const departmentName = new Map(departmentRows.map((d) => [d.id, d.name]))

    return (storeId) => {
        const here = peopleAtStore(people, storeId, definition.storeIds)
        if (definition.responseMode === "SHARED") {
            // Nobody picked works at this store: no copy here (it used to fall back to everyone picked, at every store).
            const local = here.map((p) => p.id)
            return local.length ? [{ key: "", assigneeIds: local, title: definition.name }] : []
        }
        if (definition.responseMode === "PER_USER") {
            return here.map((p) => ({
                key: `user:${p.id}`,
                assigneeIds: [p.id],
                title: scopedTitle(definition.name, `${p.firstName}${p.lastName ? ` ${p.lastName}` : ""}`),
            }))
        }
        const byDepartment = groupValues(here, (p) => p.departmentId ?? "none", (p) => p.id)
        return [...byDepartment].map(([key, ids]) => ({
            key: `dept:${key}`,
            assigneeIds: ids,
            title: scopedTitle(definition.name, key === "none" ? "No department" : (departmentName.get(key) ?? "Department")),
        }))
    }
}

const generateInstanceForStore = async (
    definition: GenerationDefinition,
    storeId: string,
    period: RunPeriod,
    now: Date,
    scope: RunScope,
): Promise<{ id: string } | null> => {
    const instanceId = createId()
    try {
        await db.transaction(async (tx) => {
            await tx.insert(checklistInstances).values({
                id: instanceId,
                definitionId: definition.id,
                title: scope.title,
                recurrence: definition.recurrence,
                scoringMode: definition.scoringMode,
                storeId,
                scopeKey: scope.key,
                ...timeWindowFor(definition, period),
                periodKey: period.periodKey,
                periodStart: period.periodStart,
                periodEnd: period.periodEnd,
                generatedAt: now,
            })

            await stampInstanceContents(tx, instanceId, { ...definition, assigneeIds: scope.assigneeIds })
        })
    } catch (err) {
        if (isDuplicateEntryError(err)) return null
        throw err
    }

    return { id: instanceId }
}

const MAX_HOLIDAY_LOOKAHEAD_DAYS = 60

const memoize = <A extends unknown[], R>(keyOf: (...args: A) => string, load: (...args: A) => Promise<R>) => {
    const cache = new Map<string, Promise<R>>()
    return (...args: A): Promise<R> => {
        const key = keyOf(...args)
        const cached = cache.get(key)
        if (cached) return cached
        const pending = load(...args)
        cache.set(key, pending)
        pending.catch(() => cache.delete(key))
        return pending
    }
}

export type WorkCalendar = {
    holidaysBetween: (from: string, to: string) => Promise<HolidayRule[]>
    extrasOn: (dateStr: string) => ReturnType<typeof loadExtraDays>
}

/** `planned` is a holiday as it would be saved, to see what it changes before saving it. */
export const createWorkCalendar = (planned?: HolidayRule): WorkCalendar => ({
    holidaysBetween: memoize((from, to) => `${from}|${to}`, async (from, to) => {
        const saved = await loadHolidays(from, to)
        if (!planned || planned.date < from || planned.date > to) return saved
        return [...saved.filter((h) => h.date !== planned.date), ...await withSubDepartments([planned])]
    }),
    extrasOn: memoize((dateStr) => dateStr, (dateStr) => loadExtraDays(dateStr, dateStr)),
})

// A daily checklist that falls on a holiday is simply skipped that day. A weekly, monthly or other
// multi-day checklist instead moves to the first working day inside its own period (its periodStart/
// periodEnd stay the same, so scores and reports still treat it as that week's/month's run); if every
// day of the period is a holiday it falls back to the old fully-blocked behaviour below.
const applyWorkingDayRules = async (definition: GenerationDefinition, period: Period, calendar: WorkCalendar = createWorkCalendar()): Promise<GenerationDefinition | null> => {
    if (isPastEndDate(period.periodStart, definition.endDate)) return null
    if (!isInExhibitions(period.periodStart, definition.exhibitionRanges)) return null
    // An exhibition runs through holidays, weekly offs and each person's own days off: its run goes to everyone assigned.
    if (definition.exhibitionRanges?.length) {
        if (definition.exhibitionReset === "DAILY" && definition.activeWeekdays && !definition.activeWeekdays.includes(period.periodStart.getUTCDay())) return null
        return { ...definition, name: exhibitionTitle(definition.name, period.periodStart, definition.exhibitionRanges) }
    }
    // Open for days on end and until it is done, so no single day off takes it away from anyone.
    if (!holidayApplies(definition.recurrence) || staysOpenFor(definition.recurrence, definition)) return definition
    const daily = definition.recurrence === "DAILY"
    const periodStartStr = period.periodStart.toISOString().slice(0, 10)
    const lookaheadEnd = new Date(Math.min(period.periodEnd.getTime(), period.periodStart.getTime() + MAX_HOLIDAY_LOOKAHEAD_DAYS * 86_400_000)).toISOString().slice(0, 10)
    const holidayRules = await calendar.holidaysBetween(periodStartStr, daily ? periodStartStr : lookaheadEnd)
    const firstWorking = daily ? null : firstWorkingDate(period.periodStart, period.periodEnd, new Set(holidayRules.map((h) => h.date)))
    const dateStr = daily ? periodStartStr : (firstWorking ?? periodStartStr)
    const holiday = daily ? holidayRules.length > 0 : firstWorking === null
    if (!daily && !holiday) return definition
    const weekday = period.periodStart.getUTCDay()
    const extras = await calendar.extrasOn(dateStr)
    const day = { daily, holiday, weekday, activeWeekdays: definition.activeWeekdays }

    if (!definition.assigneeIds.length) {
        if (isScheduledDay(day)) return definition
        const storeIds = storesWithoutAssigneesOn(definition.storeIds, extras)
        return storeIds.length ? { ...definition, storeIds } : null
    }

    const people = await db.select({ id: users.id, weekOffDays: users.weekOffDays, isActive: users.isActive, departmentId: users.departmentId, storeId: users.storeId })
        .from(users).where(inArray(users.id, definition.assigneeIds))
    const departmentIds = [...new Set(people.flatMap((p) => (p.departmentId ? [p.departmentId] : [])))]
    const storeIds = [...new Set(people.flatMap((p) => (p.storeId ? [p.storeId] : [])))]
    const [departmentOff, storeOff] = await Promise.all([
        departmentIds.length ? db.select({ id: departments.id, days: departments.weekOffDays }).from(departments).where(inArray(departments.id, departmentIds)) : [],
        storeIds.length ? db.select({ id: stores.id, days: stores.weekOffDays }).from(stores).where(inArray(stores.id, storeIds)) : [],
    ])
    const departmentDays = new Map(departmentOff.map((d) => [d.id, d.days]))
    const storeDays = new Map(storeOff.map((s) => [s.id, s.days]))
    const onLeave = definition.includeOnLeave ? new Set<string>() : await leaveUserIdsOn(dateStr, people.map((p) => p.id))
    const working = workingPeople(people, {
        ...day,
        openDepartmentIds: new Set(holidayRules.flatMap((h) => h.openDepartmentIds)),
        extras,
        onLeave,
        offDaysOf: (p) => effectiveWeekOff(p.weekOffDays, p.storeId ? storeDays.get(p.storeId) : null, p.departmentId ? departmentDays.get(p.departmentId) : null),
    })
    const workingIds = new Set(working.map((p) => p.id))
    const assigneeIds = definition.assigneeIds.filter((id) => workingIds.has(id))
    if (!assigneeIds.length) return null
    if (assigneeIds.length === definition.assigneeIds.length) return definition
    const activePeople = people.filter((p) => p.isActive)
    const liveStoreIds = definition.storeIds.length > 1
        ? definition.storeIds.filter((s) => peopleAtStore(working, s, definition.storeIds).length > 0 || peopleAtStore(activePeople, s, definition.storeIds).length === 0)
        : definition.storeIds
    return liveStoreIds.length ? { ...definition, assigneeIds, storeIds: liveStoreIds } : null
}

type DayPlan = { definition: GenerationDefinition; storeIds: Set<string>; scopesAt: (storeId: string) => RunScope[] }

/** Every repeating run that starts on a day, and what its checklist would create for that day under this calendar. */
const loadDayPlans = async (dateStr: string, calendar: WorkCalendar) => {
    const dayStart = new Date(`${dateStr}T00:00:00.000Z`)
    const runs = await db.select().from(checklistInstances)
        .where(and(ne(checklistInstances.recurrence, "ONE_TIME"), eq(checklistInstances.periodStart, dayStart)))
    const plans = new Map<string, DayPlan>()
    const definitions = await loadDefinitionsForGeneration([...new Set(runs.map((r) => r.definitionId))])
    const fakePeriod = { periodKey: dateStr, periodStart: dayStart, periodEnd: dayStart } as Period
    for (const [id, definition] of definitions) {
        // Use the definition's real period (not just this one day) so a weekly/monthly run isn't
        // dropped just because the holiday landed on its periodStart day — applyWorkingDayRules can
        // still find a later working day inside that same real period.
        const realPeriod = currentPeriodOf(definition, dayStart) ?? fakePeriod
        const working = await applyWorkingDayRules(definition, realPeriod, calendar)
        if (working) plans.set(id, { definition, storeIds: new Set(working.storeIds), scopesAt: await buildScopeResolver(working) })
    }
    /** The run's own copy in the plan, or nothing when nobody works on it that day. */
    const scopeOf = (run: Pick<RunRow, "definitionId" | "storeId" | "scopeKey">): RunScope | undefined => {
        const plan = plans.get(run.definitionId)
        return plan?.storeIds.has(run.storeId) ? plan.scopesAt(run.storeId).find((sc) => sc.key === run.scopeKey) : undefined
    }
    return { runs, plans, scopeOf }
}

/**
 * Lines a day's runs up with who works that day. A run nobody works on goes away unless someone started it. A daily
 * run whose people changed goes away too while the day can still be made again, so the generator remakes it for the
 * right people; on a past day only the people who were off come off it. A run someone who works has started stays, but
 * without the people who are off and answered nothing on it, so it never counts as missed for them.
 */
export const dropRunsNoLongerWorkingOn = async (dateStr: string): Promise<number> => {
    const { runs, plans, scopeOf } = await loadDayPlans(dateStr, createWorkCalendar())
    const canRemake = dateStr >= orgLocalDate(Date.now())

    let removed = 0
    const affected = new Set<string>()
    for (const { id, storeId, definitionId, recurrence, scopeKey } of runs) {
        const scope = scopeOf({ definitionId, storeId, scopeKey })
        if (scope && recurrence !== "DAILY") continue
        try {
            const outcome = await db.transaction(async (tx) => {
                const [row] = await tx.select().from(checklistInstances).where(eq(checklistInstances.id, id)).for("update").limit(1)
                if (!row) return "kept"
                const links = (await tx.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees)
                    .where(eq(checklistInstanceAssignees.instanceId, id))).map((l) => l.userId)
                const assigned = new Set(plans.get(definitionId)?.definition.assigneeIds)
                const working = new Set(scope?.assigneeIds)
                const off = links.filter((userId) => assigned.has(userId) && !working.has(userId))
                const missing = missingIds(working, links)
                if (scope && (row.deletedAt || (!off.length && !(canRemake && missing.length)))) return "kept"
                const started = await runHasProgress(tx, row)
                if (started && (!scope || row.verificationStatus !== "NOT_SUBMITTED" || !links.some((userId) => working.has(userId)))) return "kept"
                if (scope && (started || !canRemake)) {
                    const answered = started ? await answeredOnRun(tx, id) : new Set<string>()
                    const leaving = off.filter((userId) => !answered.has(userId))
                    if (!leaving.length) return "kept"
                    for (const userId of links) affected.add(userId)
                    await tx.delete(checklistInstanceAssignees).where(and(eq(checklistInstanceAssignees.instanceId, id), inArray(checklistInstanceAssignees.userId, leaving)))
                    return "trimmed"
                }
                for (const userId of links) affected.add(userId)
                await tx.delete(checklistInstances).where(eq(checklistInstances.id, id))
                return scope ? "remade" : "removed"
            })
            if (outcome === "removed") removed++
            if (outcome !== "kept") emitChecklistEvent("checklist-instance:updated", { storeId }, { instanceId: id })
        } catch (err) {
            console.error(`Removing off-day run ${id} failed:`, err)
        }
    }
    if (affected.size) await dropChecklistSummaries([...affected]).catch((err) => console.error("Clearing checklist summary cache after an off-day change failed:", err))
    return removed
}

export const previousOvernightPeriod = (
    definition: Pick<GenerationDefinition, "recurrence" | "startDate" | "opensTime" | "cutoffTime" | "occurrenceDays"> & { exhibitionRanges?: ExhibitionRange[] | null; exhibitionReset?: ChecklistExhibitionReset },
    now: Date,
    offsetMinutes: number,
): Period | null => {
    if (definition.recurrence !== "DAILY" || !isOvernightWindow(definition.opensTime, definition.cutoffTime)) return null
    const previous = getCurrentPeriod(definition.recurrence, definition.startDate, new Date(now.getTime() - 24 * 60 * 60 * 1000), offsetMinutes, definition.occurrenceDays, periodRoster(definition))
    if (!previous) return null
    const deadline = runDeadlineMs({ periodStart: previous.periodStart, periodEnd: previous.periodEnd, cutoffTime: definition.cutoffTime, opensTime: definition.opensTime }, offsetMinutes)
    return deadline > now.getTime() ? previous : null
}

export const generateInstanceForDefinition = async (definition: GenerationDefinition, now: Date, calendar: WorkCalendar = createWorkCalendar()): Promise<{ id: string }[]> => {
    const current = currentPeriodOf(definition, now)
    const previous = previousOvernightPeriod(definition, now, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES)
    const periods = [
        current,
        upcomingPeriodOf(definition, now),
        previous && previous.periodKey !== current?.periodKey ? previous : null,
    ].filter((p): p is RunPeriod => p !== null)
    // Exhibition runs made ahead of their first day (earlier releases did that) go away until the day comes, unless started.
    if (definition.exhibitionRanges?.length) {
        await dropUntouchedCurrentRunsFor(definition.id, now, periods.map((p) => p.periodKey))
            .catch((err) => console.error(`Clearing early exhibition runs of definition ${definition.id} failed:`, err))
    }
    const created: { id: string }[] = []
    for (const period of periods) created.push(...await generateForPeriod(definition, period, now, calendar))
    return created
}

const WAITING_STATUSES = ["NOT_SUBMITTED", "REJECTED"] as const

/** Still to be submitted, and still open for it. */
const waitingRunSql = and(
    isNull(checklistInstances.deletedAt),
    inArray(checklistInstances.verificationStatus, [...WAITING_STATUSES]),
    or(eq(checklistInstances.staysOpen, true), sql`${runClosingSql} > ${localNowExpr}`),
)

/**
 * The copies of a checklist that stays open whose next run has to wait: an earlier one is still to be submitted, or
 * was only finished inside this week or month. Finished counts from the first time, so redoing one that was sent back
 * doesn't cost the next.
 */
const heldBackCopies = async (definition: GenerationDefinition, period: Period, now: Date): Promise<Set<string>> => {
    const offset = env.CHECKLIST_TIMEZONE_OFFSET_MINUTES
    const cycle = staysOpenFor(definition.recurrence, definition) ? getOpenCycle(definition.recurrence, definition.startDate, now, offset) : null
    if (!cycle) return new Set()
    const opened = new Date(cycle.firstDay.getTime() - offset * 60_000)
    const { completedFirstAt, submittedAt } = checklistInstances
    const rows = await db.select({ storeId: checklistInstances.storeId, scopeKey: checklistInstances.scopeKey }).from(checklistInstances).where(and(
        eq(checklistInstances.definitionId, definition.id),
        ne(checklistInstances.periodKey, period.periodKey),
        isNull(checklistInstances.deletedAt),
        or(waitingRunSql, gte(completedFirstAt, opened), and(isNull(completedFirstAt), gte(submittedAt, opened))),
    ))
    return new Set(rows.map((r) => `${r.storeId}|${r.scopeKey}`))
}

const generateForPeriod = async (definition: GenerationDefinition, period: RunPeriod, now: Date, calendar: WorkCalendar): Promise<{ id: string }[]> => {
    if (!definition.storeIds.length) return []

    const working = await applyWorkingDayRules(definition, period, calendar)
    if (!working) return []
    definition = working

    const alreadyGeneratedRows = await db.select()
        .from(checklistInstances)
        .where(and(
            eq(checklistInstances.definitionId, definition.id),
            inArray(checklistInstances.storeId, definition.storeIds),
            eq(checklistInstances.periodKey, period.periodKey),
        ))
    const alreadyGenerated = new Set(alreadyGeneratedRows.map((r) => `${r.storeId}|${r.scopeKey}`))
    const [scopesAt, heldBack] = await Promise.all([buildScopeResolver(definition), heldBackCopies(definition, period, now)])

    for (const row of alreadyGeneratedRows) {
        if (row.deletedAt && scopesAt(row.storeId).some((sc) => sc.key === row.scopeKey)) {
            console.warn(`Checklist run ${row.id} for definition ${definition.id}, store ${row.storeId}, period ${period.periodKey} is in the recycle bin, so no new run is generated for it. Restore it from the recycle bin to show it.`)
        }
    }

    const startedElsewhere = new Set<string>()
    const stale = alreadyGeneratedRows.filter((r) => !scopesAt(r.storeId).some((sc) => sc.key === r.scopeKey))
    if (stale.length) {
        await db.transaction(async (tx) => {
            for (const row of stale) {
                if (!startedElsewhere.has(row.storeId) && await runHasProgress(tx, row)) startedElsewhere.add(row.storeId)
            }
        })
    }

    const created: { id: string }[] = []
    let failedRuns = 0
    for (const storeId of definition.storeIds) {
        if (startedElsewhere.has(storeId)) continue
        for (const scope of scopesAt(storeId)) {
            const copy = `${storeId}|${scope.key}`
            if (alreadyGenerated.has(copy) || heldBack.has(copy)) continue
            try {
                const instance = await generateInstanceForStore(definition, storeId, period, now, scope)
                if (instance) {
                    created.push(instance)
                    emitChecklistEvent("checklist-instance:created", { storeId }, { instanceId: instance.id, definitionId: definition.id })
                }
            } catch (err) {
                failedRuns += 1
                console.error(`Checklist instance generation failed for definition ${definition.id}, store ${storeId}, scope ${scope.key || "shared"}:`, err)
            }
        }
    }

    if (definition.recurrence === "ONE_TIME" && created.length && failedRuns === 0) {
        await db.update(checklistDefinitions).set({ isActive: false, updatedAt: new Date() }).where(eq(checklistDefinitions.id, definition.id))
    }

    return created
}

export type LiveRunsSummary = { refreshed: number; updated: number; kept: number }

const hasValue = (v: unknown) => (typeof v === "string" ? v.trim() !== "" : v != null)

type RunRow = typeof checklistInstances.$inferSelect
type InstanceItemRow = typeof checklistInstanceItems.$inferSelect
type SubmissionRow = typeof checklistInstanceItemSubmissions.$inferSelect

const itemHasAnswer = (i: InstanceItemRow) =>
    i.isDone || i.isNotApplicable
    || hasValue(i.completedAt) || hasValue(i.numericValue) || hasValue(i.booleanAnswer) || hasValue(i.textValue)
    || hasValue(i.dateValue) || hasValue(i.gpsLat) || hasValue(i.gpsLng)
    || hasValue(i.signatureValue) || hasValue(i.secondSignatureValue)
    || hasValue(i.conditionalReasonValue) || hasValue(i.remarks) || hasValue(i.issueId)

const runHasProgress = async (tx: Tx, run: RunRow): Promise<boolean> => {
    if (run.verificationStatus !== "NOT_SUBMITTED" || run.rejectionCount > 0 || run.draftReminderSentAt) return true

    const items = await tx.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, run.id))
    if (items.some(itemHasAnswer)) return true
    if (!items.length) return false
    const itemIds = items.map((i) => i.id)

    const [itemImage] = await tx.select({ id: checklistInstanceImages.id }).from(checklistInstanceImages)
        .where(inArray(checklistInstanceImages.checklistInstanceItemId, itemIds)).limit(1)
    if (itemImage) return true

    const submissions = await tx.select().from(checklistInstanceItemSubmissions)
        .where(inArray(checklistInstanceItemSubmissions.itemId, itemIds))
    if (submissions.some((s) => s.isDone || hasValue(s.remarks) || hasValue(s.completedAt))) return true
    if (!submissions.length) return false
    const submissionIds = submissions.map((s) => s.id)

    const [ticked] = await tx.select({ id: checklistInstanceItemSubmissionAccessories.id }).from(checklistInstanceItemSubmissionAccessories)
        .where(and(
            inArray(checklistInstanceItemSubmissionAccessories.submissionId, submissionIds),
            eq(checklistInstanceItemSubmissionAccessories.checked, true),
        )).limit(1)
    if (ticked) return true

    const [submissionImage] = await tx.select({ id: checklistInstanceItemSubmissionImages.id }).from(checklistInstanceItemSubmissionImages)
        .where(inArray(checklistInstanceItemSubmissionImages.submissionId, submissionIds)).limit(1)
    return !!submissionImage
}

/** Everyone who answered something on a run, on its questions or on their own copy of an audit question. */
const answeredOnRun = async (tx: Tx, instanceId: string): Promise<Set<string>> => {
    const [items, submissions] = await Promise.all([
        tx.select({ completedBy: checklistInstanceItems.completedBy, sentBackFrom: checklistInstanceItems.sentBackFrom })
            .from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, instanceId)),
        tx.select({ userId: checklistInstanceItemSubmissions.userId }).from(checklistInstanceItemSubmissions)
            .innerJoin(checklistInstanceItems, eq(checklistInstanceItems.id, checklistInstanceItemSubmissions.itemId))
            .where(and(eq(checklistInstanceItems.instanceId, instanceId), eq(checklistInstanceItemSubmissions.isDone, true))),
    ])
    return new Set([...items.flatMap((i) => [i.completedBy, i.sentBackFrom]), ...submissions.map((s) => s.userId)].filter((id): id is string => !!id))
}

const normalizeLabel = (label: string) => label.trim().replace(/\s+/g, " ").toLowerCase()

export const matchRunItems = (runItems: InstanceItemRow[], defItems: GenerationItem[]) => {
    const defById = new Map(defItems.map((d) => [d.id, d]))
    const takenDef = new Set<string>()
    const pairs: { run: InstanceItemRow; def: GenerationItem }[] = []
    const leftoverRun: InstanceItemRow[] = []

    for (const run of runItems) {
        const def = run.definitionItemId ? defById.get(run.definitionItemId) : undefined
        if (def && def.itemType === run.itemType && !takenDef.has(def.id)) {
            pairs.push({ run, def })
            takenDef.add(def.id)
        } else {
            leftoverRun.push(run)
        }
    }

    const byWording = new Map<string, GenerationItem[]>()
    for (const def of [...defItems].sort((a, b) => a.order - b.order)) {
        if (takenDef.has(def.id)) continue
        const key = `${def.itemType}::${normalizeLabel(def.label)}`
        const bucket = byWording.get(key)
        if (bucket) bucket.push(def)
        else byWording.set(key, [def])
    }
    const unmatchedRun: InstanceItemRow[] = []
    for (const run of [...leftoverRun].sort((a, b) => a.order - b.order)) {
        const def = byWording.get(`${run.itemType}::${normalizeLabel(run.label)}`)?.shift()
        if (def) {
            pairs.push({ run, def })
            takenDef.add(def.id)
        } else {
            unmatchedRun.push(run)
        }
    }

    return { pairs, unmatchedRun, newDefs: defItems.filter((d) => !takenDef.has(d.id)) }
}

const syncAuditPeople = async (
    tx: Tx,
    itemId: string,
    def: GenerationItem,
    submissions: SubmissionRow[],
    accessoriesBySubmission: Map<string, { id: string; name: string; isCritical: boolean; points: number }[]>,
): Promise<boolean> => {
    const wanted = new Set(def.auditUserIds)
    const haveUsers = new Set(submissions.map((s) => s.userId))
    const people = await peopleOf(tx, submissions.map((s) => s.userId))

    const added = def.auditUserIds.filter((userId) => !haveUsers.has(userId))
    await stampAuditPeople(tx, itemId, added, def)

    const dropped = submissions.filter((s) => !wanted.has(s.userId) && !s.isDone).map((s) => s.id)
    if (dropped.length) {
        await tx.delete(checklistInstanceItemSubmissions).where(inArray(checklistInstanceItemSubmissions.id, dropped))
    }
    const droppedSet = new Set(dropped)
    const remaining = submissions.filter((s) => !droppedSet.has(s.id))

    for (const submission of remaining) {
        if (submission.isDone) continue
        const pickedTypeId = typeHasList(def, submission.dressTypeId) ? submission.dressTypeId : null
        if (pickedTypeId !== submission.dressTypeId) {
            await tx.update(checklistInstanceItemSubmissions).set({ dressTypeId: pickedTypeId, updatedAt: new Date() }).where(eq(checklistInstanceItemSubmissions.id, submission.id))
        }
        const accessoryNames = accessoriesForPerson(def, { gender: people.get(submission.userId)?.gender ?? null, dressTypeId: pickedTypeId })
        const rows = accessoriesBySubmission.get(submission.id) ?? []
        const haveNames = new Set(rows.map((r) => r.name))
        const missing = accessoryNames.filter((name) => !haveNames.has(name))
        if (missing.length) {
            await tx.insert(checklistInstanceItemSubmissionAccessories).values(
                missing.map((name) => accessoryRowFor(def, submission.id, name)),
            )
        }
        for (const flip of [true, false]) {
            const ids = rows.filter((r) => accessoryNames.includes(r.name) && r.isCritical !== flip && isCriticalAccessory(def, r.name) === flip).map((r) => r.id)
            if (ids.length) {
                await tx.update(checklistInstanceItemSubmissionAccessories).set({ isCritical: flip, updatedAt: new Date() }).where(inArray(checklistInstanceItemSubmissionAccessories.id, ids))
            }
        }
        for (const r of rows) {
            if (!accessoryNames.includes(r.name)) continue
            const points = accessoryPointsFor(def, r.name)
            if (r.points !== points) {
                await tx.update(checklistInstanceItemSubmissionAccessories).set({ points, updatedAt: new Date() }).where(eq(checklistInstanceItemSubmissionAccessories.id, r.id))
            }
        }
        const stale = rows.filter((r) => !accessoryNames.includes(r.name)).map((r) => r.id)
        if (stale.length) {
            await tx.delete(checklistInstanceItemSubmissionAccessories).where(inArray(checklistInstanceItemSubmissionAccessories.id, stale))
        }
    }

    return added.length === 0 && remaining.length > 0 && remaining.every((s) => s.isDone)
}

const addMissingAssignees = async (tx: Tx, instanceId: string, userIds: string[]): Promise<string[]> => {
    const linked = await tx.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees)
        .where(eq(checklistInstanceAssignees.instanceId, instanceId))
    const joining = missingIds(userIds, linked.map((l) => l.userId))
    if (joining.length) {
        await tx.insert(checklistInstanceAssignees).values(joining.map((userId) => ({ instanceId, userId })))
    }
    return joining
}

const mergeIntoStartedRun = async (tx: Tx, run: RunRow, working: GenerationDefinition, period: RunPeriod, now: Date) => {
    const runItems = await tx.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, run.id))
    const itemIds = runItems.map((i) => i.id)

    const itemImages = itemIds.length
        ? await tx.select({ itemId: checklistInstanceImages.checklistInstanceItemId }).from(checklistInstanceImages)
            .where(inArray(checklistInstanceImages.checklistInstanceItemId, itemIds))
        : []
    const itemsWithImages = new Set(itemImages.map((r) => r.itemId))

    const submissions = itemIds.length
        ? await tx.select().from(checklistInstanceItemSubmissions).where(inArray(checklistInstanceItemSubmissions.itemId, itemIds))
        : []
    const submissionIds = submissions.map((s) => s.id)
    const accessoryRows = submissionIds.length
        ? await tx.select().from(checklistInstanceItemSubmissionAccessories).where(inArray(checklistInstanceItemSubmissionAccessories.submissionId, submissionIds))
        : []
    const submissionImages = submissionIds.length
        ? await tx.select({ submissionId: checklistInstanceItemSubmissionImages.submissionId }).from(checklistInstanceItemSubmissionImages)
            .where(inArray(checklistInstanceItemSubmissionImages.submissionId, submissionIds))
        : []

    const submissionsByItem: Map<string, SubmissionRow[]> = groupBy(submissions, (s) => s.itemId)
    const accessoriesBySubmission = groupBy(accessoryRows, (a) => a.submissionId)
    const submissionsWithImages = new Set(submissionImages.map((r) => r.submissionId))

    const submissionHasWork = (s: SubmissionRow) =>
        s.isDone || hasValue(s.remarks) || hasValue(s.completedAt)
        || (accessoriesBySubmission.get(s.id) ?? []).some((a) => a.checked) || submissionsWithImages.has(s.id)
    const itemHasWork = (i: InstanceItemRow) =>
        itemHasAnswer(i) || itemsWithImages.has(i.id) || (submissionsByItem.get(i.id) ?? []).some(submissionHasWork)

    const ruledItems = await withDepartmentPolicy(tx, working.items, working.assigneeIds)
    const { pairs, unmatchedRun, newDefs } = matchRunItems(runItems, ruledItems)

    for (const { run: item, def } of pairs) {
        let auditAllDone: boolean | null = null
        if (def.itemType === "AUDIT" && !item.isNotApplicable) {
            auditAllDone = await syncAuditPeople(tx, item.id, def, submissionsByItem.get(item.id) ?? [], accessoriesBySubmission)
        }
        const finished = item.isNotApplicable || (auditAllDone !== null ? auditAllDone : item.isDone)

        const patch: Partial<typeof checklistInstanceItems.$inferInsert> = {
            label: def.label,
            order: def.order,
            section: def.section,
            definitionItemId: def.id,
            updatedAt: now,
        }
        if (!finished) Object.assign(patch, definitionConfig(def))
        if (auditAllDone !== null && auditAllDone !== item.isDone) {
            patch.isDone = auditAllDone
            if (!auditAllDone) { patch.completedAt = null; patch.completedBy = null }
        }
        await tx.update(checklistInstanceItems).set(patch).where(eq(checklistInstanceItems.id, item.id))
    }

    const droppable = unmatchedRun.filter((i) => !itemHasWork(i)).map((i) => i.id)
    if (droppable.length) await tx.delete(checklistInstanceItems).where(inArray(checklistInstanceItems.id, droppable))

    await stampItems(tx, run.id, newDefs)

    await tx.update(checklistInstances).set({
        title: working.name,
        recurrence: working.recurrence,
        scoringMode: working.scoringMode,
        ...timeWindowFor(working, period),
        updatedAt: now,
    }).where(eq(checklistInstances.id, run.id))
    await tx.delete(checklistInstanceAssignees).where(eq(checklistInstanceAssignees.instanceId, run.id))
    await tx.delete(checklistInstanceReviewers).where(eq(checklistInstanceReviewers.instanceId, run.id))
    await stampPeople(tx, run.id, working)
}

const FRESH_RUN_WINDOW = {
    opensTime: null, cutoffTime: null, lateUntilTime: null,
    dueSoonNotifiedAt: null, overdueNotifiedAt: null, lateReminderNotifiedAt: null, lateEndNotifiedAt: null,
} as const

/** How a roster save changed a checklist's runs, for the save summary and the logs. */
export type ExhibitionReconcileSummary = { folded: number; recycled: number; respanned: number }

/**
 * Brings a roster checklist's runs in line with its exhibitions: one run per exhibition, store and scope. A started
 * daily run inside an exhibition becomes that exhibition's run (answers kept), untouched daily runs go to the recycle
 * bin (restorable), and an exhibition run follows its exhibition's dates when they are edited.
 */
export const reconcileExhibitionRuns = async (
    definition: Pick<GenerationDefinition, "id" | "exhibitionRanges">,
    now: Date,
    { liveOnly = false }: { liveOnly?: boolean } = {},
): Promise<ExhibitionReconcileSummary> => {
    const summary: ExhibitionReconcileSummary = { folded: 0, recycled: 0, respanned: 0 }
    // The half-hourly pass only looks at exhibitions still running or ended yesterday; a save or a restart looks at all.
    const yesterday = new Date(now.getTime() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000 - 24 * 60 * 60_000).toISOString().slice(0, 10)
    const ranges = (definition.exhibitionRanges ?? []).filter((r) => !liveOnly || r.end >= yesterday)
    if (!ranges.length) return summary

    const first = ranges.reduce((min, r) => (r.start < min ? r.start : min), ranges[0]!.start)
    const last = ranges.reduce((max, r) => (r.end > max ? r.end : max), ranges[0]!.end)
    const rows = await db.select().from(checklistInstances).where(and(
        eq(checklistInstances.definitionId, definition.id),
        gte(checklistInstances.periodStart, exhibitionSpan({ start: first, end: first }).periodStart),
        lte(checklistInstances.periodStart, exhibitionSpan({ start: last, end: last }).periodStart),
    ))
    if (!rows.length) return summary

    const startKeys = new Set(ranges.map((r) => r.start))
    const inAnExhibition = (day: string) => ranges.some((r) => r.start <= day && day <= r.end)
    const runs: PlanRun[] = []
    for (const row of rows) {
        // Only daily runs inside an exhibition (keyed by a day that is not its first day) need their answers checked;
        // runs between exhibitions are left alone by the plan, so checking them would only cost queries every pass.
        const needsProgress = !row.deletedAt && !startKeys.has(row.periodKey) && inAnExhibition(row.periodKey)
        runs.push({
            id: row.id, storeId: row.storeId, scopeKey: row.scopeKey, periodKey: row.periodKey,
            periodStart: row.periodStart, periodEnd: row.periodEnd, deleted: !!row.deletedAt,
            hasProgress: needsProgress ? await db.transaction((tx) => runHasProgress(tx, row)) : false,
        })
    }

    const localNowMs = now.getTime() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000
    const plan = planExhibitionRuns(ranges, runs, localNowMs)
    const touched = new Map<string, string>()

    for (const { id, range } of plan.respan) {
        await db.update(checklistInstances).set({ ...exhibitionSpan(range), updatedAt: now }).where(eq(checklistInstances.id, id))
        summary.respanned++
        touched.set(id, rows.find((r) => r.id === id)!.storeId)
    }

    for (const { id, range } of plan.rekey) {
        const done = await db.transaction(async (tx) => {
            const [row] = await tx.select().from(checklistInstances).where(eq(checklistInstances.id, id)).for("update").limit(1)
            if (!row || row.deletedAt) return false
            await tx.update(checklistInstances).set({
                periodKey: range.start,
                ...exhibitionSpan(range),
                ...FRESH_RUN_WINDOW,
                updatedAt: now,
            }).where(eq(checklistInstances.id, id))
            return true
        }).catch((err: unknown) => {
            console.error(`Folding daily run ${id} into its exhibition failed:`, err)
            return false
        })
        if (!done) continue
        summary.folded++
        touched.set(id, rows.find((r) => r.id === id)!.storeId)
    }

    const recycled: string[] = []
    for (const id of plan.recycle) {
        // Checked again under a lock: someone may have started it since the plan was made.
        const gone = await db.transaction(async (tx) => {
            const [row] = await tx.select().from(checklistInstances).where(eq(checklistInstances.id, id)).for("update").limit(1)
            if (!row || row.deletedAt || await runHasProgress(tx, row)) return false
            await tx.update(checklistInstances).set({ deletedAt: now, updatedAt: now }).where(eq(checklistInstances.id, id))
            return true
        }).catch((err: unknown) => {
            console.error(`Recycling daily run ${id} inside an exhibition failed:`, err)
            return false
        })
        if (!gone) continue
        recycled.push(id)
        touched.set(id, rows.find((r) => r.id === id)!.storeId)
    }
    summary.recycled = recycled.length

    if (touched.size) {
        await clearSummariesForDefinition(definition.id)
        for (const [instanceId, storeId] of touched) emitChecklistEvent("checklist-instance:updated", { storeId }, { instanceId })
        console.info(`Exhibition runs of definition ${definition.id}: ${summary.folded} folded, ${summary.recycled} recycled, ${summary.respanned} re-spanned`)
    }
    return summary
}

export type DailyExhibitionSummary = { shortened: number; moved: number; removed: number }

export const reconcileDailyExhibitionRuns = async (definition: Pick<GenerationDefinition, "id">, now: Date): Promise<DailyExhibitionSummary> => {
    const summary: DailyExhibitionSummary = { shortened: 0, moved: 0, removed: 0 }
    const localNowMs = now.getTime() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000
    const today = new Date(localNowMs).toISOString().slice(0, 10)
    const spansDays = sql`${checklistInstances.periodEnd} > DATE_ADD(${checklistInstances.periodStart}, INTERVAL 1 DAY)`
    const rows = await db.select().from(checklistInstances).where(and(
        eq(checklistInstances.definitionId, definition.id),
        isNull(checklistInstances.deletedAt),
        or(and(spansDays, gt(checklistInstances.periodEnd, new Date(localNowMs))), eq(checklistInstances.periodKey, today)),
    ))
    if (!rows.some((r) => r.periodEnd.getTime() - r.periodStart.getTime() > 24 * 60 * 60_000)) return summary

    const runs: PlanRun[] = []
    for (const row of rows) {
        runs.push({
            id: row.id, storeId: row.storeId, scopeKey: row.scopeKey, periodKey: row.periodKey,
            periodStart: row.periodStart, periodEnd: row.periodEnd, deleted: false,
            hasProgress: await db.transaction((tx) => runHasProgress(tx, row)),
        })
    }
    const plan = planDailyExhibitionRuns(runs, today, localNowMs)
    const storeOf = new Map(rows.map((r) => [r.id, r.storeId]))
    const touched = new Set<string>()
    const affectedAssignees = new Set<string>()

    for (const id of plan.remove) {
        const gone = await db.transaction(async (tx) => {
            const [row] = await tx.select().from(checklistInstances).where(eq(checklistInstances.id, id)).for("update").limit(1)
            if (!row || row.deletedAt || await runHasProgress(tx, row)) return false
            const links = await tx.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees)
                .where(eq(checklistInstanceAssignees.instanceId, id))
            await tx.delete(checklistInstances).where(eq(checklistInstances.id, id))
            for (const l of links) affectedAssignees.add(l.userId)
            return true
        }).catch((err: unknown) => {
            console.error(`Removing exhibition run ${id} for a daily reset failed:`, err)
            return false
        })
        if (!gone) continue
        summary.removed++
        touched.add(id)
    }

    const respan = async (id: string, fields: Partial<typeof checklistInstances.$inferInsert>, what: string) => {
        const done = await db.update(checklistInstances).set({ ...fields, ...FRESH_RUN_WINDOW, updatedAt: now })
            .where(and(eq(checklistInstances.id, id), isNull(checklistInstances.deletedAt)))
            .then(() => true)
            .catch((err: unknown) => {
                console.error(`${what} exhibition run ${id} for a daily reset failed:`, err)
                return false
            })
        if (done) touched.add(id)
        return done
    }

    for (const id of plan.shorten) {
        const key = rows.find((r) => r.id === id)!.periodKey
        if (await respan(id, { periodEnd: exhibitionSpan({ start: key, end: key }).periodEnd }, "Shortening")) summary.shortened++
    }
    for (const id of plan.moveToToday) {
        if (await respan(id, { periodKey: today, ...exhibitionSpan({ start: today, end: today }) }, "Moving")) summary.moved++
    }

    if (touched.size) {
        if (affectedAssignees.size) await dropChecklistSummaries([...affectedAssignees]).catch((err) => console.error("Clearing checklist summary cache after a daily reset failed:", err))
        await clearSummariesForDefinition(definition.id)
        for (const id of touched) emitChecklistEvent("checklist-instance:updated", { storeId: storeOf.get(id)! }, { instanceId: id })
        console.info(`Daily exhibition runs of definition ${definition.id}: ${summary.shortened} shortened, ${summary.moved} moved to today, ${summary.removed} removed`)
    }
    return summary
}

const lineUpExhibitionRuns = (definition: GenerationDefinition, now: Date, options: { liveOnly?: boolean } = {}) =>
    definition.exhibitionReset === "DAILY" ? reconcileDailyExhibitionRuns(definition, now) : reconcileExhibitionRuns(definition, now, options)

export const syncLiveInstances = async (definition: GenerationDefinition, now: Date): Promise<LiveRunsSummary> => {
    const summary: LiveRunsSummary = { refreshed: 0, updated: 0, kept: 0 }
    const period = currentPeriodOf(definition, now)
    const upcoming = upcomingPeriodOf(definition, now)

    if (definition.exhibitionRanges?.length) {
        await lineUpExhibitionRuns(definition, now).catch((err) => console.error(`Lining up exhibition runs of definition ${definition.id} failed:`, err))
    }

    const periods = [period, upcoming].filter((p): p is RunPeriod => p !== null)
    const previous = previousOvernightPeriod(definition, now, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES)
    if (previous && previous.periodKey !== period?.periodKey) periods.push(previous)

    try {
        await dropUntouchedCurrentRunsFor(definition.id, now, periods.map((p) => p.periodKey))
    } catch (err) {
        console.error(`Clearing outdated runs of definition ${definition.id} failed:`, err)
    }

    // Earlier runs still waiting to be submitted keep their own due day and follow the checklist's changes too.
    const waiting = staysOpenFor(definition.recurrence, definition)
        ? await db.selectDistinct({
            periodKey: checklistInstances.periodKey, periodStart: checklistInstances.periodStart, periodEnd: checklistInstances.periodEnd, earlyDays: checklistInstances.earlyDays,
        }).from(checklistInstances).where(and(
            eq(checklistInstances.definitionId, definition.id),
            periods.length ? notInArray(checklistInstances.periodKey, periods.map((p) => p.periodKey)) : undefined,
            waitingRunSql,
        ))
        : []
    const isWaiting = new Set<RunPeriod>(waiting)

    for (const target of [...periods, ...waiting]) {
    const working = await applyWorkingDayRules(definition, target)
    const scopesAt = working ? await buildScopeResolver(working) : null

    const runs = await db.select({ id: checklistInstances.id }).from(checklistInstances).where(and(
        eq(checklistInstances.definitionId, definition.id),
        eq(checklistInstances.periodKey, target.periodKey),
        isWaiting.has(target) ? waitingRunSql : target === period ? undefined : sql`${deadlineExpr} > ${localNowExpr}`,
    ))

    for (const { id } of runs) {
        try {
            const outcome = await db.transaction(async (tx) => {
                const [run] = await tx.select().from(checklistInstances)
                    .where(eq(checklistInstances.id, id)).for("update").limit(1)
                if (!run) return null

                const scope = scopesAt?.(run.storeId).find((sc) => sc.key === run.scopeKey)
                const scoped = working && scope ? { ...working, assigneeIds: scope.assigneeIds, name: scope.title } : null

                // Nobody on the checklist can finish this one any more, so it closes the way any other missed run does.
                if (isWaiting.has(target) && (!scoped || !definition.storeIds.includes(run.storeId))) {
                    await tx.update(checklistInstances).set({ staysOpen: false, updatedAt: now }).where(eq(checklistInstances.id, id))
                    return { kind: "updated" as const, storeId: run.storeId }
                }

                if (await runHasProgress(tx, run)) {
                    if (!scoped || !definition.storeIds.includes(run.storeId)) {
                        return { kind: "kept" as const, storeId: run.storeId }
                    }
                    const editable = run.verificationStatus === "NOT_SUBMITTED" || run.verificationStatus === "REJECTED"
                    if (!editable) {
                        const joined = await addMissingAssignees(tx, id, scoped.assigneeIds)
                        return joined.length
                            ? { kind: "joined" as const, storeId: run.storeId, userIds: joined }
                            : { kind: "kept" as const, storeId: run.storeId }
                    }
                    await mergeIntoStartedRun(tx, run, scoped, target, now)
                    // A daily run turned into an exhibition run keeps its answers and now stays open to the exhibition's last day.
                    await tx.update(checklistInstances).set({ periodStart: target.periodStart, periodEnd: target.periodEnd })
                        .where(eq(checklistInstances.id, id))
                    return { kind: "updated" as const, storeId: run.storeId }
                }

                if (!scoped || !definition.storeIds.includes(run.storeId)) {
                    await tx.delete(checklistInstances).where(eq(checklistInstances.id, id))
                    return { kind: "refreshed" as const, storeId: run.storeId }
                }

                await tx.update(checklistInstances).set({
                    title: scoped.name,
                    recurrence: scoped.recurrence,
                    scoringMode: scoped.scoringMode,
                    periodStart: target.periodStart,
                    periodEnd: target.periodEnd,
                    ...timeWindowFor(scoped, target),
                    updatedAt: now,
                }).where(eq(checklistInstances.id, id))
                await tx.delete(checklistInstanceAssignees).where(eq(checklistInstanceAssignees.instanceId, id))
                await tx.delete(checklistInstanceReviewers).where(eq(checklistInstanceReviewers.instanceId, id))
                await tx.delete(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, id))
                await stampInstanceContents(tx, id, scoped)
                return { kind: "refreshed" as const, storeId: run.storeId }
            })
            if (!outcome) continue
            if (outcome.kind === "joined") {
                summary.updated++
                await dropChecklistSummaries(outcome.userIds).catch((err) => console.error(`Clearing checklist summary cache after people joined run ${id} failed:`, err))
            } else {
                summary[outcome.kind]++
            }
            if (outcome.kind === "updated") {
                await syncVerificationStatus(id)
            }
            if (outcome.kind !== "kept") {
                emitChecklistEvent("checklist-instance:updated", { storeId: outcome.storeId }, { instanceId: id })
            }
        } catch (err) {
            console.error(`Updating checklist run ${id} for definition ${definition.id} failed:`, err)
        }
    }
    }
    return summary
}

export const dropRunsOfPeopleOnLeaveOn = async (dateStr: string, userIds: string[], apply = true): Promise<number> => {
    if (!userIds.length) return 0
    const dayStart = new Date(`${dateStr}T00:00:00.000Z`)
    const candidates = await db.selectDistinct({ id: checklistInstances.id, storeId: checklistInstances.storeId }).from(checklistInstances)
        .innerJoin(checklistInstanceAssignees, eq(checklistInstanceAssignees.instanceId, checklistInstances.id))
        .innerJoin(checklistDefinitions, eq(checklistDefinitions.id, checklistInstances.definitionId))
        .where(and(
            eq(checklistInstances.recurrence, "DAILY"),
            eq(checklistInstances.periodStart, dayStart),
            eq(checklistDefinitions.includeOnLeave, false),
            inArray(checklistInstanceAssignees.userId, userIds),
        ))

    const leaving = new Set(userIds)
    let removed = 0
    const affectedAssignees = new Set<string>()
    for (const { id, storeId } of candidates) {
        try {
            const gone = await db.transaction(async (tx) => {
                const [run] = await tx.select().from(checklistInstances).where(eq(checklistInstances.id, id)).for("update").limit(1)
                if (!run || await runHasProgress(tx, run)) return false
                const links = await tx.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees)
                    .where(eq(checklistInstanceAssignees.instanceId, id))
                if (links.some((l) => !leaving.has(l.userId))) return false
                if (!apply) return true
                await tx.delete(checklistInstances).where(eq(checklistInstances.id, id))
                for (const l of links) affectedAssignees.add(l.userId)
                return true
            })
            if (gone) {
                removed++
                if (apply) emitChecklistEvent("checklist-instance:updated", { storeId }, { instanceId: id })
            }
        } catch (err) {
            console.error(`Removing leave run ${id} failed:`, err)
        }
    }
    if (apply && removed > 0) await dropChecklistSummaries([...affectedAssignees]).catch((err) => console.error("Clearing checklist summary cache after leave was added failed:", err))
    return removed
}

export const dropUntouchedLongRuns = async (apply: boolean, now: Date = new Date()): Promise<{ found: number; removed: number }> => {
    const localNow = new Date(now.getTime() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)
    const runs = await db.select({ id: checklistInstances.id, storeId: checklistInstances.storeId }).from(checklistInstances)
        .where(and(
            inArray(checklistInstances.recurrence, ["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]),
            sql`DATEDIFF(${checklistInstances.periodEnd}, ${checklistInstances.periodStart}) > 1`,
            gt(checklistInstances.periodEnd, localNow),
        ))

    let removed = 0
    const affectedAssignees = new Set<string>()
    for (const { id, storeId } of runs) {
        try {
            const gone = await db.transaction(async (tx) => {
                const [run] = await tx.select().from(checklistInstances).where(eq(checklistInstances.id, id)).for("update").limit(1)
                if (!run || await runHasProgress(tx, run)) return false
                if (!apply) return true
                const links = await tx.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees)
                    .where(eq(checklistInstanceAssignees.instanceId, id))
                await tx.delete(checklistInstances).where(eq(checklistInstances.id, id))
                for (const l of links) affectedAssignees.add(l.userId)
                return true
            })
            if (gone) {
                removed++
                if (apply) emitChecklistEvent("checklist-instance:updated", { storeId }, { instanceId: id })
            }
        } catch (err) {
            console.error(`Removing old run ${id} failed:`, err)
        }
    }
    if (apply && removed > 0) await dropChecklistSummaries([...affectedAssignees]).catch((err) => console.error("Clearing checklist summary cache after cleaning old runs failed:", err))
    return { found: runs.length, removed }
}

export const dropUntouchedCurrentRunsFor = async (definitionId: string, now: Date = new Date(), keepPeriodKeys: string[] = []): Promise<number> => {
    const localNow = new Date(now.getTime() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)
    const runs = await db.select({ id: checklistInstances.id, storeId: checklistInstances.storeId }).from(checklistInstances)
        .where(and(
            eq(checklistInstances.definitionId, definitionId),
            gt(checklistInstances.periodEnd, localNow),
            keepPeriodKeys.length ? notInArray(checklistInstances.periodKey, keepPeriodKeys) : undefined,
        ))

    let removed = 0
    const affectedAssignees = new Set<string>()
    for (const { id, storeId } of runs) {
        try {
            const gone = await db.transaction(async (tx) => {
                const [run] = await tx.select().from(checklistInstances).where(eq(checklistInstances.id, id)).for("update").limit(1)
                if (!run || await runHasProgress(tx, run)) return false
                const links = await tx.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees)
                    .where(eq(checklistInstanceAssignees.instanceId, id))
                await tx.delete(checklistInstances).where(eq(checklistInstances.id, id))
                for (const l of links) affectedAssignees.add(l.userId)
                return true
            })
            if (gone) {
                removed++
                emitChecklistEvent("checklist-instance:updated", { storeId }, { instanceId: id })
            }
        } catch (err) {
            console.error(`Removing paused run ${id} failed:`, err)
        }
    }
    if (removed > 0) await dropChecklistSummaries([...affectedAssignees]).catch((err) => console.error("Clearing checklist summary cache after a pause failed:", err))
    await clearSummariesForDefinition(definitionId)
    return removed
}

export const clearSummariesForDefinition = async (definitionId: string): Promise<void> => {
    const everyone = await db.selectDistinct({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees)
        .innerJoin(checklistInstances, eq(checklistInstances.id, checklistInstanceAssignees.instanceId))
        .where(eq(checklistInstances.definitionId, definitionId))
    if (everyone.length) await dropChecklistSummaries(everyone.map((e) => e.userId)).catch((err) => console.error("Clearing checklist summary cache failed:", err))
}

/** What saving this holiday would clear: runs nobody started, and started ones that stay. */
export const previewHoliday = async (planned: HolidayRule): Promise<{ untouchedRuns: number; startedRuns: number }> => {
    const { runs, scopeOf } = await loadDayPlans(planned.date, createWorkCalendar(planned))
    let untouchedRuns = 0
    let startedRuns = 0
    await db.transaction(async (tx) => {
        for (const run of runs) {
            if (scopeOf(run)) continue
            if (await runHasProgress(tx, run)) startedRuns++
            else untouchedRuns++
        }
    })
    return { untouchedRuns, startedRuns }
}

/** `fullReconcile` lines up every exhibition's runs (once at start-up); the regular pass only the running ones. */
export const generateDueInstances = async ({ fullReconcile = false }: { fullReconcile?: boolean } = {}) => {
    const now = new Date()
    const localNow = new Date(now.getTime() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)
    const leadHorizon = new Date(localNow.getTime() + MAX_EARLY_LATE_DAYS * 24 * 60 * 60_000)
    const failures: string[] = []
    const calendar = createWorkCalendar()
    let cursor = ""
    for (;;) {
        const definitionRows = await db.select({ id: checklistDefinitions.id }).from(checklistDefinitions)
            .where(and(
                eq(checklistDefinitions.isActive, true),
                or(
                    lte(checklistDefinitions.startDate, localNow),
                    and(notInArray(checklistDefinitions.recurrence, ["DAILY", "ONE_TIME"]), lte(checklistDefinitions.startDate, leadHorizon)),
                ),
                isNull(checklistDefinitions.deletedAt),
                gt(checklistDefinitions.id, cursor),
            ))
            .orderBy(asc(checklistDefinitions.id))
            .limit(GENERATOR_BATCH_SIZE)
        if (!definitionRows.length) break
        cursor = definitionRows[definitionRows.length - 1]!.id

        const definitionsById = await loadDefinitionsForGeneration(definitionRows.map((r) => r.id))
        for (const { id } of definitionRows) {
            try {
                const definition = definitionsById.get(id)
                if (!definition) continue
                if (definition.exhibitionRanges?.length) {
                    // A roster checklist keeps its runs in line by itself, without anyone re-saving it.
                    await lineUpExhibitionRuns(definition, now, { liveOnly: !fullReconcile })
                        .catch((err) => console.error(`Lining up exhibition runs of definition ${id} failed:`, err))
                }
                await generateInstanceForDefinition(definition, now, calendar)
            } catch (err) {
                console.error(`Checklist instance generation failed for definition ${id}:`, err)
                failures.push(id)
            }
        }
        if (definitionRows.length < GENERATOR_BATCH_SIZE) break
    }
    if (failures.length) throw new Error(`Checklist generation failed for ${failures.length} definition(s): ${failures.slice(0, 5).join(", ")}`)
}

export const startChecklistInstanceGenerator = () => {
    generateDueInstances({ fullReconcile: true }).catch((err) => console.error("Initial checklist instance generation failed:", err))
    scheduleJob("checklist-generator", "0,30 * * * *", 30, () => generateDueInstances())
}
