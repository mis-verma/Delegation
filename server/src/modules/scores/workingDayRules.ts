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

export const MAX_EXHIBITIONS = 60

/** One exhibition of a roster: inclusive YYYY-MM-DD days, plus where it is held. */
export type ExhibitionRange = { start: string; end: string; location?: string; venue?: string; venueClass?: string }

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/

/** A YYYY-MM-DD key as UTC midnight, or null for anything that is not a real calendar day. */
export const dayKeyMs = (key: string): number | null => {
    const m = DAY_KEY.exec(key)
    if (!m) return null
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
    const ms = Date.UTC(y, mo - 1, d)
    const back = new Date(ms)
    return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d ? ms : null
}

/** The roster in date order. A copy, so the caller's array is never reordered. */
export const sortExhibitions = (ranges: readonly ExhibitionRange[]): ExhibitionRange[] =>
    [...ranges].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))

/**
 * What is wrong with a roster, or null when it is sound: every range is a real, forward, bounded stretch of days
 * and no two ranges share a day. One sort and one pass, O(n log n) for at most MAX_EXHIBITIONS ranges.
 */
export const exhibitionRosterProblem = (ranges: readonly ExhibitionRange[]): string | null => {
    if (ranges.length > MAX_EXHIBITIONS) return `A roster can hold at most ${MAX_EXHIBITIONS} exhibitions`
    let previousEnd = -Infinity
    for (const range of sortExhibitions(ranges)) {
        const start = dayKeyMs(range.start)
        const end = dayKeyMs(range.end)
        if (start === null || end === null) return "Every exhibition needs a real start and last day"
        if (end < start) return "An exhibition's last day can't be before its start"
        if ((end - start) / EVENT_DAY_MS + 1 > MAX_EVENT_DAYS) return `An exhibition can run at most ${MAX_EVENT_DAYS} days`
        if (start <= previousEnd) return "Two exhibitions share a day. Each day can belong to one exhibition only"
        previousEnd = end
    }
    return null
}

/** The first and last day a roster covers, taken as the checklist's own start and last day. */
export const exhibitionEnvelope = (ranges: readonly ExhibitionRange[]): { start: string; end: string } => {
    const [first, ...rest] = sortExhibitions(ranges)
    if (!first) throw new Error("A roster has no exhibitions")
    return { start: first.start, end: rest.reduce((last, r) => (r.end > last ? r.end : last), first.end) }
}

/** True when a run's day falls inside one of the roster's ranges. No roster means every day counts. */
export const isInExhibitions = (periodStart: Date, ranges: readonly ExhibitionRange[] | null): boolean => {
    if (!ranges?.length) return true
    const day = periodStart.toISOString().slice(0, 10)
    return ranges.some((r) => day >= r.start && day <= r.end)
}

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
    /** Departments a holiday does not stop. For their people it is a day like any other. */
    openDepartmentIds: ReadonlySet<string>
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
    const openDayOn = isScheduledDay({ ...ctx, holiday: false })
    return people.filter((p) => {
        if (!p.isActive || ctx.onLeave.has(p.id)) return false
        if (ctx.extras.some((e) => extraDayCovers(e, p))) return true
        const scheduled = p.departmentId && ctx.openDepartmentIds.has(p.departmentId) ? openDayOn : dayOn
        return scheduled && (!ctx.daily || !ctx.offDaysOf(p).includes(ctx.weekday))
    })
}

export const missingIds = (wanted: Iterable<string>, linked: Iterable<string>): string[] => {
    const have = new Set(linked)
    return [...new Set(wanted)].filter((id) => !have.has(id))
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
    run: { recurrence: string; complete: boolean; storeId: string; onHoliday: boolean; staysOpen?: boolean },
    extras: readonly ExtraDayRule[],
    assignees: readonly WorkingPerson[],
): boolean => {
    // A run that stays open had its whole week or month, whatever day that ended on.
    if (run.complete || run.staysOpen || !run.onHoliday || !holidayApplies(run.recurrence)) return false
    const covered = assignees.length
        ? extras.some((e) => assignees.some((a) => extraDayCovers(e, a)))
        : storesWithoutAssigneesOn([run.storeId], extras).length > 0
    return !covered
}

/** The run's title for the exhibition that covers a day: "Name · Location, Venue". The name alone when none covers it or no place is set. */
export const exhibitionTitle = (name: string, periodStart: Date, ranges: readonly ExhibitionRange[] | null): string => {
    const day = periodStart.toISOString().slice(0, 10)
    const hit = ranges?.find((r) => day >= r.start && day <= r.end)
    const place = [hit?.location?.trim(), hit?.venue?.trim()].filter(Boolean).join(", ")
    return place ? `${name} · ${place}`.slice(0, 191) : name
}

/** The exhibition that starts on `day` (YYYY-MM-DD), with its place as "Location, Venue" when one is set. */
export const exhibitionStartingOn = (ranges: readonly ExhibitionRange[] | null, day: string): { range: ExhibitionRange; place: string | null } | null => {
    const range = ranges?.find((r) => r.start === day)
    if (!range) return null
    const place = [range.location?.trim(), range.venue?.trim()].filter(Boolean).join(", ")
    return { range, place: place || null }
}

const shiftDayKey = (key: string, days: number): string => new Date((dayKeyMs(key) ?? 0) + days * EVENT_DAY_MS).toISOString().slice(0, 10)

export type NextExhibition = { end: string; location?: string; venue?: string; venueClass?: string }

/**
 * The roster after starting a new exhibition today: the one running now ends yesterday (its run closes and stays in
 * history), and the new one runs from today to `next.end`. Gives a problem in words instead when that can't be done.
 */
export const startNextExhibition = (
    ranges: readonly ExhibitionRange[],
    today: string,
    next: NextExhibition,
): { ranges: ExhibitionRange[] } | { problem: string } => {
    const endMs = dayKeyMs(next.end)
    if (endMs === null) return { problem: "Pick a real last day" }
    if (next.end < today) return { problem: "The new exhibition's last day can't be before today" }
    const current = ranges.find((r) => r.start <= today && today <= r.end)
    if (current?.start === today) return { problem: "This exhibition started today. Change its dates on the checklist instead" }
    const clash = ranges.find((r) => r.start > today && r.start <= next.end)
    if (clash) return { problem: `The next planned exhibition starts on ${clash.start}. Pick a last day before it` }
    const kept = ranges.map((r) => (r === current ? { ...r, end: shiftDayKey(today, -1) } : r))
    const added: ExhibitionRange = { start: today, end: next.end, location: next.location, venue: next.venue, venueClass: next.venueClass }
    const result = sortExhibitions([...kept, Object.fromEntries(Object.entries(added).filter(([, v]) => v !== undefined)) as ExhibitionRange])
    const problem = exhibitionRosterProblem(result)
    return problem ? { problem } : { ranges: result }
}
