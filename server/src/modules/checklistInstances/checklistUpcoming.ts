import { and, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm"
import { z } from "zod"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { checklistDefinitionAssignees, checklistDefinitionReviewers, checklistDefinitions, checklistDefinitionStores } from "../../db/schema/index.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { nextCycleToOpen, nextDueToOpen } from "../../utils/period.js"
import { isAdminOrPc } from "../../utils/roles.js"
import { staysOpenFor } from "../checklistDefinitions/lateWindow.js"
import { CADENCE_RECURRENCES, CHECKLIST_CADENCES } from "./checklistCadence.js"
import { headLooksAfterDefinitionSql } from "./checklistHeadDepartments.js"
import { isPastEndDate } from "../scores/workingDayRules.js"
import { headTeamOf } from "./checklistInstanceShared.js"
import { addDays } from "./checklistReportRange.js"

export const upcomingQuerySchema = z.object({
    scope: z.enum(["mine", "team"]),
    cadence: z.enum(CHECKLIST_CADENCES),
})

type UpcomingQuery = z.infer<typeof upcomingQuerySchema>

const assignedTo = (userId: string): SQL => sql`EXISTS (
    SELECT 1 FROM ${checklistDefinitionAssignees} a WHERE a.definitionId = ${checklistDefinitions.id} AND a.userId = ${userId}
)`

const reviewedBy = (userId: string): SQL => sql`EXISTS (
    SELECT 1 FROM ${checklistDefinitionReviewers} r WHERE r.definitionId = ${checklistDefinitions.id} AND r.userId = ${userId}
)`

/** The same people as the team list: everyone's for Admin and PC, a head's department, else only what they review. */
const teamScope = (user: AccessTokenPayload): SQL | undefined => {
    if (isAdminOrPc(user.role)) return undefined
    const departmentId = headTeamOf(user)?.departmentId
    return departmentId ? or(headLooksAfterDefinitionSql(departmentId), reviewedBy(user.sub)) : reviewedBy(user.sub)
}

const groupIds = <T extends { definitionId: string }>(rows: readonly T[], idOf: (row: T) => string): Map<string, string[]> => {
    const ids = new Map<string, string[]>()
    for (const row of rows) ids.set(row.definitionId, [...(ids.get(row.definitionId) ?? []), idOf(row)])
    return ids
}

/** Checklists of one cadence that are not open yet, each with the next day it is due and the day it opens, soonest first. */
export const upcomingChecklists = async (user: AccessTokenPayload, { scope, cadence }: UpcomingQuery, now: Date = new Date()) => {
    const definitions = await db.select({
        id: checklistDefinitions.id,
        name: checklistDefinitions.name,
        recurrence: checklistDefinitions.recurrence,
        startDate: checklistDefinitions.startDate,
        endDate: checklistDefinitions.endDate,
        occurrenceDays: checklistDefinitions.occurrenceDays,
        earlyDays: checklistDefinitions.earlyDays,
        staysOpen: checklistDefinitions.staysOpen,
    }).from(checklistDefinitions).where(and(
        eq(checklistDefinitions.isActive, true),
        isNull(checklistDefinitions.deletedAt),
        inArray(checklistDefinitions.recurrence, [...CADENCE_RECURRENCES[cadence]]),
        scope === "mine" ? assignedTo(user.sub) : teamScope(user),
    ))

    const offset = env.CHECKLIST_TIMEZONE_OFFSET_MINUTES
    const upcoming = definitions.flatMap(({ id, name, recurrence, startDate, endDate, occurrenceDays, earlyDays, staysOpen }) => {
        const cycle = staysOpenFor(recurrence, { staysOpen }) ? nextCycleToOpen(recurrence, startDate, now, offset) : null
        const dueOn = cycle?.dueOn ?? nextDueToOpen(recurrence, startDate, now, offset, earlyDays, occurrenceDays ?? null)
        if (!dueOn || isPastEndDate(new Date(dueOn), endDate)) return []
        return [{ definitionId: id, name, recurrence, dueOn, opensOn: addDays(dueOn, -(cycle?.earlyDays ?? earlyDays)) }]
    })
    if (!upcoming.length) return []

    const ids = upcoming.map((row) => row.definitionId)
    const [assignees, stores] = await Promise.all([
        db.select({ definitionId: checklistDefinitionAssignees.definitionId, userId: checklistDefinitionAssignees.userId })
            .from(checklistDefinitionAssignees).where(inArray(checklistDefinitionAssignees.definitionId, ids)),
        db.select({ definitionId: checklistDefinitionStores.definitionId, storeId: checklistDefinitionStores.storeId })
            .from(checklistDefinitionStores).where(inArray(checklistDefinitionStores.definitionId, ids)),
    ])
    const assigneeIds = groupIds(assignees, (row) => row.userId)
    const storeIds = groupIds(stores, (row) => row.storeId)
    return upcoming
        .map((row) => ({ ...row, assigneeIds: assigneeIds.get(row.definitionId) ?? [], storeIds: storeIds.get(row.definitionId) ?? [] }))
        .sort((a, b) => a.opensOn.localeCompare(b.opensOn) || a.dueOn.localeCompare(b.dueOn) || a.name.localeCompare(b.name))
}
