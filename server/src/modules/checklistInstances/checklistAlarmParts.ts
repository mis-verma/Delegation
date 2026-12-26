import { and, eq, inArray, isNull, lt, lte, or, sql, type AnyColumn } from "drizzle-orm"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { checklistInstanceItems, checklistInstances } from "../../db/schema/index.js"
import { settingsService } from "../settings/settings.service.js"
import { ALARM_SLOT_GRACE_MINUTES, latestAlarmSlot, type AlarmClock } from "./alarmSnooze.js"

/** What the alarms of the people on a run and of their department heads share. */

export const ALARM_BATCH_SIZE = 500
export const MINUTE_MS = 60_000

/** The alarm times an admin set in Settings, on the org's clock. */
export const alarmClock = (): AlarmClock => ({
    times: settingsService.getCached().checklistAlarmTimes,
    offsetMinutes: env.CHECKLIST_TIMEZONE_OFFSET_MINUTES,
})

export const openItemsExpr = sql<number>`(SELECT COUNT(*) FROM ${checklistInstanceItems} i WHERE i.instanceId = ${checklistInstances.id} AND i.isDone = 0)`

export const ALARM_RUN_COLUMNS = {
    instanceId: checklistInstances.id,
    title: checklistInstances.title,
    recurrence: checklistInstances.recurrence,
    periodStart: checklistInstances.periodStart,
    periodEnd: checklistInstances.periodEnd,
    cutoffTime: checklistInstances.cutoffTime,
    opensTime: checklistInstances.opensTime,
    lateUntilTime: checklistInstances.lateUntilTime,
    lateDays: checklistInstances.lateDays,
    staysOpen: checklistInstances.staysOpen,
    openItems: openItemsExpr,
}

type RingColumns = { rungAt: AnyColumn; snoozedUntil: AnyColumn }

export const notSnoozed = ({ snoozedUntil }: RingColumns, now: Date) => or(isNull(snoozedUntil), lte(snoozedUntil, now))

/** Not rung yet for the latest set time, within a short grace after it, or a snooze has just run out. */
export const ringIsDue = ({ rungAt, snoozedUntil }: RingColumns, now: Date) => {
    const slot = new Date(latestAlarmSlot(now.getTime(), alarmClock()))
    const inSlot = now.getTime() - slot.getTime() <= ALARM_SLOT_GRACE_MINUTES * MINUTE_MS
    const snoozeOver = and(lte(snoozedUntil, now), or(isNull(rungAt), sql`${rungAt} < ${snoozedUntil}`))
    return inSlot ? or(isNull(rungAt), lt(rungAt, slot), snoozeOver) : snoozeOver
}

const DUE_DAY_FMT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })

export const dueDayText = (periodStart: Date) => DUE_DAY_FMT.format(periodStart)

export const questionsOpen = (open: number) => `${open} ${open === 1 ? "question is" : "questions are"} still open`

/** Enough to read on the alarm screen; the rest show as a count. */
export const ALARM_QUESTION_LIMIT = 30

/** The open questions of each run, in checklist order, at most ALARM_QUESTION_LIMIT per run. */
export const openQuestionsByRun = async (instanceIds: string[]) => {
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
