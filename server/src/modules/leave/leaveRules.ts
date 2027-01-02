import type { DayPart } from "./dayPart.js"
import { isAdminOrPc, isDepartmentHeadRole, leadsDepartment } from "../../utils/roles.js"

export type LeaveActor = { sub: string; role: string; departmentId: string | null; reportingDepartmentIds?: string[]; managedStoreIds?: string[] }
export type LeaveTarget = { id: string; role: string; departmentId: string | null; storeId?: string | null; isActive: boolean }

// No practical limit on how long leave can be; a year only catches a mistyped year (2062 for 2026).
export const MAX_LEAVE_DAYS = 366
// Everyone, PC and Admin included, can add leave for up to a week back; the HOD still decides a request.
export const MAX_BACKDATE_DAYS = 7

export const backdateLimitFor = (_role: string): number => MAX_BACKDATE_DAYS

const DAY_MS = 86_400_000

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00.000Z`) / DAY_MS

export const eachDay = (from: string, to: string): string[] => {
    const days: string[] = []
    for (let n = dayNumber(from); n <= dayNumber(to); n += 1) days.push(new Date(n * DAY_MS).toISOString().slice(0, 10))
    return days
}

type LeaveSpan = { startDate: string; endDate: string; dayPart: DayPart }

/** The two halves of one day are apart. Anything else that shares a day overlaps. */
export const rangesOverlap = (a: LeaveSpan, b: LeaveSpan): boolean =>
    a.startDate <= b.endDate && b.startDate <= a.endDate && (a.dayPart === b.dayPart || a.dayPart === "FULL" || b.dayPart === "FULL")

export const rangeProblem = (from: string, to: string, today: string, actorRole: string, dayPart: DayPart = "FULL"): string | null => {
    if (from > to) return "The last day can't be before the first day."
    if (eachDay(from, to).length > MAX_LEAVE_DAYS) return `Leave can be at most ${MAX_LEAVE_DAYS} days at a time. Check the year.`
    if (dayPart !== "FULL" && from !== to) return "A half day is for one day. Pick a single date, or take whole days."
    const backdate = backdateLimitFor(actorRole)
    if (dayNumber(today) - dayNumber(from) > backdate) return `Leave can only be added for the last ${backdate} days or later.`
    return null
}

export type LeaveStatus = "PENDING" | "PENDING_FINAL" | "APPROVED" | "DECLINED"
export type LeaveScope = "all" | "department" | "own"

export const leaveScopeFor = (role: string): LeaveScope =>
    role === "ADMIN" || role === "PC" || role === "OWNER" ? "all" : isDepartmentHeadRole(role) ? "department" : "own"

export const canAskForOwnLeave = (actor: LeaveActor, target: LeaveTarget): boolean =>
    target.id === actor.sub && target.isActive && actor.role !== "OWNER"

export const isAwaitingDecision = (status: LeaveStatus): boolean => status === "PENDING" || status === "PENDING_FINAL"

// The HOD's approval is final. PC and Admin can decide any request too, e.g. when the department has no HOD.
// PENDING_FINAL only remains on requests from the old two-step flow; they are treated like PENDING.
export const statusForNewLeave = (actor: LeaveActor, target: LeaveTarget): LeaveStatus =>
    isAdminOrPc(actor.role) || target.id !== actor.sub ? "APPROVED" : "PENDING"

export const canDecideLeave = (actor: LeaveActor, target: LeaveTarget, status: LeaveStatus): boolean =>
    target.id !== actor.sub && canManageLeave(actor, target) && isAwaitingDecision(status)

/** Approved leave can still be rejected by whoever could have decided it, such as when the reason turns out to be untrue. */
export const canTakeBackLeave = (actor: LeaveActor, target: LeaveTarget, status: LeaveStatus): boolean =>
    target.id !== actor.sub && canManageLeave(actor, target) && status === "APPROVED"

/** A department head, or the manager of a store. */
export type LeaveDecider = { id: string; role: string; departmentId: string | null; managedStoreIds?: string[] }

/** Whether an undecided request has someone on the spot who can decide it: the HOD of the person's department or of the one it reports to, or their store manager. */
export const awaitsHodDecision = (target: LeaveTarget, status: LeaveStatus, reportsToId: string | null, heads: readonly LeaveDecider[]): boolean =>
    heads.some(({ id, role, departmentId, managedStoreIds }) => {
        const reportingDepartmentIds = target.departmentId && departmentId === reportsToId ? [target.departmentId] : []
        return canDecideLeave({ sub: id, role, departmentId, reportingDepartmentIds, managedStoreIds }, target, status)
    })

export const canRemoveLeave = (actor: LeaveActor, target: LeaveTarget, leave: { status: LeaveStatus; startDate: string }, today: string): boolean =>
    canManageLeave(actor, target) || (target.id === actor.sub && actor.role !== "OWNER" && (leave.status !== "APPROVED" || leave.startDate > today))

export const canManageLeave = (actor: LeaveActor, target: LeaveTarget): boolean => {
    if (!target.isActive || target.role === "OWNER") return false
    if (actor.role === "ADMIN" || actor.role === "PC") return true
    if (target.id === actor.sub) return false
    if (target.role === "ADMIN" || target.role === "PC") return false
    return leadsDepartment(actor, target.departmentId) || (!!target.storeId && !!actor.managedStoreIds?.includes(target.storeId))
}

const HOUR_MS = 3_600_000
// How long approvers have to decide. Later than this counts as late, and the request waits until someone decides.
export const LEAVE_DECISION_HOURS = 24
export const LEAVE_REMINDER_LEAD_HOURS = 4
// Once reminded, approvers hear about it again this often until someone decides.
export const LEAVE_REMINDER_REPEAT_HOURS = 24
// Org-local hours when reminders go out, so nobody is woken at night.
export const LEAVE_REMINDER_FROM_HOUR = 9
export const LEAVE_REMINDER_UNTIL_HOUR = 21

type Waiting = { status: LeaveStatus; createdAt: Date; startDate: string; reminderSentAt: Date | null }

/** When a request should have been decided by. */
export const decideByOf = (leave: Pick<Waiting, "createdAt">): Date => new Date(leave.createdAt.getTime() + LEAVE_DECISION_HOURS * HOUR_MS)

/** First 4 hours before the decision is late, or on the morning the leave starts if that is sooner, then once a day until someone decides. Never within an hour of the request itself. */
export const leaveReminderDue = (leave: Waiting, now: Date, offsetMinutes: number): boolean => {
    if (!isAwaitingDecision(leave.status)) return false
    if (leave.reminderSentAt) return now.getTime() >= leave.reminderSentAt.getTime() + LEAVE_REMINDER_REPEAT_HOURS * HOUR_MS
    const startMorning = Date.parse(`${leave.startDate}T00:00:00Z`) + LEAVE_REMINDER_FROM_HOUR * HOUR_MS - offsetMinutes * 60_000
    const remindAt = Math.min(decideByOf(leave).getTime() - LEAVE_REMINDER_LEAD_HOURS * HOUR_MS, startMorning)
    return now.getTime() >= Math.max(remindAt, leave.createdAt.getTime() + HOUR_MS)
}
