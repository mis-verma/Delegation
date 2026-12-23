import { describe, expect, it } from "vitest"
import { countedRuns, fillTotals, mostMissed, tallyByDay, worstWeekday } from "./fillInsights.js"
import type { PersonRunFact } from "./personFill.js"

const TODAY = "2026-12-23" // a Wednesday
const run = (instanceId: string, day: string, over: Partial<PersonRunFact> = {}): PersonRunFact => ({
    instanceId, day, totalItems: 10, doneItems: 10, missed: false, filled: true, onTime: true, late: false, opened: true, definitionId: "open", checklistName: "Opening", ...over,
})
const missed = (id: string, day: string, over: Partial<PersonRunFact> = {}) => run(id, day, { doneItems: 0, missed: true, filled: false, onTime: false, ...over })
const waiting = (id: string, over: Partial<PersonRunFact> = {}) => run(id, TODAY, { doneItems: 0, filled: false, onTime: false, ...over })

describe("tallyByDay", () => {
    it("splits a day into filled, late, missed, started and not open yet", () => {
        const day = tallyByDay([
            run("a", TODAY), run("b", TODAY, { onTime: false, late: true }), missed("c", TODAY),
            waiting("d", { doneItems: 4 }), waiting("e", { opened: false }), waiting("f"),
        ]).get(TODAY)
        expect(day).toEqual({ total: 6, missed: 1, done: 2, late: 1, started: 1, upcoming: 1 })
    })

    it("counts a run sent in unfinished at its deadline as both sent in and missed", () => {
        expect(tallyByDay([run("a", "2026-12-22", { doneItems: 3, missed: true, onTime: false })]).get("2026-12-22")).toMatchObject({ total: 1, missed: 1, done: 1, started: 0 })
    })
})

describe("countedRuns and fillTotals", () => {
    it("counts a run shared by two people once", () => {
        expect(fillTotals(countedRuns([[run("a", "2026-12-22")], [run("a", "2026-12-22"), missed("b", "2026-12-22")]], TODAY))).toMatchObject({ due: 2, done: 1, missed: 1, completionPct: 50 })
    })

    it("leaves out a day still in progress, and days to come", () => {
        expect(countedRuns([[run("a", TODAY), waiting("b"), run("c", "2026-12-24")]], TODAY)).toEqual([])
    })

    it("measures on time against the finished ones only", () => {
        const totals = fillTotals([run("a", "2026-12-21"), run("b", "2026-12-21", { onTime: false, late: true }), missed("c", "2026-12-21")])
        expect(totals).toMatchObject({ due: 3, done: 2, onTime: 1, late: 1, missed: 1, onTimePct: 50 })
    })

    it("has no percentages when nothing was due", () => {
        expect(fillTotals([])).toMatchObject({ due: 0, completionPct: null, onTimePct: null })
    })
})

describe("mostMissed", () => {
    it("lists the three missed most, and never one that was always filled", () => {
        const runs = ["one", "two", "three", "four"].flatMap((name, i) =>
            Array.from({ length: i + 1 }, (_, n) => missed(`${name}${n}`, "2026-12-21", { definitionId: name, checklistName: name })))
        const rows = mostMissed([...runs, run("ok", "2026-12-21")])
        expect(rows.map((r) => [r.name, r.missed])).toEqual([["four", 4], ["three", 3], ["two", 2]])
    })
})

describe("worstWeekday", () => {
    it("goes by the share missed, not the count", () => {
        const mondays = Array.from({ length: 20 }, (_, i) => (i < 4 ? missed(`m${i}`, "2026-12-21") : run(`m${i}`, "2026-12-21")))
        const tuesdays = Array.from({ length: 5 }, (_, i) => (i < 3 ? missed(`t${i}`, "2026-12-22") : run(`t${i}`, "2026-12-22")))
        expect(worstWeekday([...mondays, ...tuesdays])).toEqual({ weekday: 2, missed: 3, due: 5 })
    })

    it("says nothing when too little was due to judge", () => {
        expect(worstWeekday([missed("a", "2026-12-21")])).toBeNull()
    })
})
