import { describe, expect, it } from "vitest"
import { runScheduleCells } from "./report.service.js"

describe("runScheduleCells", () => {
    it("writes the day and the clock times as people read them", () => {
        expect(runScheduleCells({
            periodStart: new Date("2026-12-23T00:00:00.000Z"), periodEnd: new Date("2026-12-24T00:00:00.000Z"),
            opensTime: "09:30", cutoffTime: "23:30", lateUntilTime: null,
        })).toEqual({ periodStart: "2026-12-23", periodEnd: "2026-12-23", opensTime: "9:30 AM", cutoffTime: "11:30 PM", lateUntilTime: "" })
    })
})
