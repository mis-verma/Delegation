import { describe, expect, it } from "vitest"
import { awaitsHodDecision, decideByOf, leaveReminderDue, canAskForOwnLeave, canDecideLeave, canManageLeave, canRemoveLeave, canTakeBackLeave, eachDay, leaveScopeFor, rangeProblem, rangesOverlap, statusForNewLeave } from "./leaveRules.js"
import type { DayPart } from "./dayPart.js"

describe("eachDay", () => {
    it("lists every day, ends included", () => {
        expect(eachDay("2026-10-30", "2026-11-02")).toEqual(["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02"])
        expect(eachDay("2026-10-30", "2026-10-30")).toEqual(["2026-10-30"])
    })
})

describe("awaitsHodDecision", () => {
    const seller = { id: "seller", role: "USER", departmentId: "sales", isActive: true }
    const head = { id: "head", role: "MANAGER", departmentId: "sales" }
    const above = { id: "above", role: "SENIOR", departmentId: "retail" }
    it("is true while the department's HOD, or the one it reports to, can decide", () => {
        expect(awaitsHodDecision(seller, "PENDING", null, [head])).toBe(true)
        expect(awaitsHodDecision(seller, "PENDING", "retail", [above])).toBe(true)
    })
    it("is false once decided, without an HOD, and for the only HOD's own request", () => {
        expect(awaitsHodDecision(seller, "APPROVED", null, [head])).toBe(false)
        expect(awaitsHodDecision(seller, "PENDING", null, [above])).toBe(false)
        expect(awaitsHodDecision({ ...head, isActive: true }, "PENDING", null, [head])).toBe(false)
    })
})

describe("rangesOverlap", () => {
    const span = (startDate: string, endDate: string, dayPart: DayPart = "FULL") => ({ startDate, endDate, dayPart })
    it("is true when the days touch and false otherwise", () => {
        expect(rangesOverlap(span("2026-10-01", "2026-10-05"), span("2026-10-05", "2026-10-08"))).toBe(true)
        expect(rangesOverlap(span("2026-10-01", "2026-10-05"), span("2026-10-06", "2026-10-08"))).toBe(false)
    })
    it("lets the two halves of a day sit side by side, and nothing else", () => {
        const first = span("2026-10-05", "2026-10-05", "FIRST_HALF")
        expect(rangesOverlap(first, span("2026-10-05", "2026-10-05", "SECOND_HALF"))).toBe(false)
        expect(rangesOverlap(first, first)).toBe(true)
        expect(rangesOverlap(first, span("2026-10-01", "2026-10-08"))).toBe(true)
    })
})

describe("rangeProblem", () => {
    const today = "2026-10-29"
    it("takes half a day on a single date only", () => {
        expect(rangeProblem("2026-10-30", "2026-10-30", today, "USER", "FIRST_HALF")).toBeNull()
        expect(rangeProblem("2026-10-30", "2026-10-31", today, "USER", "FIRST_HALF")).toContain("half day")
    })
    it("accepts today and the future", () => {
        expect(rangeProblem("2026-10-29", "2026-10-31", today, "ADMIN")).toBeNull()
    })
    it("rejects a backwards range", () => {
        expect(rangeProblem("2026-11-02", "2026-11-01", today, "ADMIN")).toMatch(/can't be before/)
    })
    it("rejects too long and too old", () => {
        expect(rangeProblem("2026-10-29", "2027-12-01", today, "ADMIN")).toMatch(/at most/)
        expect(rangeProblem("2026-10-01", "2026-10-02", today, "ADMIN")).toMatch(/last 7 days/)
    })
    it("has no length limit short of a year", () => {
        expect(rangeProblem("2026-10-29", "2027-03-01", today, "USER")).toBeNull()
        expect(rangeProblem("2026-10-29", "2027-10-29", today, "USER")).toBeNull()
    })
    it("lets everyone go back 7 days and no further", () => {
        for (const role of ["USER", "MANAGER", "SENIOR", "PC", "ADMIN"]) {
            expect(rangeProblem("2026-10-22", "2026-10-29", today, role)).toBeNull()
            expect(rangeProblem("2026-10-21", "2026-10-29", today, role)).toMatch(/last 7 days/)
        }
    })
})

describe("canManageLeave", () => {
    const person = { id: "p1", role: "USER", departmentId: "d1", isActive: true }
    it("lets Admin and PC manage anyone active", () => {
        expect(canManageLeave({ sub: "a", role: "ADMIN", departmentId: null }, person)).toBe(true)
        expect(canManageLeave({ sub: "a", role: "PC", departmentId: null }, person)).toBe(true)
        expect(canManageLeave({ sub: "a", role: "ADMIN", departmentId: null }, { ...person, isActive: false })).toBe(false)
    })
    it("lets a head manage only their own department, not themselves", () => {
        expect(canManageLeave({ sub: "h", role: "MANAGER", departmentId: "d1" }, person)).toBe(true)
        expect(canManageLeave({ sub: "h", role: "SENIOR", departmentId: "d2" }, person)).toBe(false)
        expect(canManageLeave({ sub: "p1", role: "MANAGER", departmentId: "d1" }, person)).toBe(false)
        expect(canManageLeave({ sub: "h", role: "MANAGER", departmentId: "d1" }, { ...person, role: "PC" })).toBe(false)
    })
    it("lets a head manage the departments that report to theirs", () => {
        const head = { sub: "h", role: "MANAGER", departmentId: "d2", reportingDepartmentIds: ["d1"] }
        expect(canManageLeave(head, person)).toBe(true)
        expect(canManageLeave({ ...head, role: "USER" }, person)).toBe(false)
        expect(canManageLeave(head, { ...person, departmentId: "d3" })).toBe(false)
    })
    it("lets a store manager manage everyone at their store, whatever their own role, not Admin, PC or themselves", () => {
        const shopLead = { sub: "m", role: "USER", departmentId: "d9", managedStoreIds: ["s1"] }
        const worker = { id: "u1", role: "USER", departmentId: "d1", storeId: "s1", isActive: true }
        expect(canManageLeave(shopLead, worker)).toBe(true)
        expect(canManageLeave(shopLead, { ...worker, role: "MANAGER" })).toBe(true)
        expect(canManageLeave(shopLead, { ...worker, storeId: "s2" })).toBe(false)
        expect(canManageLeave(shopLead, { ...worker, storeId: null })).toBe(false)
        expect(canManageLeave(shopLead, { ...worker, role: "PC" })).toBe(false)
        expect(canManageLeave(shopLead, { ...worker, id: "m" })).toBe(false)
        expect(awaitsHodDecision(worker, "PENDING", null, [{ id: "m", role: "USER", departmentId: "d9", managedStoreIds: ["s1"] }])).toBe(true)
    })
    it("keeps everyone else out", () => {
        expect(canManageLeave({ sub: "u", role: "USER", departmentId: "d1" }, person)).toBe(false)
        expect(canManageLeave({ sub: "a", role: "ADMIN", departmentId: null }, { ...person, role: "OWNER" })).toBe(false)
    })
})

describe("leave requests", () => {
    const me = { id: "u1", role: "USER", departmentId: "d1", isActive: true }
    const staff = { sub: "u1", role: "USER", departmentId: "d1" }
    const head = { sub: "h", role: "MANAGER", departmentId: "d1" }
    const today = "2026-11-13"

    it("gives each role the right list scope", () => {
        expect(leaveScopeFor("ADMIN")).toBe("all")
        expect(leaveScopeFor("OWNER")).toBe("all")
        expect(leaveScopeFor("SENIOR")).toBe("department")
        expect(leaveScopeFor("USER")).toBe("own")
        expect(leaveScopeFor("AGENT")).toBe("own")
    })
    it("lets anyone but the owner ask for their own leave only", () => {
        expect(canAskForOwnLeave(staff, me)).toBe(true)
        expect(canAskForOwnLeave(staff, { ...me, id: "u2" })).toBe(false)
        expect(canAskForOwnLeave({ ...staff, role: "OWNER" }, { ...me, role: "OWNER" })).toBe(false)
    })
    it("makes own leave a request unless Admin or PC, and leave a head records approved", () => {
        expect(statusForNewLeave(staff, me)).toBe("PENDING")
        expect(statusForNewLeave({ sub: "h", role: "MANAGER", departmentId: "d1" }, { ...me, id: "h", role: "MANAGER" })).toBe("PENDING")
        expect(statusForNewLeave({ sub: "a", role: "ADMIN", departmentId: null }, { ...me, id: "a", role: "ADMIN" })).toBe("APPROVED")
        expect(statusForNewLeave(head, me)).toBe("APPROVED")
        expect(statusForNewLeave({ sub: "a", role: "PC", departmentId: null }, me)).toBe("APPROVED")
    })
    it("lets the head or Admin/PC decide any waiting request, old two-step ones included", () => {
        expect(canDecideLeave(head, me, "PENDING_FINAL")).toBe(true)
        expect(canDecideLeave({ sub: "a", role: "ADMIN", departmentId: null }, me, "PENDING_FINAL")).toBe(true)
        expect(canDecideLeave({ sub: "a", role: "PC", departmentId: null }, me, "PENDING")).toBe(true)
        expect(canDecideLeave({ sub: "a", role: "PC", departmentId: null }, me, "DECLINED")).toBe(false)
    })
    it("lets only the head or Admin/PC decide, never the person", () => {
        expect(canDecideLeave(head, me, "PENDING")).toBe(true)
        expect(canDecideLeave(head, me, "APPROVED")).toBe(false)
        expect(canDecideLeave(staff, me, "PENDING")).toBe(false)
        expect(canDecideLeave({ sub: "h", role: "MANAGER", departmentId: "d1" }, { ...me, id: "h", role: "MANAGER" }, "PENDING")).toBe(false)
        expect(canDecideLeave({ sub: "a", role: "PC", departmentId: null }, { ...me, id: "h", role: "MANAGER" }, "PENDING")).toBe(true)
    })
    it("lets whoever could decide reject leave after it was approved, never the person", () => {
        expect(canTakeBackLeave(head, me, "APPROVED")).toBe(true)
        expect(canTakeBackLeave({ sub: "a", role: "PC", departmentId: null }, me, "APPROVED")).toBe(true)
        expect(canTakeBackLeave(head, me, "PENDING")).toBe(false)
        expect(canTakeBackLeave(head, me, "DECLINED")).toBe(false)
        expect(canTakeBackLeave(staff, me, "APPROVED")).toBe(false)
        expect(canTakeBackLeave({ ...head, departmentId: "d2" }, me, "APPROVED")).toBe(false)
        expect(canTakeBackLeave({ sub: "a", role: "ADMIN", departmentId: null }, { ...me, id: "a", role: "ADMIN" }, "APPROVED")).toBe(false)
    })
    it("lets the person withdraw a request or future leave, not leave already started", () => {
        expect(canRemoveLeave(staff, me, { status: "PENDING", startDate: "2026-11-12" }, today)).toBe(true)
        expect(canRemoveLeave(staff, me, { status: "DECLINED", startDate: "2026-11-12" }, today)).toBe(true)
        expect(canRemoveLeave(staff, me, { status: "PENDING_FINAL", startDate: "2026-11-12" }, today)).toBe(true)
        expect(canRemoveLeave(staff, me, { status: "APPROVED", startDate: "2026-11-14" }, today)).toBe(true)
        expect(canRemoveLeave(staff, me, { status: "APPROVED", startDate: "2026-11-13" }, today)).toBe(false)
        expect(canRemoveLeave(staff, { ...me, id: "u2" }, { status: "PENDING", startDate: "2026-11-14" }, today)).toBe(false)
        expect(canRemoveLeave(head, me, { status: "APPROVED", startDate: "2026-11-01" }, today)).toBe(true)
    })
})

describe("a request nobody decides", () => {
    const IST = 330
    // 10:00 IST on 10 Dec.
    const created = new Date("2026-12-10T04:30:00Z")
    const at = (hours: number) => new Date(created.getTime() + hours * 3_600_000)
    const waiting = { status: "PENDING" as const, createdAt: created, startDate: "2026-12-20", reminderSentAt: null }

    it("is late a day after it was asked", () => {
        expect(decideByOf(waiting)).toEqual(at(24))
    })
    it("brings a reminder 4 hours before it is late", () => {
        expect(leaveReminderDue(waiting, at(19.9), IST)).toBe(false)
        expect(leaveReminderDue(waiting, at(20), IST)).toBe(true)
    })
    it("brings the next ones a day apart, for as long as it waits", () => {
        const reminded = { ...waiting, reminderSentAt: at(20) }
        expect(leaveReminderDue(reminded, at(43.9), IST)).toBe(false)
        expect(leaveReminderDue(reminded, at(44), IST)).toBe(true)
        expect(leaveReminderDue({ ...reminded, status: "PENDING_FINAL" }, at(400), IST)).toBe(true)
        expect(leaveReminderDue({ ...reminded, status: "APPROVED" }, at(400), IST)).toBe(false)
        expect(leaveReminderDue({ ...reminded, status: "DECLINED" }, at(400), IST)).toBe(false)
    })
    it("reminds on the morning the leave starts when that comes sooner", () => {
        const evening = new Date("2026-12-10T14:30:00Z") // 20:00 IST
        const tomorrow = { ...waiting, createdAt: evening, startDate: "2026-12-11" }
        expect(leaveReminderDue(tomorrow, new Date("2026-12-11T03:29:00Z"), IST)).toBe(false)
        expect(leaveReminderDue(tomorrow, new Date("2026-12-11T03:30:00Z"), IST)).toBe(true)
    })
    it("leaves an hour after leave asked for the same day", () => {
        expect(leaveReminderDue({ ...waiting, startDate: "2026-12-10" }, at(0.9), IST)).toBe(false)
        expect(leaveReminderDue({ ...waiting, startDate: "2026-12-10" }, at(1), IST)).toBe(true)
    })
})
