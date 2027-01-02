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

/** neverCloses, in SQL. */
export const neverClosesSql = sql`(${checklistInstances.staysOpen} = 1 AND ${checklistInstances.lateDays} = 0)`

export const runClosingSql = sql`CASE
    WHEN ${neverClosesSql} THEN TIMESTAMP(${NEVER_CLOSES})
    WHEN ${checklistInstances.lateDays} > 0 THEN DATE_ADD(${runDeadlineSql}, INTERVAL ${checklistInstances.lateDays} DAY)
    WHEN ${checklistInstances.cutoffTime} IS NOT NULL AND ${checklistInstances.lateUntilTime} IS NOT NULL
        THEN DATE_ADD(${runDeadlineSql}, INTERVAL GREATEST(0, TIME_TO_SEC(TIMEDIFF(CONCAT(${checklistInstances.lateUntilTime}, ':00'), CONCAT(${checklistInstances.cutoffTime}, ':00')))) SECOND)
    ELSE ${runDeadlineSql}
END`

/** How long people see a run they missed. After that only Admin and PC do. */
const MISSED_SHOWN_DAYS = 1

/** Closed so recently that its people still see it as missed. */
export const closedWithinADaySql = sql`${runClosingSql} > DATE_SUB(${localNowSql}, INTERVAL ${MISSED_SHOWN_DAYS} DAY)`

/** The same for one run already read. */
export const missedTooLongAgo = (run: { isMissed: boolean; endedAt: string }, now: number = Date.now()): boolean =>
    run.isMissed && Date.parse(run.endedAt) <= now - MISSED_SHOWN_DAYS * 86_400_000

/** When a critical run closes for the department head too: headClosingMs, in SQL. */
export const headClosingSql = sql`DATE_ADD(${runClosingSql}, INTERVAL ${checklistInstances.headGraceDays} DAY)`

export const unfinishedRunSql = sql`(
    NOT EXISTS (SELECT 1 FROM ${checklistInstanceItems} mi WHERE mi.instanceId = ${checklistInstances.id})
    OR EXISTS (SELECT 1 FROM ${checklistInstanceItems} mi WHERE mi.instanceId = ${checklistInstances.id} AND mi.isDone = 0)
)`

/** Still to be submitted: questions left open, or a draft with every answer in that nobody sent. */
export const notSubmittedRunSql = sql`(${inArray(checklistInstances.verificationStatus, ["NOT_SUBMITTED", "REJECTED"])} OR ${unfinishedRunSql})`

/** Past its deadline and not submitted. A run whose answers are all in is a draft then, and counts as missed until it is sent. */
export const missedFromPastDayExpr = sql`(
    ${checklistInstances.recurrence} <> 'ONE_TIME'
    AND ${checklistInstances.verificationStatus} <> 'REJECTED'
    AND ${notSubmittedRunSql}
    AND ${runDeadlineSql} <= ${localNowSql}
)`

/** The same, only for runs with questions left open. A draft can still be sent, so it is never closed. */
const unfinishedFromPastDayExpr = sql`(${missedFromPastDayExpr} AND ${unfinishedRunSql})`

export const closedFromPastDayExpr = sql`(
    ${checklistInstances.recurrence} <> 'ONE_TIME'
    AND ${checklistInstances.verificationStatus} <> 'REJECTED'
    AND ${unfinishedRunSql}
    AND ${runClosingSql} <= ${localNowSql}
)`

/** Missed on an earlier day: from then on it is hidden from its people, however often it repeats. */
export const closedBeforeTodayExpr = sql`(${closedFromPastDayExpr} AND ${runClosingSql} < DATE(${localNowSql}))`

/** How long a finished run stays in sight. */
const FINISHED_TRAIL_DAYS = 3

/** An audit that was sent in on an earlier day. From then on it is read in the audit history. */
const pastAuditSql = sql`(
    ${checklistInstances.scoringMode} = 'POINTS'
    AND ${checklistInstances.verificationStatus} IN ('PENDING_APPROVAL', 'APPROVED')
    AND DATE_ADD(${checklistInstances.submittedAt}, INTERVAL ${env.CHECKLIST_TIMEZONE_OFFSET_MINUTES} MINUTE) < DATE(${localNowSql})
)`

/** What a person's own list shows: due, sent back, still open to fill, or just finished. Never a missed one, which only counts under Missed. */
export const currentRunSql = sql`(NOT ${closedFromPastDayExpr} AND NOT COALESCE(${pastAuditSql}, FALSE) AND (
    ${runDeadlineSql} > ${localNowSql}
    OR ${inArray(checklistInstances.verificationStatus, ["REJECTED", "NOT_SUBMITTED"])}
    OR ${checklistInstances.completedFirstAt} >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${FINISHED_TRAIL_DAYS} DAY)
))`

/** A run that stays open sleeps while its checklist is paused, so nobody is reminded of it. */
export const asleepRunSql = sql`(${checklistInstances.staysOpen} = 1 AND EXISTS (
    SELECT 1 FROM ${checklistDefinitions} sd WHERE sd.id = ${checklistInstances.definitionId} AND sd.isActive = 0
))`

/** Runs whose deadline passed with questions left open. */
export const missedInstanceIds = async (ids: string[]): Promise<Set<string>> => {
    const unique = [...new Set(ids)]
    if (!unique.length) return new Set()
    const rows = await db.select({ id: checklistInstances.id }).from(checklistInstances)
        .where(and(inArray(checklistInstances.id, unique), unfinishedFromPastDayExpr))
    return new Set(rows.map((r) => r.id))
}

export const assertRunOpenForUser = async (instanceId: string, user: HeadUser, now: Date = new Date()) => {
    if (canWorkEndedRun(user)) return
    const [run] = await db.select({
        recurrence: checklistInstances.recurrence,
        scoringMode: checklistInstances.scoringMode,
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
            checklistInstances.id, checklistInstances.recurrence, checklistInstances.scoringMode, checklistInstances.verificationStatus,
            checklistInstances.periodStart, checklistInstances.periodEnd, checklistInstances.cutoffTime, checklistInstances.opensTime, checklistInstances.lateUntilTime, checklistInstances.lateDays, checklistInstances.staysOpen,
            checklistInstances.isCritical, checklistInstances.headGraceDays,
        )
    if (!run) return
    await assertNoSendBackBlock(instanceId, run.verificationStatus, user.sub, now)
    const progress = { ...run, totalItems: Number(run.totalItems), doneItems: Number(run.doneItems) }
    if (isRunEnded(progress, now, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES) && await mayCompleteAsHead({ ...run, id: instanceId }, user, now)) return
    assertRunOpen(progress, user, now, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES)
}
