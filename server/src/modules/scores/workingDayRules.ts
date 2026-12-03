export type ExtraDayScope = "ALL" | "DEPARTMENT" | "STORE" | "PEOPLE"
export type ExtraDayRule = { scope: ExtraDayScope; targetIds: readonly string[] }
export type WorkingPerson = { id: string; departmentId: string | null; storeId: string | null }

export const MAX_EVENT_DAYS = 366
const EVENT_DAY_MS = 24 * 60 * 60 * 1000
const utcDay = (d: Date): number => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())

/** Calendar days from start to end inclusive, or 0 when end is before start. */
export const eventSpanDays = (start: Date, end: Date): number => Math.max(0, Math.floor((utcDay(end) - utcDay(start)) / EVENT_DAY_MS) + 1)

/** How many days of the span fall on a picked weekday. One pass, never more than MAX_EVENT_DAYS steps. */
export const countEventRunDays = (start: Date, end: Date, weekdays: readonly number[] | null): number => {
    const span = Math.min(eventSpanDays(start, end), MAX_EVENT_DAYS)
    if (!weekdays) return span
    const picked = new Set(weekdays)
    const first = utcDay(start)
    let runs = 0
    for (let i = 0; i < span; i++) if (picked.has(new Date(first + i * EVENT_DAY_MS).getUTCDay())) runs++
    return runs
}

/** A dated run is past an exhibition's last day when its day sorts after that day. */
export const isPastEndDate = (periodStart: Date, endDate: Date | null): boolean =>
    !!endDate && periodStart.toISOString().slice(0, 10) > endDate.toISOString().slice(0, 10)

export const holidayApplies = (recurrence: string): boolean => recurrence !== "ONE_TIME"

const dayStr = (ms: number): string => new Date(ms).toISOString().slice(0, 10)
const DAY_MS = 24 * 60 * 60 * 1000
const MAX_LOOKAHEAD_DAYS = 60

export const firstWorkingDate = (periodStart: Date, periodEnd: Date, holidaySet: ReadonlySet<string>): string | null => {
    const capEndMs = Math.min(periodEnd.getTime(), periodStart.getTime() + MAX_LOOKAHEAD_DAYS * DAY_MS)
    for (let ms = periodStart.getTime(); ms <= capEndMs; ms += DAY_MS) {
        const ds = dayStr(ms)
        if (!holidaySet.has(ds)) return ds
    }
    return null
}

export const extraDayCovers = (extra: ExtraDayRule, person: WorkingPerson): boolean => {
    if (extra.scope === "ALL") return true
    if (extra.scope === "PEOPLE") return extra.targetIds.includes(person.id)
    if (extra.scope === "DEPARTMENT") return !!person.departmentId && extra.targetIds.includes(person.departmentId)
    return !!person.storeId && extra.targetIds.includes(person.storeId)
}

export type WorkingDayContext<P> = {
    daily: boolean
    holiday: boolean
    weekday: number
    activeWeekdays: readonly number[] | null
    extras: readonly ExtraDayRule[]
    onLeave: ReadonlySet<string>
    offDaysOf: (person: P) => readonly number[]
}

export const isScheduledDay = (ctx: Pick<WorkingDayContext<unknown>, "daily" | "holiday" | "weekday" | "activeWeekdays">): boolean =>
    !ctx.holiday && (!ctx.daily || !ctx.activeWeekdays || ctx.activeWeekdays.includes(ctx.weekday))

export const workingPeople = <P extends WorkingPerson & { isActive: boolean }>(people: readonly P[], ctx: WorkingDayContext<P>): P[] => {
    const dayOn = isScheduledDay(ctx)
    return people.filter((p) => {
        if (!p.isActive || ctx.onLeave.has(p.id)) return false
        if (ctx.extras.some((e) => extraDayCovers(e, p))) return true
        return dayOn && (!ctx.daily || !ctx.offDaysOf(p).includes(ctx.weekday))
    })
}

export const storesWithoutAssigneesOn = (
    storeIds: readonly string[],
    extras: readonly ExtraDayRule[],
): string[] => {
    if (extras.some((e) => e.scope === "ALL")) return [...storeIds]
    const covered = new Set(extras.filter((e) => e.scope === "STORE").flatMap((e) => e.targetIds))
    return storeIds.filter((id) => covered.has(id))
}

export const isIdleHolidayRunFor = (
    run: { recurrence: string; complete: boolean; storeId: string; onHoliday: boolean },
    extras: readonly ExtraDayRule[],
    assignees: readonly WorkingPerson[],
): boolean => {
    if (run.complete || !run.onHoliday || !holidayApplies(run.recurrence)) return false
    const covered = assignees.length
        ? extras.some((e) => assignees.some((a) => extraDayCovers(e, a)))
        : storesWithoutAssigneesOn([run.storeId], extras).length > 0
    return !covered
}
