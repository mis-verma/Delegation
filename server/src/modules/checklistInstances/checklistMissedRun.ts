import { and, eq, inArray, sql } from "drizzle-orm"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { checklistDefinitions, checklistInstances, checklistInstanceItems } from "../../db/schema/index.js"
import { mayCompleteAsHead, type HeadUser } from "./checklistHeadAccess.js"
import { NEVER_CLOSES, assertRunOpen, canWorkEndedRun, isRunEnded } from "./checklistRunEnd.js"
import { assertNoSendBackBlock } from "./checklistSendBackBlock.js"

export const localNowSql = sql`DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${env.CHECKLIST_TIMEZONE_OFFSET_MINUTES} MINUTE)`

export const runDeadlineSql = sql`CASE
    WHEN ${checklistInstances.cutoffTime} IS NULL THEN TIMESTAMP(DATE(${checklistInstances.periodEnd}))
    WHEN ${checklistInstances.opensTime} IS NOT NULL AND ${checklistInstances.cutoffTime} < ${checklistInstances.opensTime}
        THEN TIMESTAMP(DATE_ADD(DATE(${checklistInstances.periodStart}), INTERVAL 1 DAY), CONCAT(${checklistInstances.cutoffTime}, ':00'))
    ELSE TIMESTAMP(DATE(${checklistInstances.periodStart}), CONCAT(${checklistInstances.cutoffTime}, ':00'))
END`

export const runClosingSql = sql`CASE
    WHEN ${checklistInstances.staysOpen} = 1 THEN TIMESTAMP(${NEVER_CLOSES})
    WHEN ${checklistInstances.lateDays} > 0 THEN DATE_ADD(${runDeadlineSql}, INTERVAL ${checklistInstances.lateDays} DAY)
    WHEN ${checklistInstances.cutoffTime} IS NOT NULL AND ${checklistInstances.lateUntilTime} IS NOT NULL
        THEN DATE_ADD(${runDeadlineSql}, INTERVAL GREATEST(0, TIME_TO_SEC(TIMEDIFF(CONCAT(${checklistInstances.lateUntilTime}, ':00'), CONCAT(${checklistInstances.cutoffTime}, ':00')))) SECOND)
    ELSE ${runDeadlineSql}
END`

/** When a critical run closes for the department head too: headClosingMs, in SQL. */
export const headClosingSql = sql`DATE_ADD(${runClosingSql}, INTERVAL ${checklistInstances.headGraceDays} DAY)`

export const unfinishedRunSql = sql`(
    NOT EXISTS (SELECT 1 FROM ${checklistInstanceItems} mi WHERE mi.instanceId = ${checklistInstances.id})
    OR EXISTS (SELECT 1 FROM ${checklistInstanceItems} mi WHERE mi.instanceId = ${checklistInstances.id} AND mi.isDone = 0)
)`

export const missedFromPastDayExpr = sql`(
    ${checklistInstances.recurrence} <> 'ONE_TIME'
    AND ${checklistInstances.verificationStatus} <> 'REJECTED'
    AND ${unfinishedRunSql}
    AND ${runDeadlineSql} <= ${localNowSql}
)`

export const closedFromPastDayExpr = sql`(
    ${checklistInstances.recurrence} <> 'ONE_TIME'
    AND ${checklistInstances.verificationStatus} <> 'REJECTED'
    AND ${unfinishedRunSql}
    AND ${runClosingSql} <= ${localNowSql}
)`

export const TRAIL_DAYS = 3

const TRAILING_CYCLES = ["WEEKLY", "TWICE_WEEKLY", "MONTHLY", "TWICE_MONTHLY", "QUARTERLY", "YEARLY"] as const

const trailDaysSql = sql`CASE WHEN ${inArray(checklistInstances.recurrence, [...TRAILING_CYCLES])} THEN ${TRAIL_DAYS} ELSE 0 END`

export const closedBeforeTodayExpr = sql`(${closedFromPastDayExpr} AND ${runClosingSql} < DATE_SUB(DATE(${localNowSql}), INTERVAL ${trailDaysSql} DAY))`

/** A run that stays open sleeps while its checklist is paused, so nobody is reminded of it. */
export const asleepRunSql = sql`(${checklistInstances.staysOpen} = 1 AND EXISTS (
    SELECT 1 FROM ${checklistDefinitions} sd WHERE sd.id = ${checklistInstances.definitionId} AND sd.isActive = 0
))`

export const missedInstanceIds = async (ids: string[]): Promise<Set<string>> => {
    const unique = [...new Set(ids)]
    if (!unique.length) return new Set()
    const rows = await db.select({ id: checklistInstances.id }).from(checklistInstances)
        .where(and(inArray(checklistInstances.id, unique), missedFromPastDayExpr))
    return new Set(rows.map((r) => r.id))
}

export const assertRunOpenForUser = async (instanceId: string, user: HeadUser, now: Date = new Date()) => {
    if (canWorkEndedRun(user)) return
    const [run] = await db.select({
        recurrence: checklistInstances.recurrence,
        verificationStatus: checklistInstances.verificationStatus,
        periodStart: checklistInstances.periodStart,
        periodEnd: checklistInstances.periodEnd,
        cutoffTime: checklistInstances.cutoffTime,
        opensTime: checklistInstances.opensTime,
        lateUntilTime: checklistInstances.lateUntilTime,
        lateDays: checklistInstances.lateDays,
        staysOpen: checklistInstances.staysOpen,
        isCritical: checklistInstances.isCritical,
        headGraceDays: checklistInstances.headGraceDays,
        totalItems: sql<number>`COUNT(${checklistInstanceItems.id})`,
        doneItems: sql<number>`COALESCE(SUM(${checklistInstanceItems.isDone}), 0)`,
    })
        .from(checklistInstances)
        .leftJoin(checklistInstanceItems, eq(checklistInstanceItems.instanceId, checklistInstances.id))
        .where(eq(checklistInstances.id, instanceId))
        .groupBy(
            checklistInstances.id, checklistInstances.recurrence, checklistInstances.verificationStatus,
            checklistInstances.periodStart, checklistInstances.periodEnd, checklistInstances.cutoffTime, checklistInstances.opensTime, checklistInstances.lateUntilTime, checklistInstances.lateDays, checklistInstances.staysOpen,
            checklistInstances.isCritical, checklistInstances.headGraceDays,
        )
    if (!run) return
    await assertNoSendBackBlock(instanceId, run.verificationStatus, user.sub, now)
    const progress = { ...run, totalItems: Number(run.totalItems), doneItems: Number(run.doneItems) }
    if (isRunEnded(progress, now, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES) && await mayCompleteAsHead({ ...run, id: instanceId }, user, now)) return
    assertRunOpen(progress, user, now, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES)
}
