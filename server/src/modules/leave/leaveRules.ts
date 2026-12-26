import { isAdminOrPc, isDepartmentHeadRole, leadsDepartment } from "../../utils/roles.js"

export type LeaveActor = { sub: string; role: string; departmentId: string | null; reportingDepartmentIds?: string[] }
export type LeaveTarget = { id: string; role: string; departmentId: string | null; isActive: boolean }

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

export const rangesOverlap = (a: { startDate: string; endDate: string }, b: { startDate: string; endDate: string }): boolean =>
    a.startDate <= b.endDate && b.startDate <= a.endDate

export const rangeProblem = (from: string, to: string, today: string, actorRole: string): string | null => {
    if (from > to) return "The last day can't be before the first day."
    if (eachDay(from, to).length > MAX_LEAVE_DAYS) return `Leave can be at most ${MAX_LEAVE_DAYS} days at a time. Check the year.`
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

export const canRemoveLeave = (actor: LeaveActor, target: LeaveTarget, leave: { status: LeaveStatus; startDate: string }, today: string): boolean =>
    canManageLeave(actor, target) || (target.id === actor.sub && actor.role !== "OWNER" && (leave.status !== "APPROVED" || leave.startDate > today))

export const canManageLeave = (actor: LeaveActor, target: LeaveTarget): boolean => {
    if (!target.isActive || target.role === "OWNER") return false
    if (actor.role === "ADMIN" || actor.role === "PC") return true
    if (target.id === actor.sub) return false
    if (target.role === "ADMIN" || target.role === "PC") return false
    return leadsDepartment(actor, target.departmentId)
}

const HOUR_MS = 3_600_000
// A request nobody decides is approved on its own after a day, or on the morning its leave starts if that is sooner.
export const LEAVE_AUTO_APPROVE_HOURS = 24
// The HOD always gets at least this long, even for leave asked on the day it starts.
export const LEAVE_MIN_DECIDE_HOURS = 2
export const LEAVE_REMINDER_LEAD_HOURS = 4
// Org-local hours when reminders and automatic approvals happen, so nobody is woken at night.
export const LEAVE_REMINDER_FROM_HOUR = 9
export const LEAVE_REMINDER_UNTIL_HOUR = 21

type Waiting = { status: LeaveStatus; createdAt: Date; startDate: string }

/** Moves a moment that falls at night to 9 AM org time, the same day before 9 AM or the next day after 9 PM. */
const intoDaytime = (at: Date, offsetMinutes: number): Date => {
    const local = new Date(at.getTime() + offsetMinutes * 60_000)
    const hour = local.getUTCHours()
    if (hour >= LEAVE_REMINDER_FROM_HOUR && hour < LEAVE_REMINDER_UNTIL_HOUR) return at
    const morning = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + (hour >= LEAVE_REMINDER_UNTIL_HOUR ? 1 : 0), LEAVE_REMINDER_FROM_HOUR)
    return new Date(morning - offsetMinutes * 60_000)
}

/** When a request still waiting for the HOD is approved automatically. */
export const autoApproveAtOf = (leave: Pick<Waiting, "createdAt" | "startDate">, offsetMinutes: number): Date => {
    const created = leave.createdAt.getTime()
    const startMorning = Date.parse(`${leave.startDate}T${String(LEAVE_REMINDER_FROM_HOUR).padStart(2, "0")}:00:00Z`) - offsetMinutes * 60_000
    const deadline = Math.max(created + LEAVE_MIN_DECIDE_HOURS * HOUR_MS, Math.min(created + LEAVE_AUTO_APPROVE_HOURS * HOUR_MS, startMorning))
    return intoDaytime(new Date(deadline), offsetMinutes)
}

export const autoApproveDue = (leave: Waiting, now: Date, offsetMinutes: number): boolean =>
    isAwaitingDecision(leave.status) && (leave.status === "PENDING_FINAL" || now >= autoApproveAtOf(leave, offsetMinutes))

/** One reminder, 4 hours before the automatic approval. Skipped when the request itself arrived less than an hour before that. */
export const leaveReminderDue = (leave: Waiting & { reminderSentAt: Date | null }, now: Date, offsetMinutes: number): boolean => {
    if (leave.status !== "PENDING" || leave.reminderSentAt) return false
    const remindAt = autoApproveAtOf(leave, offsetMinutes).getTime() - LEAVE_REMINDER_LEAD_HOURS * HOUR_MS
    return remindAt - leave.createdAt.getTime() >= HOUR_MS && now.getTime() >= remindAt
}
