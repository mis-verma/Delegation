import { describe, expect, it } from "vitest"
import { autoApproveAtOf, autoApproveDue, leaveReminderDue, canAskForOwnLeave, canDecideLeave, canManageLeave, canRemoveLeave, eachDay, leaveScopeFor, rangeProblem, rangesOverlap, statusForNewLeave } from "./leaveRules.js"

describe("eachDay", () => {
    it("lists every day, ends included", () => {
        expect(eachDay("2026-10-30", "2026-11-02")).toEqual(["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02"])
        expect(eachDay("2026-10-30", "2026-10-30")).toEqual(["2026-10-30"])
    })
})

describe("rangesOverlap", () => {
    it("is true when the days touch and false otherwise", () => {
        expect(rangesOverlap({ startDate: "2026-10-01", endDate: "2026-10-05" }, { startDate: "2026-10-05", endDate: "2026-10-08" })).toBe(true)
        expect(rangesOverlap({ startDate: "2026-10-01", endDate: "2026-10-05" }, { startDate: "2026-10-06", endDate: "2026-10-08" })).toBe(false)
    })
})

describe("rangeProblem", () => {
    const today = "2026-10-29"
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

describe("automatic approval", () => {
    const IST = 330
    // 10:00 IST on 10 Dec.
    const created = new Date("2026-12-10T04:30:00Z")
    const at = (hours: number) => new Date(created.getTime() + hours * 3_600_000)
    const waiting = { status: "PENDING" as const, createdAt: created, startDate: "2026-12-20", reminderSentAt: null }

    it("approves a day after the request when the leave is further off", () => {
        expect(autoApproveAtOf(waiting, IST)).toEqual(at(24))
        expect(autoApproveDue(waiting, at(23.9), IST)).toBe(false)
        expect(autoApproveDue(waiting, at(24), IST)).toBe(true)
    })
    it("approves at 9 AM on the first day when that comes sooner", () => {
        expect(autoApproveAtOf({ ...waiting, startDate: "2026-12-11" }, IST)).toEqual(new Date("2026-12-11T03:30:00Z"))
    })
    it("gives the HOD at least 2 hours, even for leave on the same day", () => {
        expect(autoApproveAtOf({ ...waiting, startDate: "2026-12-10" }, IST)).toEqual(at(2))
    })
    it("moves a night-time deadline to 9 AM", () => {
        // 20:30 IST: a day later is also 20:30, inside the day; 2 hours after 20:00 IST is 22:00, moved to 9 AM next day.
        const late = new Date("2026-12-10T14:30:00Z")
        expect(autoApproveAtOf({ createdAt: late, startDate: "2026-12-10" }, IST)).toEqual(new Date("2026-12-11T03:30:00Z"))
        const early = new Date("2026-12-09T23:00:00Z") // 04:30 IST
        expect(autoApproveAtOf({ createdAt: early, startDate: "2026-12-20" }, IST)).toEqual(new Date("2026-12-11T03:30:00Z"))
    })
    it("approves an old two-step request straight away and never a decided one", () => {
        expect(autoApproveDue({ ...waiting, status: "PENDING_FINAL" }, at(0), IST)).toBe(true)
        expect(autoApproveDue({ ...waiting, status: "APPROVED" }, at(100), IST)).toBe(false)
        expect(autoApproveDue({ ...waiting, status: "DECLINED" }, at(100), IST)).toBe(false)
    })
    it("reminds once, 4 hours before the automatic approval", () => {
        expect(leaveReminderDue(waiting, at(19.9), IST)).toBe(false)
        expect(leaveReminderDue(waiting, at(20), IST)).toBe(true)
        expect(leaveReminderDue({ ...waiting, reminderSentAt: at(20) }, at(21), IST)).toBe(false)
    })
    it("skips the reminder when the request came in too close to the deadline", () => {
        expect(leaveReminderDue({ ...waiting, startDate: "2026-12-10" }, at(1.9), IST)).toBe(false)
    })
})
