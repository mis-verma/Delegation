import { and, eq, gte, inArray, sql } from "drizzle-orm"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { checklistInstanceAssignees, checklistInstanceHeadAlarms, checklistInstances, users } from "../../db/schema/index.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { DEPARTMENT_HEAD_ROLES } from "../../utils/roles.js"
import { notifyMany } from "../notifications/notificationCore.js"
import { ALARM_TYPE } from "../notifications/urgentEmail.js"
import { groupBy } from "../../utils/groupBy.js"
import { latestAlarmSlot } from "./alarmSnooze.js"
import { ALARM_BATCH_SIZE, ALARM_RUN_COLUMNS, alarmClock, dueDayText, notSnoozed, openItemsExpr, openQuestionsByRun, questionsOpen, ringIsDue } from "./checklistAlarmParts.js"
import { parentNotDeletedExpr } from "./checklistInstanceShared.js"
import { headClosingSql, localNowSql, runClosingSql, runDeadlineSql } from "./checklistMissedRun.js"
import { describeRunEnd, headClosingMs } from "./checklistRunEnd.js"

const RING = { rungAt: checklistInstanceHeadAlarms.rungAt, snoozedUntil: checklistInstanceHeadAlarms.snoozedUntil }

const headsSomeoneOnIt = sql`EXISTS (
    SELECT 1 FROM ${checklistInstanceAssignees} a JOIN ${users} member ON member.id = a.userId
    WHERE a.instanceId = ${checklistInstances.id} AND member.departmentId = ${users.departmentId}
)`

/** A head who is on the run themselves already hears its own alarm until it closes for the people on it. */
const ringsAsFiller = sql`(${runClosingSql} > ${localNowSql} AND EXISTS (
    SELECT 1 FROM ${checklistInstanceAssignees} own WHERE own.instanceId = ${checklistInstances.id} AND own.userId = ${users.id}
))`

/** Missed critical runs their department heads can still complete, one row per head. Ringing needs no department switch: being critical is the switch. */
const headAlarmRows = (extra: ReturnType<typeof and>) =>
    db.select({
        ...ALARM_RUN_COLUMNS,
        userId: users.id,
        headGraceDays: checklistInstances.headGraceDays,
        rungAt: RING.rungAt,
        snoozedUntil: RING.snoozedUntil,
    })
        .from(checklistInstances)
        .innerJoin(users, and(inArray(users.role, DEPARTMENT_HEAD_ROLES), eq(users.isActive, true), headsSomeoneOnIt))
        .leftJoin(checklistInstanceHeadAlarms, and(eq(checklistInstanceHeadAlarms.instanceId, checklistInstances.id), eq(checklistInstanceHeadAlarms.userId, users.id)))
        .where(and(
            eq(checklistInstances.isCritical, true),
            inArray(checklistInstances.verificationStatus, ["NOT_SUBMITTED", "REJECTED"]),
            parentNotDeletedExpr,
            sql`${runDeadlineSql} <= ${localNowSql}`,
            sql`${headClosingSql} > ${localNowSql}`,
            sql`${openItemsExpr} > 0`,
            sql`NOT ${ringsAsFiller}`,
            extra,
        ))

type HeadAlarmRow = Awaited<ReturnType<typeof headAlarmRows>>[number]

const closesForHeadMs = (row: HeadAlarmRow) => headClosingMs(row, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES)

const headAlarmText = (row: HeadAlarmRow) => ({
    title: `Critical checklist missed: ${row.title}`,
    message: `Your team didn't finish it by ${dueDayText(row.periodStart)} and ${questionsOpen(Number(row.openItems))}. You can complete it until ${describeRunEnd(closesForHeadMs(row), env.CHECKLIST_TIMEZONE_OFFSET_MINUTES)}.`,
})

/** Rings the department heads at each alarm time while a critical run their team missed is still open to them. */
export const ringDueHeadAlarms = async (now: Date) => {
    const due = await headAlarmRows(and(notSnoozed(RING, now), ringIsDue(RING, now))).limit(ALARM_BATCH_SIZE)
    let rung = 0
    for (const rows of groupBy(due, (row) => row.instanceId).values()) {
        const first = rows[0]!
        try {
            await notifyMany(rows.map((row) => row.userId), { type: ALARM_TYPE, ...headAlarmText(first), checklistInstanceId: first.instanceId })
            await db.insert(checklistInstanceHeadAlarms)
                .values(rows.map((row) => ({ instanceId: row.instanceId, userId: row.userId, rungAt: now })))
                .onDuplicateKeyUpdate({ set: { rungAt: now, snoozedUntil: null } })
            rung += rows.length
        } catch (err) {
            console.error(`Head alarm failed for checklist run ${first.instanceId}:`, err)
        }
    }
    return rung
}

/** Runs ringing for this head: rung at the latest set time and still theirs to complete. */
export const myHeadAlarms = async (user: AccessTokenPayload, now: Date) => {
    const rows = await headAlarmRows(and(
        eq(users.id, user.sub),
        gte(RING.rungAt, new Date(latestAlarmSlot(now.getTime(), alarmClock()))),
    ))
    const questions = await openQuestionsByRun(rows.map((row) => row.instanceId))
    return rows.map((row) => ({ ...row, closesAtMs: closesForHeadMs(row), openQuestions: questions.get(row.instanceId) ?? [] }))
}
