import { describe, expect, it } from "vitest"
import { exhibitionEnvelope, exhibitionStartingOn, startNextExhibition, exhibitionTitle, exhibitionRosterProblem, isInExhibitions, MAX_EXHIBITIONS, sortExhibitions, type ExhibitionRange, extraDayCovers, firstWorkingDate, countEventRunDays, eventSpanDays, holidayApplies, isPastEndDate, MAX_EVENT_DAYS, isIdleHolidayRunFor, isScheduledDay, missingIds, storesWithoutAssigneesOn, workingPeople, type ExtraDayRule } from "./workingDayRules.js"
const d = (s: string) => new Date(`${s}T00:00:00.000Z`)

const SUNDAY = 0
const MONDAY = 1

const person = (id: string, over: Partial<{ departmentId: string | null; storeId: string | null; isActive: boolean; off: number[] }> = {}) => ({
    id,
    departmentId: over.departmentId === undefined ? "accounts" : over.departmentId,
    storeId: over.storeId === undefined ? "solan" : over.storeId,
    isActive: over.isActive ?? true,
    off: over.off ?? [SUNDAY],
})
type P = ReturnType<typeof person>

const ctx = (over: Partial<Parameters<typeof workingPeople<P>>[1]> = {}) => ({
    daily: true,
    holiday: false,
    openDepartmentIds: new Set<string>(),
    weekday: MONDAY,
    activeWeekdays: null,
    extras: [] as ExtraDayRule[],
    onLeave: new Set<string>(),
    offDaysOf: (p: P) => p.off,
    ...over,
})

const ids = (people: P[]) => people.map((p) => p.id)

describe("which recurrences a holiday stops", () => {
    it("stops every repeating checklist but not a one-time one", () => {
        expect(holidayApplies("DAILY")).toBe(true)
        expect(holidayApplies("WEEKLY")).toBe(true)
        expect(holidayApplies("TWICE_WEEKLY")).toBe(true)
        expect(holidayApplies("MONTHLY")).toBe(true)
        expect(holidayApplies("ONE_TIME")).toBe(false)
    })
})

describe("extra working day coverage", () => {
    const anna = person("anna", { departmentId: "accounts", storeId: "solan" })
    it("matches by scope", () => {
        expect(extraDayCovers({ scope: "ALL", targetIds: [] }, anna)).toBe(true)
        expect(extraDayCovers({ scope: "PEOPLE", targetIds: ["anna"] }, anna)).toBe(true)
        expect(extraDayCovers({ scope: "PEOPLE", targetIds: ["bob"] }, anna)).toBe(false)
        expect(extraDayCovers({ scope: "DEPARTMENT", targetIds: ["accounts"] }, anna)).toBe(true)
        expect(extraDayCovers({ scope: "STORE", targetIds: ["rohru"] }, anna)).toBe(false)
    })
    it("never matches a department or store the person does not have", () => {
        const loose = person("x", { departmentId: null, storeId: null })
        expect(extraDayCovers({ scope: "DEPARTMENT", targetIds: ["accounts"] }, loose)).toBe(false)
        expect(extraDayCovers({ scope: "STORE", targetIds: ["solan"] }, loose)).toBe(false)
    })
})

describe("who works on a given day", () => {
    const team = [person("anna"), person("bob", { off: [MONDAY] }), person("cara", { isActive: false })]

    it("keeps active people who are not on their week off", () => {
        expect(ids(workingPeople(team, ctx()))).toEqual(["anna"])
    })

    it("gives nobody a daily run on a holiday", () => {
        expect(workingPeople(team, ctx({ holiday: true }))).toEqual([])
    })

    it("brings back only the people an extra day covers on a holiday", () => {
        const extras: ExtraDayRule[] = [{ scope: "PEOPLE", targetIds: ["bob"] }]
        expect(ids(workingPeople(team, ctx({ holiday: true, extras })))).toEqual(["bob"])
    })

    it("keeps only the open departments working on a holiday, each person still taking their own week off", () => {
        const store = [person("anna"), person("gita", { departmentId: "sales" }), person("hari", { departmentId: "sales", off: [MONDAY] }), person("ivan", { departmentId: null })]
        const openDepartmentIds = new Set(["sales"])
        expect(ids(workingPeople(store, ctx({ holiday: true, openDepartmentIds })))).toEqual(["gita"])
        expect(ids(workingPeople(store, ctx({ holiday: true, openDepartmentIds, daily: false })))).toEqual(["gita", "hari"])
        expect(workingPeople(store, ctx({ holiday: true, openDepartmentIds, activeWeekdays: [2, 3] }))).toEqual([])
    })

    it("lets an extra day override a person's week off and the checklist's own days", () => {
        const extras: ExtraDayRule[] = [{ scope: "ALL", targetIds: [] }]
        expect(ids(workingPeople(team, ctx({ weekday: SUNDAY, activeWeekdays: [1, 2, 3, 4, 5, 6], extras })))).toEqual(["anna", "bob"])
    })

    it("still skips someone on approved leave even when an extra day covers them", () => {
        const extras: ExtraDayRule[] = [{ scope: "ALL", targetIds: [] }]
        expect(ids(workingPeople(team, ctx({ holiday: true, extras, onLeave: new Set(["anna"]) })))).toEqual(["bob"])
    })

    it("does not apply week offs to a weekly checklist, only the holiday", () => {
        const weekly = ctx({ daily: false, weekday: MONDAY })
        expect(ids(workingPeople(team, weekly))).toEqual(["anna", "bob"])
        expect(workingPeople(team, { ...weekly, holiday: true })).toEqual([])
    })

    it("treats a day outside the checklist's active days as off", () => {
        expect(isScheduledDay({ daily: true, holiday: false, weekday: SUNDAY, activeWeekdays: [1, 2, 3, 4, 5, 6] })).toBe(false)
        expect(isScheduledDay({ daily: false, holiday: false, weekday: SUNDAY, activeWeekdays: [1, 2, 3, 4, 5, 6] })).toBe(true)
    })
})

describe("store-only checklists on an off day", () => {
    it("runs only in stores an extra day names, or everywhere for an all-staff day", () => {
        expect(storesWithoutAssigneesOn(["solan", "rohru"], [{ scope: "STORE", targetIds: ["rohru"] }])).toEqual(["rohru"])
        expect(storesWithoutAssigneesOn(["solan", "rohru"], [{ scope: "ALL", targetIds: [] }])).toEqual(["solan", "rohru"])
        expect(storesWithoutAssigneesOn(["solan"], [{ scope: "DEPARTMENT", targetIds: ["accounts"] }])).toEqual([])
    })
})

describe("holiday runs left out of scores", () => {
    const anna = person("anna")
    const run = (over: Partial<{ recurrence: string; complete: boolean; onHoliday: boolean; staysOpen: boolean }> = {}) =>
        ({ recurrence: "DAILY", complete: false, storeId: "solan", onHoliday: true, ...over })

    it("leaves out an unfinished run on a holiday nobody was asked to work", () => {
        expect(isIdleHolidayRunFor(run(), [], [anna])).toBe(true)
    })

    it("now also leaves out a weekly run that fell on a holiday", () => {
        expect(isIdleHolidayRunFor(run({ recurrence: "WEEKLY" }), [], [anna])).toBe(true)
    })

    it("keeps one-time runs, finished runs and normal days", () => {
        expect(isIdleHolidayRunFor(run({ recurrence: "ONE_TIME" }), [], [anna])).toBe(false)
        expect(isIdleHolidayRunFor(run({ complete: true }), [], [anna])).toBe(false)
        expect(isIdleHolidayRunFor(run({ onHoliday: false }), [], [anna])).toBe(false)
        expect(isIdleHolidayRunFor(run({ recurrence: "WEEKLY", staysOpen: true }), [], [anna])).toBe(false)
    })

    it("counts the run when an extra day covers its people or its store", () => {
        expect(isIdleHolidayRunFor(run(), [{ scope: "DEPARTMENT", targetIds: ["accounts"] }], [anna])).toBe(false)
        expect(isIdleHolidayRunFor(run(), [{ scope: "STORE", targetIds: ["solan"] }], [])).toBe(false)
        expect(isIdleHolidayRunFor(run(), [{ scope: "PEOPLE", targetIds: ["bob"] }], [anna])).toBe(true)
    })
})

describe("firstWorkingDate", () => {
    it("returns the period's first day when it is not a holiday", () => {
        expect(firstWorkingDate(d("2026-11-16"), d("2026-11-22"), new Set())).toBe("2026-11-16")
    })

    it("moves to the next day when the first day is a holiday", () => {
        expect(firstWorkingDate(d("2026-11-16"), d("2026-11-22"), new Set(["2026-11-16"]))).toBe("2026-11-17")
    })

    it("keeps moving forward through several holidays in a row", () => {
        expect(firstWorkingDate(d("2026-11-16"), d("2026-11-22"), new Set(["2026-11-16", "2026-11-17", "2026-11-18"]))).toBe("2026-11-19")
    })

    it("gives up (returns null) when every day of the period is a holiday", () => {
        const holidaySet = new Set(["2026-11-16", "2026-11-17", "2026-11-18"])
        expect(firstWorkingDate(d("2026-11-16"), d("2026-11-18"), holidaySet)).toBeNull()
    })

    it("never looks past the period's own end date", () => {
        expect(firstWorkingDate(d("2026-11-16"), d("2026-11-16"), new Set(["2026-11-16"]))).toBeNull()
    })
})

describe("isPastEndDate", () => {
    const end = new Date("2026-12-09T00:00:00.000Z")
    it("keeps running through the last day", () => {
        expect(isPastEndDate(new Date("2026-12-09T00:00:00.000Z"), end)).toBe(false)
        expect(isPastEndDate(new Date("2026-12-05T00:00:00.000Z"), end)).toBe(false)
    })
    it("stops the day after the last day", () => {
        expect(isPastEndDate(new Date("2026-12-10T00:00:00.000Z"), end)).toBe(true)
    })
    it("never ends without a last day", () => {
        expect(isPastEndDate(new Date("2030-01-01T00:00:00.000Z"), null)).toBe(false)
    })
})

describe("exhibition range", () => {
    it("counts days inclusively across a month and a year boundary", () => {
        expect(eventSpanDays(d("2026-12-29"), d("2027-01-02"))).toBe(5)
        expect(eventSpanDays(d("2026-12-05"), d("2026-12-05"))).toBe(1)
    })
    it("is empty when the last day is before the start", () => {
        expect(eventSpanDays(d("2026-12-09"), d("2026-12-05"))).toBe(0)
    })
    it("ignores the time of day", () => {
        expect(eventSpanDays(new Date("2026-12-05T23:59:59.000Z"), new Date("2026-12-06T00:00:01.000Z"))).toBe(2)
    })
    it("counts only picked weekdays", () => {
        // 2026-12-05 is a Saturday: Sat, Sun, Mon, Tue, Wed.
        expect(countEventRunDays(d("2026-12-05"), d("2026-12-09"), [6, 0])).toBe(2)
        expect(countEventRunDays(d("2026-12-05"), d("2026-12-09"), null)).toBe(5)
        expect(countEventRunDays(d("2026-12-05"), d("2026-12-09"), [4])).toBe(0)
    })
    it("stays bounded for a huge range", () => {
        expect(countEventRunDays(d("2000-01-01"), d("2100-01-01"), null)).toBe(MAX_EVENT_DAYS)
    })
})

describe("exhibition roster", () => {
    const december: ExhibitionRange[] = [
        { start: "2026-12-25", end: "2026-12-28", location: "Nahan", venue: "Hotel Kabira", venueClass: "C" },
        { start: "2026-12-02", end: "2026-12-05", location: "Ghumarwin", venue: "Jagan Palace", venueClass: "C" },
        { start: "2026-12-08", end: "2026-12-11", location: "Manali", venueClass: "A" },
    ]

    it("accepts a sound roster in any order", () => {
        expect(exhibitionRosterProblem(december)).toBeNull()
    })

    it("sorts by start day without touching the original", () => {
        expect(sortExhibitions(december).map((r) => r.location)).toEqual(["Ghumarwin", "Manali", "Nahan"])
        expect(december[0]?.location).toBe("Nahan")
    })

    it("takes the first start and the latest end as the envelope", () => {
        expect(exhibitionEnvelope(december)).toEqual({ start: "2026-12-02", end: "2026-12-28" })
        expect(exhibitionEnvelope([{ start: "2026-12-01", end: "2026-12-30" }, { start: "2026-12-05", end: "2026-12-06" }]).end).toBe("2026-12-30")
    })

    it("rejects backwards, unreal, too long and overlapping ranges", () => {
        expect(exhibitionRosterProblem([{ start: "2026-12-05", end: "2026-12-02" }])).toMatch(/before its start/)
        expect(exhibitionRosterProblem([{ start: "2026-02-30", end: "2026-03-02" }])).toMatch(/real start/)
        expect(exhibitionRosterProblem([{ start: "2026-01-01", end: "2027-01-02" }])).toMatch(/at most/)
        expect(exhibitionRosterProblem([{ start: "2026-12-02", end: "2026-12-05" }, { start: "2026-12-05", end: "2026-12-08" }])).toMatch(/share a day/)
        expect(exhibitionRosterProblem([{ start: "2026-12-02", end: "2026-12-05" }, { start: "2026-12-06", end: "2026-12-08" }])).toBeNull()
    })

    it("caps the number of exhibitions", () => {
        const many = Array.from({ length: MAX_EXHIBITIONS + 1 }, (_, i) => {
            const day = new Date(Date.UTC(2026, 0, 1 + i * 3))
            const key = day.toISOString().slice(0, 10)
            return { start: key, end: key }
        })
        expect(exhibitionRosterProblem(many)).toMatch(/at most 60/)
    })

    it("runs only on the roster's days", () => {
        expect(isInExhibitions(d("2026-12-02"), december)).toBe(true)
        expect(isInExhibitions(d("2026-12-05"), december)).toBe(true)
        expect(isInExhibitions(d("2026-12-06"), december)).toBe(false)
        expect(isInExhibitions(d("2026-12-12"), december)).toBe(false)
        expect(isInExhibitions(d("2026-12-28"), december)).toBe(true)
        expect(isInExhibitions(d("2026-12-29"), december)).toBe(false)
    })

    it("treats no roster as every day", () => {
        expect(isInExhibitions(d("2026-12-06"), null)).toBe(true)
        expect(isInExhibitions(d("2026-12-06"), [])).toBe(true)
    })
})

describe("exhibitionTitle", () => {
    const d = (day: string) => new Date(`${day}T00:00:00.000Z`)
    const roster: ExhibitionRange[] = [
        { start: "2026-12-02", end: "2026-12-05", location: "Ghumarwin", venue: "Jagan Palace" },
        { start: "2026-12-08", end: "2026-12-11" },
    ]
    it("names the run after the exhibition's place", () => {
        expect(exhibitionTitle("Security", d("2026-12-02"), roster)).toBe("Security · Ghumarwin, Jagan Palace")
    })
    it("keeps the plain name when no place is set or no exhibition covers the day", () => {
        expect(exhibitionTitle("Security", d("2026-12-09"), roster)).toBe("Security")
        expect(exhibitionTitle("Security", d("2026-12-06"), roster)).toBe("Security")
        expect(exhibitionTitle("Security", d("2026-12-02"), null)).toBe("Security")
    })
})

describe("missingIds", () => {
    it("returns the wanted ids that are not linked yet, in order", () => {
        expect(missingIds(["a", "b", "c"], ["b"])).toEqual(["a", "c"])
    })
    it("returns nothing when everyone is already linked", () => {
        expect(missingIds(["a", "b"], ["b", "a", "z"])).toEqual([])
    })
    it("returns every wanted id once when nothing is linked", () => {
        expect(missingIds(["a", "a", "b"], [])).toEqual(["a", "b"])
    })
})

describe("exhibitionStartingOn", () => {
    const ranges: ExhibitionRange[] = [
        { start: "2026-12-10", end: "2026-12-13", location: " Shimla ", venue: "Mall Road" },
        { start: "2026-12-20", end: "2026-12-22" },
    ]
    it("finds the exhibition that starts on the day, with its place", () => {
        expect(exhibitionStartingOn(ranges, "2026-12-10")).toEqual({ range: ranges[0], place: "Shimla, Mall Road" })
    })
    it("gives no place when the exhibition has none", () => {
        expect(exhibitionStartingOn(ranges, "2026-12-20")?.place).toBeNull()
    })
    it("ignores days inside or outside an exhibition", () => {
        expect(exhibitionStartingOn(ranges, "2026-12-11")).toBeNull()
        expect(exhibitionStartingOn(null, "2026-12-10")).toBeNull()
    })
})

describe("startNextExhibition", () => {
    const running: ExhibitionRange = { start: "2026-12-06", end: "2026-12-12", location: "Solan" }
    it("ends the running exhibition yesterday and starts the new one today", () => {
        const out = startNextExhibition([running], "2026-12-09", { end: "2026-12-11", location: "Shimla" })
        expect(out).toEqual({ ranges: [{ ...running, end: "2026-12-08" }, { start: "2026-12-09", end: "2026-12-11", location: "Shimla" }] })
    })
    it("adds the exhibition when none is running", () => {
        const out = startNextExhibition([{ start: "2026-12-01", end: "2026-12-03" }], "2026-12-09", { end: "2026-12-09" })
        expect("ranges" in out && out.ranges.map((r) => r.start)).toEqual(["2026-12-01", "2026-12-09"])
    })
    it("refuses an exhibition that started today", () => {
        expect(startNextExhibition([running], "2026-12-06", { end: "2026-12-08" })).toHaveProperty("problem")
    })
    it("refuses a last day before today or one running into the next planned exhibition", () => {
        expect(startNextExhibition([running], "2026-12-09", { end: "2026-12-08" })).toHaveProperty("problem")
        const planned: ExhibitionRange = { start: "2026-12-15", end: "2026-12-17" }
        expect(startNextExhibition([running, planned], "2026-12-09", { end: "2026-12-15" })).toEqual({ problem: "The next planned exhibition starts on 2026-12-15. Pick a last day before it" })
        expect(startNextExhibition([running, planned], "2026-12-09", { end: "2026-12-14" })).toHaveProperty("ranges")
    })
})
