import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ departmentOf: {} as Record<string, string>, mainOf: {} as Record<string, string>, reportsTo: {} as Record<string, string> }))

vi.mock("../../config/db.js", () => ({
    db: {
        select: () => ({
            from: () => ({
                leftJoin: () => ({
                    leftJoin: () => ({
                        where: async () => Object.values(state.departmentOf).map((departmentId) => {
                            const main = state.mainOf[departmentId]
                            return {
                                departmentId, reportsToId: state.reportsTo[departmentId] ?? null,
                                mainDepartmentId: main ?? null, mainReportsToId: (main && state.reportsTo[main]) ?? null,
                            }
                        }),
                    }),
                }),
            }),
        }),
    },
}))
vi.mock("../approvalCover/approvalCover.service.js", () => ({ approvalCoverService: { activeCoversFor: async () => [] } }))

const { assertCanView, headTeamOf } = await import("./checklistInstanceShared.js")

const run = { isCritical: false, assigneeIds: ["filler"], reviewerIds: ["reviewer"] }
const head = (departmentId?: string) => ({ sub: "head", role: "MANAGER" as const, departmentId })

describe("who can open a checklist run", () => {
    beforeEach(() => {
        state.departmentOf = { filler: "sales" }
        state.mainOf = { sales: "showroom" }
        state.reportsTo = {}
    })

    it("lets a department head open a run filled by their team", async () => {
        await expect(assertCanView(run, head("sales"))).resolves.toBeUndefined()
        await expect(assertCanView(run, { ...head("sales"), role: "SENIOR" })).resolves.toBeUndefined()
    })

    it("keeps a department head out of another team's run", async () => {
        await expect(assertCanView(run, head("stores"))).rejects.toThrow()
    })

    it("lets the head of the main department above open only the critical ones", async () => {
        await expect(assertCanView({ ...run, isCritical: true }, head("showroom"))).resolves.toBeUndefined()
        await expect(assertCanView(run, head("showroom"))).rejects.toThrow()
        await expect(assertCanView({ ...run, isCritical: true }, head("stores"))).rejects.toThrow()
    })

    it("opens the runs of a department that reports to theirs, and critical ones of its sub-departments", async () => {
        state.reportsTo = { sales: "solan" }
        await expect(assertCanView(run, head("solan"))).resolves.toBeUndefined()
        state.reportsTo = { showroom: "solan" }
        await expect(assertCanView(run, head("solan"))).rejects.toThrow()
        await expect(assertCanView({ ...run, isCritical: true }, head("solan"))).resolves.toBeUndefined()
    })

    it("keeps a head without a department out", async () => {
        await expect(assertCanView(run, head())).rejects.toThrow()
    })

    it("still lets the picked reviewer in from any team", async () => {
        await expect(assertCanView(run, { sub: "reviewer", role: "MANAGER", departmentId: "stores" })).resolves.toBeUndefined()
    })

    it("does not widen anything for ordinary staff", async () => {
        await expect(assertCanView(run, { sub: "someone", role: "USER", departmentId: "sales" })).rejects.toThrow()
    })
})

describe("headTeamOf", () => {
    it("gives a head their department plus the runs they review", () => {
        expect(headTeamOf(head("sales"))).toEqual({ departmentId: "sales", reviewerId: "head" })
    })

    it("gives no team scope to other roles", () => {
        expect(headTeamOf({ sub: "x", role: "APPROVAL_MANAGER" })).toBeUndefined()
        expect(headTeamOf({ sub: "x", role: "USER" })).toBeUndefined()
    })
})
