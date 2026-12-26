import { describe, expect, it } from "vitest"
import { defaultDayWindow, type DatedRecurrence } from "../checklistDefinitions/dayWindow.js"
import { marksToSave, noticeContent, planNotices, reminderDays, reminderDue, type PendingRun, type RunQuestions } from "./pendingNotice.js"

const DUE = Date.parse("2027-01-10")

const run = (patch: Partial<PendingRun> = {}): PendingRun => {
    const recurrence = patch.recurrence ?? "MONTHLY"
    return { id: "a", title: "Store audit", recurrence, dueOn: new Date(DUE), daysLeft: 5, dueNoticeDaysLeft: null, ...defaultDayWindow(recurrence), ...patch }
}

const questions = (counts: Record<string, number>) =>
    new Map<string, RunQuestions>(Object.entries(counts).map(([id, total]) => [id, { total, first: "GST paid?" }]))

/** The days, counted down to the due day, on which a run checked daily sends a reminder. */
const timeline = (patch: Partial<PendingRun>, from = 12, to = -12) => {
    const sent: number[] = []
    for (let daysLeft = from; daysLeft >= to; daysLeft--) {
        const day = reminderDue(run({ ...patch, daysLeft, dueNoticeDaysLeft: sent.at(-1) ?? null }))
        if (day !== null) sent.push(day)
    }
    return sent
}

describe("reminder days", () => {
    it.each<[DatedRecurrence, number[]]>([
        ["MONTHLY", [5, 2, 1, -1, -5]],
        ["QUARTERLY", [5, 2, 1, -1, -5]],
        ["YEARLY", [5, 2, 1, -1, -5]],
        ["WEEKLY", [3, 2, 1, -1, -3]],
        ["TWICE_WEEKLY", [3, 2, 1]],
        ["TWICE_MONTHLY", [3, 2, 1]],
    ])("reminds a %s run on its own days", (recurrence, days) => {
        expect(timeline({ recurrence })).toEqual(days)
    })

    it("never reminds on a day the run can't be filled", () => {
        expect(reminderDays(run({ earlyDays: 2, lateDays: 0 }))).toEqual([2, 1])
        expect(reminderDays(run({ earlyDays: 0, lateDays: 1 }))).toEqual([0, -1])
        expect(reminderDays(run({ earlyDays: 10, lateDays: 10 }))).toEqual([5, 2, 1, -1, -5])
    })

    it("catches up once on a missed day, then stays quiet", () => {
        expect(reminderDue(run({ daysLeft: 4 }))).toBe(5)
        expect(reminderDue(run({ daysLeft: 4, dueNoticeDaysLeft: 5 }))).toBeNull()
        expect(reminderDue(run({ daysLeft: -3, dueNoticeDaysLeft: 5 }))).toBe(-1)
        expect(reminderDue(run({ daysLeft: 8 }))).toBeNull()
    })
})

describe("a run that stays open", () => {
    const weekly = { recurrence: "WEEKLY", earlyDays: 6, lateDays: 0, staysOpen: true } as const

    it("is mentioned the day after it was due, then every week", () => {
        expect(timeline(weekly, 6, -22)).toEqual([3, 2, 1, -1, -7, -14, -21])
    })

    it("names no last day", () => {
        expect(noticeContent([run({ ...weekly, daysLeft: -7 })], questions({ a: 4 })).message).toMatch(/It stays open until you submit it/)
    })
})

describe("planNotices", () => {
    const assignees = new Map([["a", ["u1", "u2"]], ["b", ["u1"]], ["w", ["u1"]]])
    const runs = [run({ id: "a", daysLeft: 5 }), run({ id: "b", daysLeft: 1 }), run({ id: "w", recurrence: "WEEKLY", daysLeft: 3 })]
    const plan = (due: string[]) => planNotices(runs, new Set(due), assignees).map((n) => ({ to: n.recipientIds, runs: n.runs.map((r) => r.id) }))

    it("sends each person one notice per recurrence, most urgent first", () => {
        expect(plan(["a"])).toEqual([{ to: ["u1"], runs: ["b", "a"] }, { to: ["u2"], runs: ["a"] }])
        expect(plan(["w"])).toEqual([{ to: ["u1"], runs: ["w"] }])
    })

    it("shares a notice between people waiting on the same runs, and skips runs with nobody on them", () => {
        expect(planNotices([run()], new Set(["a"]), assignees)).toMatchObject([{ recipientIds: ["u1", "u2"] }])
        expect(planNotices([run()], new Set(["a"]), new Map())).toEqual([])
    })
})

describe("noticeContent", () => {
    it("names the question only when it is the only one waiting", () => {
        expect(noticeContent([run()], questions({ a: 1 }))).toEqual({
            type: "CHECKLIST_UPCOMING",
            title: "Due in 5 days: GST paid?",
            message: 'Your monthly task "GST paid?" is pending; please fill it out. It is due on Sun, 10 Jan. You can submit it early.',
            checklistInstanceId: "a",
        })
        expect(noticeContent([run()], questions({ a: 10 }))).toMatchObject({
            title: "Due in 5 days: Store audit",
            message: "Your monthly checklist is pending; please fill it out. It is due on Sun, 10 Jan. You can submit it early.",
        })
    })

    it("sums up several checklists and opens the list", () => {
        expect(noticeContent([run({ daysLeft: 1 }), run({ id: "b" })], questions({ a: 1, b: 1 }))).toEqual({
            type: "CHECKLIST_DUE_COUNTDOWN",
            title: "Due tomorrow: 2 monthly checklists",
            message: "Your 2 monthly checklists are pending; please fill them out. The first is due on Sun, 10 Jan. You can submit them early.",
            checklistInstanceId: undefined,
        })
    })

    it("says until when a late one can still be submitted", () => {
        const late = noticeContent([run({ recurrence: "WEEKLY", daysLeft: -1 })], questions({ a: 4 }))
        expect(late).toMatchObject({ type: "CHECKLIST_OVERDUE", title: "Overdue: Store audit" })
        expect(late.message).toBe("Your weekly checklist is pending; please fill it out. It was due on Sun, 10 Jan. You can still submit it until the end of Wed, 13 Jan; it counts as filled late.")
        expect(noticeContent([run({ daysLeft: -5 })], questions({ a: 4 })).title).toBe("Overdue, last day: Store audit")
    })

    it("fits a long question into the title", () => {
        const long = new Map([["a", { total: 1, first: `${"Check the locker ".repeat(30)}\nnow` }]])
        expect(noticeContent([run()], long).title.length).toBeLessThanOrEqual(191)
    })
})

describe("marksToSave", () => {
    it("leaves out runs whose notice failed, so they are tried again", () => {
        const due = new Map([["a", 5], ["b", 5], ["c", -1]])
        expect([...marksToSave(due, [{ recipientIds: ["u1"], runs: [run({ id: "b" })] }])]).toEqual([[5, ["a"]], [-1, ["c"]]])
    })
})
