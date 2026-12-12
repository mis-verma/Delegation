import { and, eq, gte, inArray, isNull, lt, lte, not, or, sql } from "drizzle-orm"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { checklistInstanceAssignees, checklistInstanceItems, checklistInstances, departments, users } from "../../db/schema/index.js"
import { AppError } from "../../utils/AppError.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { formatClock } from "../checklistDefinitions/lateWindow.js"
import { notifyMany } from "../notifications/notificationCore.js"
import { ALARM_TYPE } from "../notifications/urgentEmail.js"
import { deadlineExpr, localNowExpr, parentNotDeletedExpr } from "./checklistInstanceShared.js"
import { runClosingSql } from "./checklistMissedRun.js"
import { describeRunEnd, runClosingMs, runDeadlineMs } from "./checklistRunEnd.js"
import { ALARM_SLOT_GRACE_MINUTES, SNOOZE_CHOICES_BY_KIND, alarmKindOf, latestAlarmSlot, snoozeFits, snoozeUntil, type SnoozeChoice } from "./alarmSnooze.js"
import { groupBy } from "../../utils/groupBy.js"

const ALARM_BATCH_SIZE = 500
const MINUTE_MS = 60_000
/** A daily or one-time run also rings once this long before its cutoff, whatever the set times. */
export const ALARM_CLOSING_LEAD_MINUTES = 30

const timedRunExpr = inArray(checklistInstances.recurrence, ["DAILY", "ONE_TIME"])

const openItemsExpr = sql<number>`(SELECT COUNT(*) FROM ${checklistInstanceItems} i WHERE i.instanceId = ${checklistInstances.id} AND i.isDone = 0)`

/** A daily or one-time run is open from its opening time; a weekly or longer one from its due day. */
const startedExpr = or(
    and(timedRunExpr, sql`TIMESTAMP(DATE(${checklistInstances.periodStart}), COALESCE(CONCAT(${checklistInstances.opensTime}, ':00'), '00:00:00')) <= ${localNowExpr}`),
    and(not(timedRunExpr), sql`DATE(${checklistInstances.periodStart}) <= DATE(${localNowExpr})`),
)

/** Open and still fillable now, including its late window. */
const openNowWindow = and(startedExpr, sql`${runClosingSql} > ${localNowExpr}`)

const ringingWindow = and(
    eq(departments.alarmReminders, true),
    eq(users.isActive, true),
    inArray(checklistInstances.verificationStatus, ["NOT_SUBMITTED", "REJECTED"]),
    parentNotDeletedExpr,
    sql`${openItemsExpr} > 0`,
    openNowWindow,
)

const ringingRows = (extra?: ReturnType<typeof and>) =>
    db.select({
        assigneeRowId: checklistInstanceAssignees.id,
        userId: checklistInstanceAssignees.userId,
        snoozedUntil: checklistInstanceAssignees.alarmSnoozedUntil,
        rungAt: checklistInstanceAssignees.alarmRungAt,
        instanceId: checklistInstances.id,
        title: checklistInstances.title,
        recurrence: checklistInstances.recurrence,
        periodStart: checklistInstances.periodStart,
        periodEnd: checklistInstances.periodEnd,
        cutoffTime: checklistInstances.cutoffTime,
        opensTime: checklistInstances.opensTime,
        lateUntilTime: checklistInstances.lateUntilTime,
        lateDays: checklistInstances.lateDays,
        openItems: openItemsExpr,
    })
        .from(checklistInstanceAssignees)
        .innerJoin(checklistInstances, eq(checklistInstances.id, checklistInstanceAssignees.instanceId))
        .innerJoin(users, eq(users.id, checklistInstanceAssignees.userId))
        .innerJoin(departments, eq(departments.id, users.departmentId))
        .where(extra ? and(ringingWindow, extra) : ringingWindow)

type RingingRow = Awaited<ReturnType<typeof ringingRows>>[number]

const DUE_DAY_FMT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })

const questionsOpen = (open: number) => `${open} ${open === 1 ? "question is" : "questions are"} still open`

const isPastDueDay = (row: RingingRow, nowMs: number) => runDeadlineMs(row, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES) <= nowMs

const alarmText = (row: RingingRow, nowMs: number): { title: string; message: string } => {
    const offset = env.CHECKLIST_TIMEZONE_OFFSET_MINUTES
    const open = Number(row.openItems)
    if (alarmKindOf(row.recurrence) === "CLOSING") {
        const dueAt = row.cutoffTime ? formatClock(row.cutoffTime) : "the end of the day"
        if (isPastDueDay(row, nowMs)) {
            return {
                title: `Checklist awaiting you (overdue): ${row.title}`,
                message: `Kindly fill it now. It was due at ${dueAt} and ${questionsOpen(open)}. You can still finish it until ${describeRunEnd(runClosingMs(row, offset), offset)}. It will count as filled late.`,
            }
        }
        const minutesLeft = Math.round((runDeadlineMs(row, offset) - nowMs) / MINUTE_MS)
        const soon = minutesLeft <= 60 ? ` (in ${Math.max(1, minutesLeft)} min)` : ""
        return {
            title: `Checklist awaiting you: ${row.title}`,
            message: `Kindly fill it. It is due at ${dueAt}${soon}, and ${questionsOpen(open)}.`,
        }
    }
    const lastChance = describeRunEnd(runClosingMs(row, offset), offset)
    if (isPastDueDay(row, nowMs)) {
        return {
            title: `Checklist awaiting you (overdue): ${row.title}`,
            message: `Kindly fill it now. It was due on ${DUE_DAY_FMT.format(row.periodStart)} and ${questionsOpen(open)}. You can still finish it until ${lastChance}. It will count as filled late.`,
        }
    }
    const lateNote = row.lateDays > 0 ? ` After today it counts as late, and it closes at ${lastChance}.` : ""
    return {
        title: `Checklist awaiting you: ${row.title}`,
        message: `Kindly fill it today to stay on time; ${questionsOpen(open)}.${lateNote}`,
    }
}

const { alarmRungAt: rungAtCol, alarmSnoozedUntil: snoozedCol } = checklistInstanceAssignees

/** A daily or one-time run within 30 minutes of its cutoff that hasn't rung in those 30 minutes. */
const closingSoon = (now: Date) => and(
    timedRunExpr,
    sql`${deadlineExpr} > ${localNowExpr}`,
    sql`${deadlineExpr} <= DATE_ADD(${localNowExpr}, INTERVAL ${ALARM_CLOSING_LEAD_MINUTES} MINUTE)`,
    or(isNull(rungAtCol), lt(rungAtCol, new Date(now.getTime() - ALARM_CLOSING_LEAD_MINUTES * MINUTE_MS))),
)

/**
 * Rings every open, unfinished run once at each set time of day (11 AM and 4 PM), within a short grace after it; a
 * daily or one-time run once more 30 minutes before its cutoff; and any run again when a snooze the person chose runs
 * out. A run already rung for that moment, or still snoozed, is skipped.
 */
export const ringDueAlarms = async (now = new Date()) => {
    const slot = new Date(latestAlarmSlot(now.getTime(), env.CHECKLIST_TIMEZONE_OFFSET_MINUTES))
    const inSlot = now.getTime() - slot.getTime() <= ALARM_SLOT_GRACE_MINUTES * MINUTE_MS
    const slotDue = or(isNull(rungAtCol), lt(rungAtCol, slot))
    const snoozeOver = and(lte(snoozedCol, now), or(isNull(rungAtCol), sql`${rungAtCol} < ${snoozedCol}`))
    const due = await ringingRows(and(
        or(isNull(snoozedCol), lte(snoozedCol, now)),
        inSlot ? or(slotDue, closingSoon(now), snoozeOver) : or(closingSoon(now), snoozeOver),
    )).limit(ALARM_BATCH_SIZE)
    if (!due.length) return 0

    const byInstance = groupBy(due, (row) => row.instanceId)

    const rungRowIds: string[] = []
    for (const rows of byInstance.values()) {
        const first = rows[0]!
        try {
            await notifyMany(rows.map((r) => r.userId), {
                type: ALARM_TYPE,
                ...alarmText(first, now.getTime()),
                checklistInstanceId: first.instanceId,
            })
            rungRowIds.push(...rows.map((r) => r.assigneeRowId))
        } catch (err) {
            console.error(`Checklist alarm failed for instance ${first.instanceId}:`, err)
        }
    }

    if (rungRowIds.length) {
        await db.update(checklistInstanceAssignees).set({ alarmRungAt: now, alarmSnoozedUntil: null }).where(inArray(checklistInstanceAssignees.id, rungRowIds))
    }
    return rungRowIds.length
}

/** Enough to read on the alarm screen; the rest show as a count. */
export const ALARM_QUESTION_LIMIT = 30

/** The open questions of each run, in checklist order, at most ALARM_QUESTION_LIMIT per run. */
const openQuestionsByRun = async (instanceIds: string[]) => {
    if (!instanceIds.length) return new Map<string, string[]>()
    const items = await db.select({ instanceId: checklistInstanceItems.instanceId, label: checklistInstanceItems.label })
        .from(checklistInstanceItems)
        .where(and(inArray(checklistInstanceItems.instanceId, instanceIds), eq(checklistInstanceItems.isDone, false)))
        .orderBy(checklistInstanceItems.instanceId, checklistInstanceItems.order)
    const byRun = new Map<string, string[]>()
    for (const item of items) {
        const labels = byRun.get(item.instanceId) ?? []
        if (labels.length < ALARM_QUESTION_LIMIT) labels.push(item.label)
        byRun.set(item.instanceId, labels)
    }
    return byRun
}

/** The alarms ringing for this person: runs rung at the latest set time that are still open and unfinished. */
export const myRingingAlarms = async (user: AccessTokenPayload, now = new Date()) => {
    const nowMs = now.getTime()
    const offset = env.CHECKLIST_TIMEZONE_OFFSET_MINUTES
    const rows = await ringingRows(and(
        eq(checklistInstanceAssignees.userId, user.sub),
        gte(checklistInstanceAssignees.alarmRungAt, new Date(latestAlarmSlot(nowMs, offset))),
    ))
    const questions = await openQuestionsByRun(rows.map((row) => row.instanceId))
    return rows.map((row) => {
        const kind = alarmKindOf(row.recurrence)
        return {
            instanceId: row.instanceId,
            title: row.title,
            kind,
            deadlineAt: new Date(runDeadlineMs(row, offset)).toISOString(),
            closesAt: new Date(runClosingMs(row, offset)).toISOString(),
            late: isPastDueDay(row, nowMs),
            /** When it last rang: the app rings its tone once for each new value. */
            rungAt: row.rungAt?.toISOString() ?? null,
            openItems: Number(row.openItems),
            openQuestions: questions.get(row.instanceId) ?? [],
            snoozeChoices: SNOOZE_CHOICES_BY_KIND[kind],
            snoozedUntil: row.snoozedUntil && row.snoozedUntil.getTime() > nowMs ? row.snoozedUntil.toISOString() : null,
        }
    })
}

export const snoozeAlarm = async (instanceId: string, choice: SnoozeChoice, user: AccessTokenPayload) => {
    const [link] = await db.select({ id: checklistInstanceAssignees.id, recurrence: checklistInstances.recurrence }).from(checklistInstanceAssignees)
        .innerJoin(checklistInstances, eq(checklistInstances.id, checklistInstanceAssignees.instanceId))
        .where(and(eq(checklistInstanceAssignees.instanceId, instanceId), eq(checklistInstanceAssignees.userId, user.sub)))
        .limit(1)
    if (!link) throw AppError.forbidden("Only the people filling this checklist can snooze its alarm.")
    const nowMs = Date.now()
    if (!snoozeFits(alarmKindOf(link.recurrence), choice, nowMs, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES)) {
        throw AppError.badRequest("This alarm can't be snoozed that long. It closes soon.")
    }
    const snoozedUntil = snoozeUntil(choice, nowMs, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES)
    await db.update(checklistInstanceAssignees).set({ alarmSnoozedUntil: snoozedUntil }).where(eq(checklistInstanceAssignees.id, link.id))
    return { instanceId, snoozedUntil: snoozedUntil.toISOString() }
}
