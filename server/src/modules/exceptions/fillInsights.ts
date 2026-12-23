import type { PersonRunFact } from "./personFill.js"
import { dayIsOpen } from "./personFill.js"
import { pct } from "../scores/scoreFormulas.js"

export type DayTally = { total: number; missed: number; done: number; late: number; started: number; upcoming: number }

/** What each person's runs add up to on every day they are due. */
export const tallyByDay = (runs: readonly PersonRunFact[]): Map<string, DayTally> => {
    const out = new Map<string, DayTally>()
    for (const r of runs) {
        let t = out.get(r.day)
        if (!t) out.set(r.day, (t = { total: 0, missed: 0, done: 0, late: 0, started: 0, upcoming: 0 }))
        t.total += 1
        if (r.late) t.late += 1
        if (r.filled) t.done += 1
        if (r.missed) t.missed += 1
        if (r.filled || r.missed) continue
        if (r.doneItems > 0) t.started += 1
        else if (r.opened === false) t.upcoming += 1
    }
    return out
}

export type FillTotals = { due: number; done: number; onTime: number; late: number; missed: number; completionPct: number | null; onTimePct: number | null }

/** Runs that count, once each however many people share them: everything due so far except a day still in progress. */
export const countedRuns = (runsByPerson: Iterable<readonly PersonRunFact[]>, today: string): PersonRunFact[] => {
    const counted = new Map<string, PersonRunFact>()
    for (const runs of runsByPerson) {
        const byDay = new Map<string, PersonRunFact[]>()
        for (const r of runs) {
            const list = byDay.get(r.day)
            if (list) list.push(r)
            else byDay.set(r.day, [r])
        }
        for (const [day, list] of byDay) {
            if (day > today || dayIsOpen(list, day, today)) continue
            for (const r of list) counted.set(r.instanceId, r)
        }
    }
    return [...counted.values()]
}

export const fillTotals = (runs: readonly PersonRunFact[]): FillTotals => {
    const missed = runs.filter((r) => r.missed).length
    const onTime = runs.filter((r) => r.onTime).length
    const late = runs.filter((r) => r.late).length
    const done = runs.length - missed
    return { due: runs.length, done, onTime, late, missed, completionPct: pct(done, runs.length), onTimePct: pct(onTime, onTime + late) }
}

const TOP_MISSED = 3
const MIN_WEEKDAY_DUE = 5

export type MissedChecklist = { definitionId: string; name: string; missed: number; due: number }
export type WeekdayMisses = { weekday: number; missed: number; due: number }

/** The checklists missed most, by count. */
export const mostMissed = (runs: readonly PersonRunFact[]): MissedChecklist[] => {
    const byChecklist = new Map<string, MissedChecklist>()
    for (const r of runs) {
        if (!r.definitionId) continue
        let row = byChecklist.get(r.definitionId)
        if (!row) byChecklist.set(r.definitionId, (row = { definitionId: r.definitionId, name: r.checklistName ?? "Checklist", missed: 0, due: 0 }))
        row.due += 1
        if (r.missed) row.missed += 1
    }
    return [...byChecklist.values()]
        .filter((c) => c.missed > 0)
        .sort((a, b) => b.missed - a.missed || b.missed / b.due - a.missed / a.due || a.name.localeCompare(b.name))
        .slice(0, TOP_MISSED)
}

/** The weekday with the largest share of its checklists missed. Null when no weekday has enough due to say so. */
export const worstWeekday = (runs: readonly PersonRunFact[]): WeekdayMisses | null => {
    const days = Array.from({ length: 7 }, (_, weekday): WeekdayMisses => ({ weekday, missed: 0, due: 0 }))
    for (const r of runs) {
        const slot = days[new Date(`${r.day}T00:00:00.000Z`).getUTCDay()]
        if (!slot) continue
        slot.due += 1
        if (r.missed) slot.missed += 1
    }
    const ranked = days
        .filter((d) => d.missed > 0 && d.due >= MIN_WEEKDAY_DUE)
        .sort((a, b) => b.missed / b.due - a.missed / a.due || b.missed - a.missed)
    return ranked[0] ?? null
}
