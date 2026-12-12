import { describe, expect, it } from "vitest"
import { mergeChecklistPeople } from "./checklistPeople.js"

describe("mergeChecklistPeople", () => {
    it("lists each name once per checklist, fillers first, then by name", () => {
        const out = mergeChecklistPeople([
            { definitionId: "a", userId: "zoya", name: "Zoya", role: "assignee" },
            { definitionId: "a", userId: "harsh verma", name: "Harsh Verma", role: "reviewer" },
            { definitionId: "a", userId: "amit", name: "Amit", role: "assignee" },
            { definitionId: "a", userId: "amit", name: "Amit", role: "assignee" },
            { definitionId: "b", userId: "harsh verma", name: "Harsh Verma", role: "assignee" },
        ])
        expect(out.get("a")).toEqual([
            { id: "amit", name: "Amit", role: "assignee" },
            { id: "zoya", name: "Zoya", role: "assignee" },
            { id: "harsh verma", name: "Harsh Verma", role: "reviewer" },
        ])
        expect(out.get("b")).toEqual([{ id: "harsh verma", name: "Harsh Verma", role: "assignee" }])
    })

    it("keeps the filling role when the same person also reviews, in either order", () => {
        const out = mergeChecklistPeople([
            { definitionId: "a", userId: "harsh", name: "Harsh", role: "assignee" },
            { definitionId: "a", userId: "harsh", name: "Harsh", role: "reviewer" },
            { definitionId: "b", userId: "harsh", name: "Harsh", role: "reviewer" },
            { definitionId: "b", userId: "harsh", name: "Harsh", role: "assignee" },
        ])
        expect(out.get("a")).toEqual([{ id: "harsh", name: "Harsh", role: "assignee" }])
        expect(out.get("b")).toEqual([{ id: "harsh", name: "Harsh", role: "assignee" }])
    })

    it("skips blank names", () => {
        expect(mergeChecklistPeople([{ definitionId: "a", userId: "  ", name: "  ", role: "assignee" }, { definitionId: "a", userId: "x", name: null, role: "reviewer" }]).size).toBe(0)
    })
})
