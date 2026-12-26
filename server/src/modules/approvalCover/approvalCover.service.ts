import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, or } from "drizzle-orm"
import { alias } from "drizzle-orm/mysql-core"
import { createId } from "@paralleldrive/cuid2"
import { db } from "../../config/db.js"
import { auditLogs, departments, personLeaves, users, type Role } from "../../db/schema/core.js"
import { approvalCovers } from "../../db/schema/approvalCover.js"
import { AppError } from "../../utils/AppError.js"
import { auditService } from "../audit/audit.service.js"
import { reportingDepartmentIdsOf } from "../departments/departmentTeams.js"
import { notifySafely } from "../notifications/notificationCore.js"
import { orgLocalDate } from "../checklistInstances/checklistReportRange.js"
import { notifyCoverRestored, notifyCoverStarted, notifyCoverStopped } from "./approvalCoverNotifications.js"
import { COVER_ELIGIBLE_ROLES, MAX_ACTIVE_COVERS_GIVEN, RESTORE_WINDOW_MS, isCoverEligibleRole, validateCoverWindow } from "./approvalCoverRules.js"
import type { CreateApprovalCoverInput } from "./approvalCover.validation.js"

export type CoverApprover = { id: string; role: Role; departmentId: string | null; storeId: string | null; reportingDepartmentIds: string[] }

type Actor = { sub: string; role: Role }

const fromUsers = alias(users, "coverFromUsers")
const toUsers = alias(users, "coverToUsers")

const fullName = (u: { firstName: string; lastName: string | null }) => `${u.firstName} ${u.lastName ?? ""}`.trim()

export type CoverAway = { from: string; to: string; kind: "LEAVE" | "LEAVE_PENDING" | "COVERED" }

const namesOf = async (ids: string[]) => {
    const rows = await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName }).from(users).where(inArray(users.id, ids))
    return (id: string) => {
        const row = rows.find((r) => r.id === id)
        return row ? fullName(row) : "Someone"
    }
}

/** Upcoming leave and covers each person has given, so the picker can warn before a cover goes to someone who is away. */
const awayFor = async (userIds: string[], now: Date): Promise<Map<string, CoverAway[]>> => {
    const away = new Map<string, CoverAway[]>()
    if (userIds.length === 0) return away
    const today = orgLocalDate(now)
    const [leaves, covers] = await Promise.all([
        db.select({ userId: personLeaves.userId, from: personLeaves.startDate, to: personLeaves.endDate, status: personLeaves.status })
            .from(personLeaves)
            .where(and(inArray(personLeaves.userId, userIds), ne(personLeaves.status, "DECLINED"), gte(personLeaves.endDate, today))),
        db.select({ userId: approvalCovers.fromUserId, startsAt: approvalCovers.startsAt, endsAt: approvalCovers.endsAt })
            .from(approvalCovers)
            .where(and(inArray(approvalCovers.fromUserId, userIds), isNull(approvalCovers.revokedAt), gte(approvalCovers.endsAt, now))),
    ])
    const add = (userId: string, entry: CoverAway) => away.set(userId, [...(away.get(userId) ?? []), entry])
    for (const l of leaves) add(l.userId, { from: l.from, to: l.to, kind: l.status === "APPROVED" ? "LEAVE" : "LEAVE_PENDING" })
    for (const c of covers) add(c.userId, { from: orgLocalDate(c.startsAt), to: orgLocalDate(c.endsAt), kind: "COVERED" })
    return away
}

export const approvalCoverService = {
    async activeCoversFor(toUserId: string, now: Date = new Date()): Promise<CoverApprover[]> {
        const rows = await db
            .select({ id: users.id, role: users.role, departmentId: users.departmentId, storeId: users.storeId })
            .from(approvalCovers)
            .innerJoin(users, eq(users.id, approvalCovers.fromUserId))
            .where(and(
                eq(approvalCovers.toUserId, toUserId),
                isNull(approvalCovers.revokedAt),
                lte(approvalCovers.startsAt, now),
                gte(approvalCovers.endsAt, now),
                eq(users.isActive, true),
            ))
        return Promise.all(rows.map(async (row) => ({ ...row, reportingDepartmentIds: await reportingDepartmentIdsOf(row) })))
    },

    async expandWithDelegates(userIds: string[], now: Date = new Date()): Promise<string[]> {
        if (userIds.length === 0) return userIds
        const rows = await db
            .select({ toUserId: approvalCovers.toUserId })
            .from(approvalCovers)
            .innerJoin(users, eq(users.id, approvalCovers.toUserId))
            .where(and(
                inArray(approvalCovers.fromUserId, userIds),
                isNull(approvalCovers.revokedAt),
                lte(approvalCovers.startsAt, now),
                gte(approvalCovers.endsAt, now),
                eq(users.isActive, true),
            ))
        return [...new Set([...userIds, ...rows.map((r) => r.toUserId)])]
    },

    async people(actor: Actor) {
        const rows = await db
            .select({ id: users.id, firstName: users.firstName, lastName: users.lastName, role: users.role, departmentId: users.departmentId, departmentName: departments.name })
            .from(users)
            .leftJoin(departments, eq(departments.id, users.departmentId))
            .where(and(eq(users.isActive, true), inArray(users.role, [...COVER_ELIGIBLE_ROLES])))
            .orderBy(asc(users.firstName))
        const people = rows.filter((r) => r.id !== actor.sub)
        const away = await awayFor(people.map((r) => r.id), new Date())
        return people.map((r) => ({
            id: r.id, name: fullName(r), role: r.role, departmentId: r.departmentId, departmentName: r.departmentName, away: away.get(r.id) ?? [],
        }))
    },

    async listFor(userId: string) {
        const now = new Date()
        const base = {
            id: approvalCovers.id,
            fromUserId: approvalCovers.fromUserId,
            toUserId: approvalCovers.toUserId,
            startsAt: approvalCovers.startsAt,
            endsAt: approvalCovers.endsAt,
            note: approvalCovers.note,
            fromFirst: fromUsers.firstName,
            fromLast: fromUsers.lastName,
            fromRole: fromUsers.role,
            fromDepartmentId: fromUsers.departmentId,
            toFirst: toUsers.firstName,
            toLast: toUsers.lastName,
        }
        const rows = await db
            .select(base)
            .from(approvalCovers)
            .innerJoin(fromUsers, eq(fromUsers.id, approvalCovers.fromUserId))
            .innerJoin(toUsers, eq(toUsers.id, approvalCovers.toUserId))
            .where(and(
                isNull(approvalCovers.revokedAt),
                gte(approvalCovers.endsAt, now),
                or(eq(approvalCovers.fromUserId, userId), eq(approvalCovers.toUserId, userId)),
            ))
            .orderBy(asc(approvalCovers.endsAt))
        const shape = (r: (typeof rows)[number]) => ({
            id: r.id,
            fromUserId: r.fromUserId,
            toUserId: r.toUserId,
            fromName: fullName({ firstName: r.fromFirst, lastName: r.fromLast }),
            toName: fullName({ firstName: r.toFirst, lastName: r.toLast }),
            fromRole: r.fromRole,
            fromDepartmentId: r.fromDepartmentId,
            startsAt: r.startsAt,
            endsAt: r.endsAt,
            note: r.note,
            active: r.startsAt.getTime() <= now.getTime(),
        })
        return {
            given: rows.filter((r) => r.fromUserId === userId).map(shape),
            received: rows.filter((r) => r.toUserId === userId).map(shape),
        }
    },

    async create(input: CreateApprovalCoverInput, actor: Actor) {
        const fromUserId = input.fromUserId ?? actor.sub
        if (fromUserId !== actor.sub && actor.role !== "ADMIN") throw AppError.forbidden("Only an admin can set a cover for someone else.")
        if (!isCoverEligibleRole(actor.role)) throw AppError.forbidden("Only an approver can pass approvals to someone.")
        if (input.toUserId === fromUserId) throw AppError.badRequest("Pick someone other than yourself.")

        const person = { id: users.id, role: users.role, isActive: users.isActive, firstName: users.firstName, lastName: users.lastName }
        const [from] = await db.select(person).from(users).where(eq(users.id, fromUserId)).limit(1)
        const [to] = await db.select(person).from(users).where(eq(users.id, input.toUserId)).limit(1)
        if (!from || !from.isActive || !isCoverEligibleRole(from.role)) throw AppError.badRequest("That person does not approve anything, so there is nothing to pass on.")
        if (!to || !to.isActive) throw AppError.badRequest("That person is not active.")
        if (!isCoverEligibleRole(to.role)) throw AppError.badRequest("Pick a department head, PC or Admin to cover approvals.")

        const now = new Date()
        const startsAt = input.startsAt ? new Date(input.startsAt) : now
        const endsAt = new Date(input.endsAt)
        const windowProblem = validateCoverWindow(startsAt, endsAt, now)
        if (windowProblem) throw AppError.badRequest(windowProblem)

        const [givenRow] = await db
            .select({ value: count() })
            .from(approvalCovers)
            .where(and(eq(approvalCovers.fromUserId, fromUserId), isNull(approvalCovers.revokedAt), gte(approvalCovers.endsAt, now)))
        const given = givenRow?.value ?? 0
        if (given >= MAX_ACTIVE_COVERS_GIVEN) throw AppError.conflict(`You already have ${MAX_ACTIVE_COVERS_GIVEN} covers set. Stop one first.`)

        const id = createId()
        await db.insert(approvalCovers).values({ id, fromUserId, toUserId: input.toUserId, startsAt, endsAt, note: input.note || null, createdBy: actor.sub })
        await auditService.record({
            entityType: "ApprovalCover", entityId: id, action: "CREATE", actorId: actor.sub,
            after: { fromUserId, toUserId: input.toUserId, startsAt, endsAt, note: input.note ?? null },
        })
        void notifySafely(() => notifyCoverStarted(
            { fromUserId, toUserId: input.toUserId, fromName: fullName(from), toName: fullName(to), startsAt, endsAt, note: input.note || null },
            now,
        ))
        return { id }
    },

    async revoke(id: string, actor: Actor) {
        const [cover] = await db.select().from(approvalCovers).where(eq(approvalCovers.id, id)).limit(1)
        if (!cover || cover.revokedAt) throw AppError.notFound("That cover is not active.")
        const mayRevoke = actor.role === "ADMIN" || cover.fromUserId === actor.sub || cover.toUserId === actor.sub
        if (!mayRevoke) throw AppError.forbidden()
        const [result] = await db.update(approvalCovers).set({ revokedAt: new Date() }).where(and(eq(approvalCovers.id, id), isNull(approvalCovers.revokedAt)))
        if (result.affectedRows === 0) throw AppError.conflict("That cover was just stopped.")
        await auditService.record({
            entityType: "ApprovalCover", entityId: id, action: "REVOKE", actorId: actor.sub,
            before: { fromUserId: cover.fromUserId, toUserId: cover.toUserId, endsAt: cover.endsAt },
        })
        void notifySafely(async () => {
            const nameOf = await namesOf([cover.fromUserId, cover.toUserId, actor.sub])
            await notifyCoverStopped(
                { fromUserId: cover.fromUserId, toUserId: cover.toUserId, fromName: nameOf(cover.fromUserId), toName: nameOf(cover.toUserId) },
                { id: actor.sub, name: nameOf(actor.sub) },
            )
        })
    },

    /** Undo of a stop: only whoever stopped the cover can bring it back, within a few minutes and before it ends. */
    async restore(id: string, actor: Actor) {
        const [cover] = await db.select().from(approvalCovers).where(eq(approvalCovers.id, id)).limit(1)
        if (!cover) throw AppError.notFound("That cover no longer exists.")
        if (!cover.revokedAt) return
        const [stop] = await db
            .select({ actorId: auditLogs.actorId })
            .from(auditLogs)
            .where(and(eq(auditLogs.entityType, "ApprovalCover"), eq(auditLogs.entityId, id), eq(auditLogs.action, "REVOKE")))
            .orderBy(desc(auditLogs.createdAt))
            .limit(1)
        if (stop?.actorId !== actor.sub) throw AppError.forbidden("Only the person who stopped this cover can undo it.")
        const now = new Date()
        if (now.getTime() - cover.revokedAt.getTime() > RESTORE_WINDOW_MS) throw AppError.conflict("It is too late to undo. Set a new cover instead.")
        if (cover.endsAt.getTime() <= now.getTime()) throw AppError.conflict("That cover has already ended.")

        const [givenRow] = await db
            .select({ value: count() })
            .from(approvalCovers)
            .where(and(eq(approvalCovers.fromUserId, cover.fromUserId), isNull(approvalCovers.revokedAt), gte(approvalCovers.endsAt, now)))
        if ((givenRow?.value ?? 0) >= MAX_ACTIVE_COVERS_GIVEN) throw AppError.conflict(`There are already ${MAX_ACTIVE_COVERS_GIVEN} covers set. Stop one first.`)

        const [result] = await db.update(approvalCovers).set({ revokedAt: null }).where(and(eq(approvalCovers.id, id), isNotNull(approvalCovers.revokedAt)))
        if (result.affectedRows === 0) return
        await auditService.record({
            entityType: "ApprovalCover", entityId: id, action: "RESTORE", actorId: actor.sub,
            after: { fromUserId: cover.fromUserId, toUserId: cover.toUserId, endsAt: cover.endsAt },
        })
        void notifySafely(async () => {
            const nameOf = await namesOf([cover.fromUserId, cover.toUserId])
            await notifyCoverRestored(
                { fromUserId: cover.fromUserId, toUserId: cover.toUserId, fromName: nameOf(cover.fromUserId), toName: nameOf(cover.toUserId), endsAt: cover.endsAt },
                actor.sub,
            )
        })
    },
}
