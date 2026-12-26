import { and, asc, between, eq, inArray, or, sql } from "drizzle-orm"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { checklistInstanceAssignees, checklistInstanceItems, checklistInstances, MAX_EARLY_LATE_DAYS } from "../../db/schema/index.js"
import { groupBy, groupValues } from "../../utils/groupBy.js"
import { DATED_RECURRENCES, type DatedRecurrence } from "../checklistDefinitions/dayWindow.js"
import { notifyMany } from "../notifications/notificationCore.js"
import { parentNotDeletedExpr } from "./checklistInstanceShared.js"
import { asleepRunSql, unfinishedRunSql } from "./checklistMissedRun.js"
import { addDays, orgLocalDate } from "./checklistReportRange.js"
import { marksToSave, noticeContent, planNotices, reminderDue, type PendingNotice, type PendingRun, type RunQuestions } from "./pendingNotice.js"

const NOTICE_FROM_HOUR = 9
const DAY_MS = 86_400_000

const orgHour = (now: Date) => new Date(now.getTime() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000).getUTCHours()

/** Every weekly or longer run that can be filled today and isn't finished. */
const openRunsOn = async (today: string): Promise<PendingRun[]> => {
    const daysLeft = sql<number>`DATEDIFF(${checklistInstances.periodStart}, ${today})`
    const rows = await db.select({
        id: checklistInstances.id,
        title: checklistInstances.title,
        recurrence: checklistInstances.recurrence,
        dueOn: checklistInstances.periodStart,
        earlyDays: checklistInstances.earlyDays,
        lateDays: checklistInstances.lateDays,
        staysOpen: checklistInstances.staysOpen,
        dueNoticeDaysLeft: checklistInstances.dueNoticeDaysLeft,
    }).from(checklistInstances).where(and(
        or(
            between(checklistInstances.periodStart, new Date(addDays(today, -MAX_EARLY_LATE_DAYS)), new Date(addDays(today, MAX_EARLY_LATE_DAYS))),
            eq(checklistInstances.staysOpen, true),
        ),
        inArray(checklistInstances.recurrence, DATED_RECURRENCES),
        inArray(checklistInstances.verificationStatus, ["NOT_SUBMITTED", "REJECTED"]),
        sql`${daysLeft} <= ${checklistInstances.earlyDays}`,
        or(eq(checklistInstances.staysOpen, true), sql`${daysLeft} >= -${checklistInstances.lateDays}`),
        sql`NOT ${asleepRunSql}`,
        parentNotDeletedExpr,
        unfinishedRunSql,
    ))
    const todayMs = Date.parse(today)
    return rows.map((row) => ({ ...row, recurrence: row.recurrence as DatedRecurrence, daysLeft: Math.round((row.dueOn.getTime() - todayMs) / DAY_MS) }))
}

const assigneesOf = async (runIds: string[]) => {
    const links = await db.select({ runId: checklistInstanceAssignees.instanceId, userId: checklistInstanceAssignees.userId })
        .from(checklistInstanceAssignees).where(inArray(checklistInstanceAssignees.instanceId, runIds))
    return groupValues(links, (link) => link.runId, (link) => link.userId)
}

const questionsOf = async (runIds: string[]): Promise<Map<string, RunQuestions>> => {
    if (!runIds.length) return new Map()
    const items = await db.select({ runId: checklistInstanceItems.instanceId, label: checklistInstanceItems.label })
        .from(checklistInstanceItems).where(inArray(checklistInstanceItems.instanceId, runIds)).orderBy(asc(checklistInstanceItems.order))
    return new Map([...groupBy(items, (item) => item.runId)].map(([runId, own]) => [runId, { total: own.length, first: own[0]!.label }]))
}

/** Reminds people of their weekly and longer checklists before and after the due date, from 9 AM on the organisation's clock. */
export const sendPendingNotices = async (now: Date): Promise<void> => {
    if (orgHour(now) < NOTICE_FROM_HOUR) return
    const runs = await openRunsOn(orgLocalDate(now))
    const due = new Map(runs.flatMap((run) => {
        const day = reminderDue(run)
        return day === null ? [] : [[run.id, day] as const]
    }))
    if (!due.size) return

    const notices = planNotices(runs, new Set(due.keys()), await assigneesOf(runs.map((run) => run.id)))
    const questions = await questionsOf([...new Set(notices.flatMap((notice) => notice.runs.map((run) => run.id)))])
    const failed: PendingNotice[] = []
    for (const notice of notices) {
        try {
            await notifyMany(notice.recipientIds, noticeContent(notice.runs, questions))
        } catch (err) {
            console.error(`Pending checklist notice failed for runs ${notice.runs.map((run) => run.id).join(", ")}, will retry:`, err)
            failed.push(notice)
        }
    }
    for (const [day, ids] of marksToSave(due, failed)) {
        await db.update(checklistInstances).set({ dueNoticeDaysLeft: day }).where(inArray(checklistInstances.id, ids))
    }
}
