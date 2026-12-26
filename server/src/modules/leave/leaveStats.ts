import { and, count, eq, gte, lte } from "drizzle-orm"
import { db } from "../../config/db.js"
import { departments, personLeaves, users } from "../../db/schema/core.js"
import { inTeamOf } from "../departments/departmentTeams.js"
import type { LEAVE_STATUSES } from "../../db/schema/core.js"

type LeaveStatus = (typeof LEAVE_STATUSES)[number]

export interface LeaveStatRow {
    userId: string
    startDate: string
    endDate: string
    status: LeaveStatus
    departmentId: string | null
    departmentName: string | null
}

export interface LeaveDepartmentStat { id: string | null; name: string; people: number; personDays: number }

export interface LeaveStats {
    from: string
    to: string
    /** Every leave that touches the window, whatever its status. */
    total: number
    approved: number
    pending: number
    declined: number
    /** People with approved leave inside the window. */
    people: number
    /** Approved leave days that fall inside the window, summed over people. */
    personDays: number
    byDepartment: LeaveDepartmentStat[]
}

export interface LeaveFilter { storeId?: string; departmentId?: string }

export interface Headcount { active: number; joinedLast30Days: number }

const DAY_MS = 86_400_000
const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00.000Z`) / DAY_MS)

/** Days of [start, end] that fall inside [from, to], counting both ends. */
export const daysInside = (start: string, end: string, from: string, to: string): number => {
    const first = Math.max(dayNumber(start), dayNumber(from))
    const last = Math.min(dayNumber(end), dayNumber(to))
    return last >= first ? last - first + 1 : 0
}

export const summariseLeave = (rows: readonly LeaveStatRow[], from: string, to: string): LeaveStats => {
    const counts = { approved: 0, pending: 0, declined: 0 }
    const people = new Set<string>()
    const depts = new Map<string, { id: string | null; name: string; people: Set<string>; personDays: number }>()
    let personDays = 0
    for (const row of rows) {
        if (row.status === "APPROVED") counts.approved += 1
        else if (row.status === "DECLINED") counts.declined += 1
        else counts.pending += 1
        if (row.status !== "APPROVED") continue
        const days = daysInside(row.startDate, row.endDate, from, to)
        if (days === 0) continue
        people.add(row.userId)
        personDays += days
        const key = row.departmentId ?? "none"
        const dept = depts.get(key) ?? { id: row.departmentId, name: row.departmentName ?? "No department", people: new Set<string>(), personDays: 0 }
        dept.people.add(row.userId)
        dept.personDays += days
        depts.set(key, dept)
    }
    const byDepartment = [...depts.values()]
        .map((d) => ({ id: d.id, name: d.name, people: d.people.size, personDays: d.personDays }))
        .sort((a, b) => b.personDays - a.personDays || a.name.localeCompare(b.name))
    return { from, to, total: rows.length, ...counts, people: people.size, personDays, byDepartment }
}

const peopleFilter = (filter: LeaveFilter) => and(
    filter.storeId ? eq(users.storeId, filter.storeId) : undefined,
    filter.departmentId ? inTeamOf(users.departmentId, filter.departmentId) : undefined,
)

/** Active people in the filtered team, and how many of them joined in the last 30 days. */
const headcount = async (filter: LeaveFilter, now = Date.now()): Promise<Headcount> => {
    const since = new Date(now - 30 * DAY_MS)
    const [[active], [joined]] = await Promise.all([
        db.select({ n: count() }).from(users).where(and(eq(users.isActive, true), peopleFilter(filter))),
        db.select({ n: count() }).from(users).where(and(eq(users.isActive, true), gte(users.createdAt, since), peopleFilter(filter))),
    ])
    return { active: Number(active?.n ?? 0), joinedLast30Days: Number(joined?.n ?? 0) }
}

export const leaveStats = async (from: string, to: string, filter: LeaveFilter = {}): Promise<LeaveStats & { headcount: Headcount }> => {
    const [rows, people] = await Promise.all([
        db
            .select({
                userId: personLeaves.userId,
                startDate: personLeaves.startDate,
                endDate: personLeaves.endDate,
                status: personLeaves.status,
                departmentId: users.departmentId,
                departmentName: departments.name,
            })
            .from(personLeaves)
            .innerJoin(users, eq(users.id, personLeaves.userId))
            .leftJoin(departments, eq(departments.id, users.departmentId))
            .where(and(lte(personLeaves.startDate, to), gte(personLeaves.endDate, from), peopleFilter(filter))),
        headcount(filter),
    ])
    return { ...summariseLeave(rows, from, to), headcount: people }
}
