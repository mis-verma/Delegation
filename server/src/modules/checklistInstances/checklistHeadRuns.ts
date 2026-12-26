import { and, asc, eq, inArray, or, sql } from "drizzle-orm"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { checklistInstanceAssignees, checklistInstanceItems, checklistInstances, stores, users } from "../../db/schema/index.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { groupValues } from "../../utils/groupBy.js"
import { headLooksAfterRunSql } from "./checklistHeadDepartments.js"
import { isHod, localNowExpr, parentNotDeletedExpr } from "./checklistInstanceShared.js"
import { headClosingSql } from "./checklistMissedRun.js"
import { headClosingMs, isHeadWindowOpen } from "./checklistRunEnd.js"

const HEAD_CRITICAL_LIMIT = 50

/**
 * The critical runs of a head's department and its sub-departments that aren't handed in yet, soonest due first: ones their people still have
 * time for, and missed ones the head can complete now.
 */
export const headCriticalRuns = async (user: AccessTokenPayload) => {
    if (!isHod(user) || !user.departmentId) return []
    const rows = await db.select().from(checklistInstances)
        .where(and(
            eq(checklistInstances.isCritical, true),
            inArray(checklistInstances.verificationStatus, ["NOT_SUBMITTED", "REJECTED"]),
            parentNotDeletedExpr,
            headLooksAfterRunSql(user.departmentId),
            sql`DATE_SUB(DATE(${checklistInstances.periodStart}), INTERVAL ${checklistInstances.earlyDays} DAY) <= ${localNowExpr}`,
            or(eq(checklistInstances.verificationStatus, "REJECTED"), sql`${headClosingSql} > ${localNowExpr}`),
        ))
        .orderBy(asc(checklistInstances.periodStart), asc(checklistInstances.id))
        .limit(HEAD_CRITICAL_LIMIT)
    if (!rows.length) return []

    const ids = rows.map((row) => row.id)
    const [people, progress, storeRows] = await Promise.all([
        db.select({ instanceId: checklistInstanceAssignees.instanceId, firstName: users.firstName, lastName: users.lastName })
            .from(checklistInstanceAssignees).innerJoin(users, eq(users.id, checklistInstanceAssignees.userId))
            .where(inArray(checklistInstanceAssignees.instanceId, ids)).orderBy(asc(users.firstName)),
        db.select({ instanceId: checklistInstanceItems.instanceId, total: sql<number>`COUNT(*)`, done: sql<number>`SUM(${checklistInstanceItems.isDone})` })
            .from(checklistInstanceItems).where(inArray(checklistInstanceItems.instanceId, ids)).groupBy(checklistInstanceItems.instanceId),
        db.select({ id: stores.id, name: stores.name }).from(stores).where(inArray(stores.id, [...new Set(rows.map((row) => row.storeId))])),
    ])
    const namesOf = groupValues(people, (p) => p.instanceId, (p) => `${p.firstName}${p.lastName ? ` ${p.lastName}` : ""}`)
    const progressOf = new Map(progress.map((p) => [p.instanceId, p]))
    const storeNameOf = new Map(storeRows.map((s) => [s.id, s.name]))
    const now = Date.now()
    const offset = env.CHECKLIST_TIMEZONE_OFFSET_MINUTES

    return rows.map((row) => ({
        id: row.id,
        title: row.title,
        recurrence: row.recurrence,
        storeName: storeNameOf.get(row.storeId) ?? null,
        assigneeNames: namesOf.get(row.id) ?? [],
        dueOn: row.periodStart.toISOString(),
        sentBack: row.verificationStatus === "REJECTED",
        canComplete: isHeadWindowOpen(row, now, offset),
        headClosesAt: new Date(headClosingMs(row, offset)).toISOString(),
        totalItems: Number(progressOf.get(row.id)?.total ?? 0),
        doneItems: Number(progressOf.get(row.id)?.done ?? 0),
    }))
}
