import type { ChecklistRecurrence } from "../../db/schema/checklistDefinition.js"

export type DayWindow = { earlyDays: number; lateDays: number }
export type DatedRecurrence = Exclude<ChecklistRecurrence, "DAILY" | "ONE_TIME">

/**
 * How long before its due date a checklist opens, and how long after it can still be filled, when nobody set it.
 * `noticeDays` is how far from the due date the first and the last reminder go out. Keep in step with the client's recurrenceRegistry.
 */
const RULES: Record<DatedRecurrence, DayWindow & { noticeDays: number }> = {
    TWICE_WEEKLY: { earlyDays: 3, lateDays: 0, noticeDays: 3 },
    WEEKLY: { earlyDays: 3, lateDays: 3, noticeDays: 3 },
    TWICE_MONTHLY: { earlyDays: 3, lateDays: 0, noticeDays: 3 },
    MONTHLY: { earlyDays: 5, lateDays: 5, noticeDays: 5 },
    QUARTERLY: { earlyDays: 5, lateDays: 5, noticeDays: 5 },
    YEARLY: { earlyDays: 5, lateDays: 5, noticeDays: 5 },
}

export const DATED_RECURRENCES = Object.keys(RULES) as DatedRecurrence[]

export const isDatedRecurrence = (recurrence: string): recurrence is DatedRecurrence => recurrence in RULES

export const noticeDaysFor = (recurrence: DatedRecurrence): number => RULES[recurrence].noticeDays

export const defaultDayWindow = (recurrence: string): DayWindow =>
    isDatedRecurrence(recurrence) ? { earlyDays: RULES[recurrence].earlyDays, lateDays: RULES[recurrence].lateDays } : { earlyDays: 0, lateDays: 0 }
