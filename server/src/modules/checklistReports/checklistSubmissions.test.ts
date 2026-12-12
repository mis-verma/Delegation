import { describe, expect, it } from "vitest"
import { checklistSubmissionsQuerySchema } from "./checklistReport.validation.js"

describe("checklistSubmissionsQuerySchema", () => {
    it("defaults to submitted runs of the last 30 days, first page of 50", () => {
        const q = checklistSubmissionsQuerySchema.parse({})
        const days = (Date.parse(`${q.to}T00:00:00Z`) - Date.parse(`${q.from}T00:00:00Z`)) / 86_400_000 + 1
        expect(days).toBe(30)
        expect(q).toMatchObject({ status: "submitted", page: 1, limit: 50 })
    })

    it("reads a comma list of stores and drops blanks", () => {
        const q = checklistSubmissionsQuerySchema.parse({ storeIds: "s1, s2,,", from: "2026-01-01", to: "2026-01-31" })
        expect(q.storeIds).toEqual(["s1", "s2"])
    })

    it("refuses a start after the end, and a range over a year", () => {
        expect(() => checklistSubmissionsQuerySchema.parse({ from: "2026-02-01", to: "2026-01-01" })).toThrow()
        expect(() => checklistSubmissionsQuerySchema.parse({ from: "2025-01-01", to: "2026-06-01" })).toThrow()
    })

    it("caps the page size", () => {
        expect(() => checklistSubmissionsQuerySchema.parse({ limit: "1000" })).toThrow()
    })

    it("takes one person, their role and a frequency", () => {
        const q = checklistSubmissionsQuerySchema.parse({ personId: "u1", personRole: "reviews", recurrence: "DAILY" })
        expect(q).toMatchObject({ personId: "u1", personRole: "reviews", recurrence: "DAILY" })
        expect(() => checklistSubmissionsQuerySchema.parse({ personRole: "owner" })).toThrow()
        expect(() => checklistSubmissionsQuerySchema.parse({ recurrence: "HOURLY" })).toThrow()
    })
})
