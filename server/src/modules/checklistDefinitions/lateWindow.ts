import { clockParts } from "../../utils/clock.js"
import { defaultDayWindow } from "./dayWindow.js"
export type LateWindowInput = {
    recurrence: string
    opensTime?: string | null
    cutoffTime?: string | null
    lateUntilTime?: string | null
}

export const END_OF_DAY_CUTOFF = "00:00"

export const isOvernightWindow = (opensTime: string | null | undefined, cutoffTime: string | null | undefined): boolean =>
    !!opensTime && !!cutoffTime && cutoffTime !== END_OF_DAY_CUTOFF && cutoffTime < opensTime

export const isTimedRecurrence = (recurrence: string): boolean => recurrence === "DAILY" || recurrence === "ONE_TIME"

export const windowTimesFor = (recurrence: string, input: { opensTime?: string | null; cutoffTime?: string | null; lateUntilTime?: string | null }) =>
    isTimedRecurrence(recurrence)
        ? { opensTime: input.opensTime ?? null, cutoffTime: input.cutoffTime ?? null, lateUntilTime: input.lateUntilTime ?? null }
        : { opensTime: null, cutoffTime: null, lateUntilTime: null }

export type DayWindowInput = { earlyDays?: number | null; lateDays?: number | null }

export const definitionDayWindow = (recurrence: string, input: DayWindowInput) => {
    const fallback = defaultDayWindow(recurrence)
    return { earlyDays: input.earlyDays ?? fallback.earlyDays, lateDays: input.lateDays ?? fallback.lateDays }
}

export const runDayWindowFor = (recurrence: string, input: DayWindowInput) =>
    isTimedRecurrence(recurrence) ? { earlyDays: 0, lateDays: 0 } : definitionDayWindow(recurrence, input)

const STAYS_OPEN_RECURRENCES: readonly string[] = ["WEEKLY", "MONTHLY"]

export const canStayOpen = (recurrence: string): boolean => STAYS_OPEN_RECURRENCES.includes(recurrence)

/** Open any day of its week or month and until it is submitted. Only weekly and monthly checklists can be. */
export const staysOpenFor = (recurrence: string, input: { staysOpen?: boolean | null }): boolean =>
    !!input.staysOpen && canStayOpen(recurrence)

export type HeadWindowInput = { isCritical: boolean; headGraceDays: number; staysOpen?: boolean | null }

/** Critical only means something where people get days, not hours, and where a run can be missed: one that stays open can't. */
export const runHeadWindowFor = (recurrence: string, input: HeadWindowInput): Pick<HeadWindowInput, "isCritical" | "headGraceDays"> =>
    input.isCritical && !isTimedRecurrence(recurrence) && !staysOpenFor(recurrence, input)
        ? { isCritical: true, headGraceDays: input.headGraceDays }
        : { isCritical: false, headGraceDays: 0 }

export const runEarlyDays = (run: { recurrence?: string; earlyDays?: number | null }): number =>
    !run.recurrence || isTimedRecurrence(run.recurrence) ? 0 : run.earlyDays ?? defaultDayWindow(run.recurrence).earlyDays

export const runLateDays = (run: { recurrence?: string; lateDays?: number | null }): number =>
    !run.recurrence || isTimedRecurrence(run.recurrence) ? 0 : run.lateDays ?? 0

export const sameOpenAndCloseProblem = (input: { opensTime?: string | null; cutoffTime?: string | null }): string | null =>
    input.opensTime && input.cutoffTime && input.opensTime === input.cutoffTime ? "Opening and closing can't be the same time." : null

const localDateKey = (date: Date, offsetMinutes: number): string => new Date(date.getTime() + offsetMinutes * 60_000).toISOString().slice(0, 10)

export const isBeforeToday = (date: Date, now: Date, offsetMinutes: number): boolean =>
    localDateKey(date, offsetMinutes) < localDateKey(now, offsetMinutes)

export const sameLocalDate = (a: Date, b: Date, offsetMinutes: number): boolean =>
    localDateKey(a, offsetMinutes) === localDateKey(b, offsetMinutes)

export const lateWindowProblem = (input: LateWindowInput): string | null => {
    if (!input.lateUntilTime) return null
    if (input.recurrence !== "DAILY" && input.recurrence !== "ONE_TIME") return "A late window only works on daily or one-time checklists."
    if (!input.cutoffTime) return "Set a closing time before adding a late window."
    if (input.cutoffTime === END_OF_DAY_CUTOFF) return "A late window can't be used when the checklist closes at the end of the day."
    if (isOvernightWindow(input.opensTime, input.cutoffTime)) return "A late window can't be used when the checklist closes after midnight."
    if (input.lateUntilTime <= input.cutoffTime) return "The late window must end after the closing time."
    return null
}

export const formatClock = (time: string): string => {
    const [hours, minutes] = clockParts(time)
    const hour12 = hours % 12 === 0 ? 12 : hours % 12
    return `${hour12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`
}
