import { describe, expect, it } from "vitest"
import { mergeChecklistPeople } from "./checklistPeople.js"

describe("mergeChecklistPeople", () => {
    it("lists each name once per checklist, fillers first, then by name", () => {
        const out = mergeChecklistPeople([
            { definitionId: "a", name: "Zoya", role: "assignee" },
            { definitionId: "a", name: "Harsh Verma", role: "reviewer" },
            { definitionId: "a", name: "Amit", role: "assignee" },
            { definitionId: "a", name: "Amit", role: "assignee" },
            { definitionId: "b", name: "Harsh Verma", role: "assignee" },
        ])
        expect(out.get("a")).toEqual([
            { name: "Amit", role: "assignee" },
            { name: "Zoya", role: "assignee" },
            { name: "Harsh Verma", role: "reviewer" },
        ])
        expect(out.get("b")).toEqual([{ name: "Harsh Verma", role: "assignee" }])
    })

    it("keeps the filling role when the same person also reviews, in either order", () => {
        const out = mergeChecklistPeople([
            { definitionId: "a", name: "Harsh", role: "assignee" },
            { definitionId: "a", name: "Harsh", role: "reviewer" },
            { definitionId: "b", name: "Harsh", role: "reviewer" },
            { definitionId: "b", name: "Harsh", role: "assignee" },
        ])
        expect(out.get("a")).toEqual([{ name: "Harsh", role: "assignee" }])
        expect(out.get("b")).toEqual([{ name: "Harsh", role: "assignee" }])
    })

    it("skips blank names", () => {
        expect(mergeChecklistPeople([{ definitionId: "a", name: "  ", role: "assignee" }, { definitionId: "a", name: null, role: "reviewer" }]).size).toBe(0)
    })
})
