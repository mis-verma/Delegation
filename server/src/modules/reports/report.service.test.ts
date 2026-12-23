import { describe, expect, it } from "vitest"
import { runScheduleCells, withLocalTimes } from "./report.service.js"

describe("runScheduleCells", () => {
    it("writes the day and the clock times as people read them", () => {
        expect(runScheduleCells({
            periodStart: new Date("2026-12-23T00:00:00.000Z"), periodEnd: new Date("2026-12-24T00:00:00.000Z"),
            opensTime: "09:30", cutoffTime: "23:30", lateUntilTime: null,
        })).toEqual({ periodStart: "2026-12-23", periodEnd: "2026-12-23", opensTime: "9:30 AM", cutoffTime: "11:30 PM", lateUntilTime: "" })
    })
})

describe("withLocalTimes", () => {
    it("moves the times to the organisation's clock and leaves the rest alone", async () => {
        const source = async function* () {
            yield { id: "t1", title: "2026-12-22T18:30:00.000Z", dueDate: "2026-12-22T18:30:00.000Z", createdAt: "2026-12-22T13:00:00.000Z", closedAt: "", tatHours: 24 }
        }
        const rows = []
        for await (const row of withLocalTimes(source(), 330)) rows.push(row)
        expect(rows).toEqual([{ id: "t1", title: "2026-12-22T18:30:00.000Z", dueDate: "2026-12-23 00:00", createdAt: "2026-12-22 18:30", closedAt: "", tatHours: 24 }])
    })
})
