import type { ChecklistRecurrence } from "../db/schema/checklistDefinition.js"

export type Period = { periodKey: string; periodStart: Date; periodEnd: Date }

const MS_PER_DAY = 24 * 60 * 60 * 1000

const toDateOnlyUTC = (date: Date, offsetMinutes: number): Date => {
    const shifted = new Date(date.getTime() + offsetMinutes * 60_000)
    return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()))
}

const addDaysUTC = (date: Date, days: number): Date => {
    const result = new Date(date)
    result.setUTCDate(result.getUTCDate() + days)
    return result
}

const addMonthsClamped = (date: Date, months: number): Date => {
    const year = date.getUTCFullYear()
    const month = date.getUTCMonth() + months
    const day = date.getUTCDate()
    const lastDayOfTargetMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
    return new Date(Date.UTC(year, month, Math.min(day, lastDayOfTargetMonth)))
}

const daysBetweenUTC = (from: Date, to: Date): number => Math.floor((to.getTime() - from.getTime()) / MS_PER_DAY)

const monthsBetweenUTC = (from: Date, to: Date): number =>
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth())

const formatDateKey = (date: Date): string => date.toISOString().slice(0, 10)

const steppedDayPeriod = (anchor: Date, today: Date, stepDays: number): Period | null => {
    if (today < anchor) return null
    const elapsedDays = daysBetweenUTC(anchor, today)
    const periods = Math.floor(elapsedDays / stepDays)
    const periodStart = addDaysUTC(anchor, periods * stepDays)
    return { periodKey: formatDateKey(periodStart), periodStart, periodEnd: addDaysUTC(periodStart, stepDays) }
}

const dayPeriod = (day: Date): Period => ({ periodKey: formatDateKey(day), periodStart: day, periodEnd: addDaysUTC(day, 1) })

const MONTH_STEP: Partial<Record<ChecklistRecurrence, number>> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 }

type PickedDays = readonly number[] | null

const lastDayOfMonth = (day: Date): number => new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate()

const onPickedMonthDay = (day: Date, picked: readonly number[]): boolean =>
    picked.some((n) => Math.min(n, lastDayOfMonth(day)) === day.getUTCDate())

const PICKED_DAY_MATCH: Partial<Record<ChecklistRecurrence, (day: Date, picked: readonly number[]) => boolean>> = {
    TWICE_WEEKLY: (day, picked) => picked.includes(day.getUTCDay()),
    TWICE_MONTHLY: onPickedMonthDay,
}

const isMonthlyDueDay = (day: Date, picked: PickedDays): boolean =>
    picked?.length ? onPickedMonthDay(day, picked) : day.getUTCDate() === lastDayOfMonth(day)

const occurrenceOn = (recurrence: ChecklistRecurrence, anchor: Date, day: Date, picked: PickedDays = null): Period | null => {
    if (day < anchor) return null
    const pickedMatch = PICKED_DAY_MATCH[recurrence]
    if (pickedMatch) return picked && picked.length > 0 && pickedMatch(day, picked) ? dayPeriod(day) : null
    if (recurrence === "WEEKLY") return daysBetweenUTC(anchor, day) % 7 === 0 ? dayPeriod(day) : null
    // A monthly run is due on its picked date (the last day in shorter months), or on the last day of every month
    // when no date is picked, from the month it starts in.
    if (recurrence === "MONTHLY") return isMonthlyDueDay(day, picked) ? dayPeriod(day) : null
    const step = MONTH_STEP[recurrence]
    if (!step) return null
    const months = monthsBetweenUTC(anchor, day)
    if (months % step !== 0) return null
    return addMonthsClamped(anchor, months).getTime() === day.getTime() ? dayPeriod(day) : null
}

/** One exhibition of a roster, as inclusive YYYY-MM-DD days. */
export type ExhibitionSpan = { start: string; end: string }

/**
 * The run of the exhibition that covers `today`, or null on a day between exhibitions. The whole exhibition is one
 * period: it is keyed by its first day and ends when its last day does, so staff fill one checklist across the run
 * and the next exhibition starts a new one.
 */
export const exhibitionPeriodOn = (ranges: readonly ExhibitionSpan[], today: Date): Period | null => {
    const day = formatDateKey(today)
    const hit = ranges.find((r) => day >= r.start && day <= r.end)
    if (!hit) return null
    const periodStart = new Date(`${hit.start}T00:00:00.000Z`)
    return { periodKey: hit.start, periodStart, periodEnd: addDaysUTC(new Date(`${hit.end}T00:00:00.000Z`), 1) }
}

const openCycleAround = (recurrence: ChecklistRecurrence, day: Date): { first: Date; last: Date } => {
    if (recurrence === "MONTHLY") {
        const month = [day.getUTCFullYear(), day.getUTCMonth()] as const
        return { first: new Date(Date.UTC(...month, 1)), last: new Date(Date.UTC(month[0], month[1] + 1, 0)) }
    }
    const first = addDaysUTC(day, -((day.getUTCDay() + 6) % 7))
    return { first, last: addDaysUTC(first, 6) }
}

/**
 * The week (Monday to Sunday) or month `now` falls in, for a checklist open on any day of it: due on its last day and
 * open from its first, or from the start date in the cycle it starts in. `firstDay` is the cycle's own first day.
 */
export const getOpenCycle = (recurrence: ChecklistRecurrence, startDate: Date, now: Date, offsetMinutes: number): (Period & { earlyDays: number; firstDay: Date }) | null => {
    const anchor = toDateOnlyUTC(startDate, offsetMinutes)
    const today = toDateOnlyUTC(now, offsetMinutes)
    if (today < anchor) return null
    const { first, last } = openCycleAround(recurrence, today)
    return { ...dayPeriod(last), earlyDays: daysBetweenUTC(anchor > first ? anchor : first, last), firstDay: first }
}

/** Every due day between two days of a checklist that is open all week or month, with how long before it opens. */
export const openCyclesBetween = (recurrence: ChecklistRecurrence, startDate: Date, offsetMinutes: number, fromKey: string, toKey: string): { dueOn: string; earlyDays: number }[] => {
    const anchor = toDateOnlyUTC(startDate, offsetMinutes)
    const from = new Date(`${fromKey}T00:00:00.000Z`)
    const cycles: { dueOn: string; earlyDays: number }[] = []
    for (let day = anchor > from ? anchor : from; ; ) {
        const { first, last } = openCycleAround(recurrence, day)
        const dueOn = formatDateKey(last)
        if (dueOn > toKey) return cycles
        cycles.push({ dueOn, earlyDays: daysBetweenUTC(anchor > first ? anchor : first, last) })
        day = addDaysUTC(last, 1)
    }
}

const ONE_TIME_KEY = "ONE_TIME"

export const getCurrentPeriod = (
    recurrence: ChecklistRecurrence,
    startDate: Date,
    now: Date,
    offsetMinutes: number,
    picked: PickedDays = null,
    exhibitions: readonly ExhibitionSpan[] | null = null,
): Period | null => {
    const anchor = toDateOnlyUTC(startDate, offsetMinutes)
    const today = toDateOnlyUTC(now, offsetMinutes)

    switch (recurrence) {
        case "DAILY":
            return exhibitions?.length ? exhibitionPeriodOn(exhibitions, today) : steppedDayPeriod(anchor, today, 1)
        case "WEEKLY":
        case "TWICE_WEEKLY":
        case "MONTHLY":
        case "TWICE_MONTHLY":
        case "QUARTERLY":
        case "YEARLY":
            return occurrenceOn(recurrence, anchor, today, picked)
        case "ONE_TIME":
            if (today < anchor) return null
            return { periodKey: ONE_TIME_KEY, periodStart: anchor, periodEnd: addDaysUTC(anchor, 1) }
    }
}

export const UPCOMING_LEAD_DAYS = 3

export const getUpcomingPeriod = (
    recurrence: ChecklistRecurrence,
    startDate: Date,
    now: Date,
    offsetMinutes: number,
    leadDays: number = UPCOMING_LEAD_DAYS,
    picked: PickedDays = null,
    exhibitions: readonly ExhibitionSpan[] | null = null,
): Period | null => {
    // An exhibition run shows only from its own first day, never ahead of it.
    if (recurrence === "DAILY" || recurrence === "ONE_TIME" || exhibitions?.length) return null
    const anchor = toDateOnlyUTC(startDate, offsetMinutes)
    const today = toDateOnlyUTC(now, offsetMinutes)
    for (let ahead = 1; ahead <= leadDays; ahead++) {
        const found = occurrenceOn(recurrence, anchor, addDaysUTC(today, ahead), picked)
        if (found) return found
    }
    return null
}

const MAX_DUE_DAY_SPAN = 400

export const dueDaysBetween = (
    recurrence: ChecklistRecurrence,
    startDate: Date,
    offsetMinutes: number,
    picked: PickedDays,
    fromKey: string,
    toKey: string,
): string[] => {
    if (recurrence === "DAILY" || recurrence === "ONE_TIME") return []
    const anchor = toDateOnlyUTC(startDate, offsetMinutes)
    const days: string[] = []
    let day = new Date(`${fromKey}T00:00:00.000Z`)
    for (let step = 0; step <= MAX_DUE_DAY_SPAN && formatDateKey(day) <= toKey; step++, day = addDaysUTC(day, 1)) {
        if (occurrenceOn(recurrence, anchor, day, picked)) days.push(formatDateKey(day))
    }
    return days
}

const NEXT_DUE_LOOKAHEAD_DAYS = 370

/** The first due day after `today` of a checklist that is not open yet: one whose opening, `earlyDays` before it, is still ahead. */
export const nextDueToOpen = (recurrence: ChecklistRecurrence, startDate: Date, now: Date, offsetMinutes: number, earlyDays: number, picked: PickedDays): string | null => {
    if (recurrence === "DAILY" || recurrence === "ONE_TIME") return null
    const anchor = toDateOnlyUTC(startDate, offsetMinutes)
    const firstUnopened = addDaysUTC(toDateOnlyUTC(now, offsetMinutes), earlyDays + 1)
    const from = anchor > firstUnopened ? anchor : firstUnopened
    for (let ahead = 0; ahead <= NEXT_DUE_LOOKAHEAD_DAYS; ahead++) {
        const day = addDaysUTC(from, ahead)
        if (occurrenceOn(recurrence, anchor, day, picked)) return formatDateKey(day)
    }
    return null
}

/** The next week or month a checklist that is open all of it opens in, after the one `now` falls in. */
export const nextCycleToOpen = (recurrence: ChecklistRecurrence, startDate: Date, now: Date, offsetMinutes: number): { dueOn: string; earlyDays: number } => {
    const anchor = toDateOnlyUTC(startDate, offsetMinutes)
    const today = toDateOnlyUTC(now, offsetMinutes)
    const opensOn = anchor > today ? anchor : addDaysUTC(openCycleAround(recurrence, today).last, 1)
    const { last } = openCycleAround(recurrence, opensOn)
    return { dueOn: formatDateKey(last), earlyDays: daysBetweenUTC(opensOn, last) }
}
