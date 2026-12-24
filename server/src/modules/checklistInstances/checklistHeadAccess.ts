import { and, eq, inArray, isNull, ne, or, sql, type SQLWrapper } from "drizzle-orm"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { checklistInstanceAssignees, checklistInstanceItems, checklistInstances, users } from "../../db/schema/index.js"
import { AppError } from "../../utils/AppError.js"
import { DEPARTMENT_HEAD_ROLES, isAdminOrPc, isDepartmentHeadRole } from "../../utils/roles.js"
import { isHeadWindowOpen, type HeadWindowRun } from "./checklistRunEnd.js"

export type HeadUser = { role: string; sub?: string; departmentId?: string | null }

/** Whether this person may complete a missed critical run because they head the department of someone on it. */
export const mayCompleteAsHead = async (run: HeadWindowRun & { id: string }, user: HeadUser, now: Date = new Date()): Promise<boolean> => {
    if (!isDepartmentHeadRole(user.role) || !user.departmentId) return false
    if (!isHeadWindowOpen(run, now, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES)) return false
    const [member] = await db.select({ id: checklistInstanceAssignees.id }).from(checklistInstanceAssignees)
        .innerJoin(users, eq(users.id, checklistInstanceAssignees.userId))
        .where(and(eq(checklistInstanceAssignees.instanceId, run.id), eq(users.departmentId, user.departmentId)))
        .limit(1)
    return !!member
}

/** Who may answer a run: the people on it, admin and PC, and the department head of a missed critical one. */
export const assertCanFill = async (run: HeadWindowRun & { id: string }, assigneeIds: readonly string[], user: HeadUser & { sub: string }): Promise<void> => {
    if (isAdminOrPc(user.role) || assigneeIds.includes(user.sub)) return
    if (await mayCompleteAsHead(run, user)) return
    throw AppError.forbidden("Only the people on this checklist can fill it in.")
}

/** Who answered a question, also after it was sent back. */
const answeredBySql = sql`COALESCE(${checklistInstanceItems.completedBy}, ${checklistInstanceItems.sentBackFrom})`

/** A question closed with Complete all was waived by the same person, which isn't answering it. */
const reallyAnswered = or(
    isNull(checklistInstanceItems.waivedBy), isNull(checklistInstanceItems.completedBy),
    ne(checklistInstanceItems.waivedBy, checklistInstanceItems.completedBy),
)

/** The questions a person answered on the run in the outer query. */
const answeredByPerson = (instanceId: SQLWrapper | string, userId: SQLWrapper | string) => sql`EXISTS (
    SELECT 1 FROM ${checklistInstanceItems}
    WHERE ${checklistInstanceItems.instanceId} = ${instanceId} AND ${answeredBySql} = ${userId} AND ${reallyAnswered}
)`

/** Everyone who filled a run: the people on it, and any head who answered or submitted it for them. None of them may review it. */
export const runFillerIds = async (run: { id: string; isCritical: boolean; submittedBy: string | null }, assigneeIds: string[]): Promise<string[]> => {
    if (!run.isCritical) return assigneeIds
    const heads = await db.select({ id: users.id }).from(users).where(and(
        inArray(users.role, DEPARTMENT_HEAD_ROLES),
        or(run.submittedBy ? eq(users.id, run.submittedBy) : undefined, answeredByPerson(run.id, users.id)),
    ))
    return [...new Set([...assigneeIds, ...heads.map((h) => h.id)])]
}

/** Critical runs this head completed themselves, for keeping them out of their own approval queue. */
export const completedAsHeadSql = (userId: string) =>
    sql`(${checklistInstances.isCritical} = 1 AND (${checklistInstances.submittedBy} <=> ${userId} OR ${answeredByPerson(checklistInstances.id, userId)}))`
