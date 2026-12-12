import { isTimedRecurrence } from "../checklistDefinitions/lateWindow.js"

/** The two set times each day that checklist alarms ring, in org-local hours: 11 AM and 4 PM. */
export const ALARM_SLOT_HOURS = [11, 16] as const

/** "Until tomorrow" snoozes to the first ring of the next day. */
export const DUE_ALARM_HOUR = ALARM_SLOT_HOURS[0]

/**
 * How long after a set time its ring may still go out, so a late job run or a restart doesn't skip it, but an alarm
 * never rings hours after its time.
 */
export const ALARM_SLOT_GRACE_MINUTES = 45

export type AlarmKind = "CLOSING" | "DUE"

/** Daily and one-time runs ring before they close; dated runs (weekly and longer) ring on their due day. */
export const alarmKindOf = (recurrence: string): AlarmKind => (isTimedRecurrence(recurrence) ? "CLOSING" : "DUE")

export const SNOOZE_CHOICES = ["10m", "30m", "2h", "tomorrow"] as const
export type SnoozeChoice = (typeof SNOOZE_CHOICES)[number]

export const SNOOZE_CHOICES_BY_KIND: Record<AlarmKind, readonly SnoozeChoice[]> = {
    CLOSING: ["10m", "30m"],
    DUE: ["30m", "2h", "tomorrow"],
}

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

/** The latest set alarm time at or before now, in ms. Before today's first one, that is yesterday's last one. */
export const latestAlarmSlot = (nowMs: number, offsetMinutes: number): number => {
    const offsetMs = offsetMinutes * MINUTE_MS
    const todayStart = Math.floor((nowMs + offsetMs) / DAY_MS) * DAY_MS - offsetMs
    const slots = [todayStart - DAY_MS, todayStart].flatMap((dayStart) => ALARM_SLOT_HOURS.map((hour) => dayStart + hour * 60 * MINUTE_MS))
    return Math.max(...slots.filter((at) => at <= nowMs))
}

const nextOrgDayAt = (nowMs: number, hour: number, offsetMinutes: number): number => {
    const offsetMs = offsetMinutes * MINUTE_MS
    const localDayStart = Math.floor((nowMs + offsetMs) / DAY_MS) * DAY_MS
    return localDayStart + DAY_MS + hour * 60 * MINUTE_MS - offsetMs
}

const SNOOZE_UNTIL: Record<SnoozeChoice, (nowMs: number, offsetMinutes: number) => number> = {
    "10m": (nowMs) => nowMs + 10 * MINUTE_MS,
    "30m": (nowMs) => nowMs + 30 * MINUTE_MS,
    "2h": (nowMs) => nowMs + 120 * MINUTE_MS,
    tomorrow: (nowMs, offsetMinutes) => nextOrgDayAt(nowMs, DUE_ALARM_HOUR, offsetMinutes),
}

export const snoozeUntil = (choice: SnoozeChoice, nowMs: number, offsetMinutes: number): Date =>
    new Date(SNOOZE_UNTIL[choice](nowMs, offsetMinutes))

/**
 * A snooze may not outlast the longest one offered for the alarm, so a "closes in 30 min" alarm can't be put off
 * past its closing time. Shorter ones are fine: an older phone may still send "10m" for a due-day alarm.
 */
export const snoozeFits = (kind: AlarmKind, choice: SnoozeChoice, nowMs: number, offsetMinutes: number): boolean =>
    snoozeUntil(choice, nowMs, offsetMinutes).getTime()
    <= Math.max(...SNOOZE_CHOICES_BY_KIND[kind].map((c) => snoozeUntil(c, nowMs, offsetMinutes).getTime()))
