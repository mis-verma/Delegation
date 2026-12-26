import { afterAll, beforeAll, describe, expect, it } from "vitest"
import request from "supertest"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { and, eq, inArray } from "drizzle-orm"
import { db } from "../../config/db.js"
import { auditLogs, departments, notifications, personLeaves, refreshTokens, users, type Role } from "../../db/schema/core.js"
import { tasks, taskComments, taskDepartmentApprovals, taskStatusUpdates } from "../../db/schema/task.js"
import { tickets, ticketStatusUpdates } from "../../db/schema/ticket.js"
import { hashPassword } from "../../utils/password.js"
import { bootApp, PASSWORD } from "../../test/integrationHarness.js"
import { departmentService } from "./department.service.js"

type Team = "solan" | "rohru" | "other"

const SPEC: { key: string; role: Role; team: Team | null }[] = [
    { key: "admin", role: "ADMIN", team: null },
    { key: "solanHead", role: "MANAGER", team: "solan" },
    { key: "solanWorker", role: "USER", team: "solan" },
    { key: "rohruWorker", role: "USER", team: "rohru" },
    { key: "otherHead", role: "SENIOR", team: "other" },
    { key: "otherWorker", role: "USER", team: "other" },
]

let app: Application
const teams: Record<Team, string> = { solan: createId(), rohru: createId(), other: createId() }
const people: Record<string, string> = {}
const tokens: Record<string, string> = {}
const ticketIds: string[] = []
const taskIds: string[] = []

const as = (key: string, req: request.Test) => req.set("Authorization", `Bearer ${tokens[key]}`)
const post = (key: string, path: string, body: object = {}) => as(key, request(app).post(path)).send(body)
const get = (key: string, path: string) => as(key, request(app).get(path))
const dayFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()

const raise = async (key: string, body: object = {}) => {
    const res = await post(key, "/tickets", { title: "Cash short", description: "Check it", assignmentMode: "MANUAL", tatHours: 24, departmentId: teams.rohru, assigneeId: people.rohruWorker, ...body })
    expect(res.status).toBe(201)
    ticketIds.push(res.body.data.id)
    return res.body.data as { id: string; awaitingHeadApproval: boolean }
}

const delegate = async (key: string, body: object) => {
    const res = await post(key, "/tasks", { title: "Close the books", dueDate: dayFromNow(3), ...body })
    expect(res.status).toBe(201)
    taskIds.push(res.body.data.id)
    return res.body.data as { id: string; awaitingHeadApproval: boolean }
}

const noticesOf = async (key: string, link: "ticketId" | "taskId", id: string) =>
    (await db.select({ type: notifications.type }).from(notifications).where(and(eq(notifications.recipientId, people[key]!), eq(notifications[link], id)))).map((n) => n.type)

beforeAll(async () => {
    app = await bootApp()
    const tag = createId().slice(0, 8)
    await db.insert(departments).values(Object.entries(teams).map(([name, id]) => ({ id, name: `${name}-${tag}`, shortName: `${name}-${tag}` })))
    const passwordHash = await hashPassword(PASSWORD)
    for (const { key, role, team } of SPEC) {
        const id = createId()
        const email = `${key.toLowerCase()}.${tag}@itest.local`
        await db.insert(users).values({ id, email, passwordHash, firstName: key, role, isActive: true, mustChangePassword: false, departmentId: team && teams[team] })
        people[key] = id
        tokens[key] = (await request(app).post("/auth/login").send({ email, password: PASSWORD })).body.accessToken as string
    }
})

afterAll(async () => {
    const userIds = Object.values(people)
    if (ticketIds.length) {
        await db.delete(ticketStatusUpdates).where(inArray(ticketStatusUpdates.ticketId, ticketIds))
        await db.delete(tickets).where(inArray(tickets.id, ticketIds))
    }
    if (taskIds.length) {
        await db.delete(taskComments).where(inArray(taskComments.taskId, taskIds))
        await db.delete(taskStatusUpdates).where(inArray(taskStatusUpdates.taskId, taskIds))
        await db.delete(tasks).where(inArray(tasks.id, taskIds))
    }
    await db.delete(personLeaves).where(inArray(personLeaves.userId, userIds))
    await db.delete(refreshTokens).where(inArray(refreshTokens.userId, userIds))
    await db.delete(notifications).where(inArray(notifications.recipientId, userIds))
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, userIds))
    await db.delete(users).where(inArray(users.id, userIds))
    await db.update(departments).set({ reportsToId: null }).where(inArray(departments.id, Object.values(teams)))
    await db.delete(departments).where(inArray(departments.id, Object.values(teams)))
})

describe("work of a department that reports to another", () => {
    it("stays out of the other head's reach until it is linked, then reaches them straight away", async () => {
        const before = await raise("otherWorker")
        expect(before.awaitingHeadApproval).toBe(false)
        expect((await get("solanHead", `/tickets/${before.id}`)).status).toBe(403)
        expect((await get("admin", "/departments/with-active-head")).body.data).not.toContain(teams.rohru)

        await departmentService.update(teams.rohru, { reportsToId: teams.solan }, people.admin!)

        expect((await get("solanHead", `/tickets/${before.id}`)).status).toBe(200)
        expect((await get("otherHead", `/tickets/${before.id}`)).status).toBe(403)
        expect((await get("solanWorker", `/tickets/${before.id}`)).status).toBe(403)
        expect((await get("admin", "/departments/with-active-head")).body.data).toEqual(expect.arrayContaining([teams.solan, teams.rohru]))
    })

    it("has its tickets checked, given out and declined by that head", async () => {
        const ticket = await raise("otherWorker")
        expect(ticket.awaitingHeadApproval).toBe(true)
        await expect.poll(() => noticesOf("solanHead", "ticketId", ticket.id)).not.toHaveLength(0)
        expect((await post("otherHead", `/tickets/${ticket.id}/approve-assignment`)).status).toBe(403)
        expect((await post("solanHead", `/tickets/${ticket.id}/approve-assignment`)).status).toBe(200)

        const refused = await raise("otherWorker")
        expect((await post("otherHead", `/tickets/${refused.id}/decline`, { reason: "Not for this team" })).status).toBe(403)
        expect((await post("solanHead", `/tickets/${refused.id}/decline`, { reason: "Not for this team" })).status).toBe(200)

        expect((await raise("solanHead")).awaitingHeadApproval).toBe(false)
    })

    it("counts its tickets when the head's department is picked, and only its own when it is", async () => {
        const listed = async (departmentId: string) => {
            const res = await get("admin", `/tickets?departmentId=${departmentId}&limit=50`)
            expect(res.status).toBe(200)
            return (res.body.data as { id: string }[]).map((t) => t.id)
        }
        expect(await listed(teams.solan)).toEqual(expect.arrayContaining(ticketIds))
        const own = await raise("solanHead", { departmentId: teams.solan, assigneeId: people.solanWorker })
        expect(await listed(teams.rohru)).not.toContain(own.id)
    })

    it("has its delegations approved by that head, once for both departments", async () => {
        const task = await delegate("otherHead", { departmentId: teams.rohru, assigneeId: people.rohruWorker, additionalAssigneeIds: [people.solanWorker] })
        expect(task.awaitingHeadApproval).toBe(true)
        await expect.poll(() => noticesOf("solanHead", "taskId", task.id)).not.toHaveLength(0)
        expect((await get("solanHead", `/tasks/${task.id}`)).status).toBe(200)

        expect((await post("solanHead", `/tasks/${task.id}/approve-assignment`)).status).toBe(200)
        const rows = await db.select().from(taskDepartmentApprovals).where(eq(taskDepartmentApprovals.taskId, task.id))
        expect(rows.map((r) => [r.departmentId, r.status]).sort()).toEqual([[teams.rohru, "approved"], [teams.solan, "approved"]].sort())
        const [after] = await db.select({ waiting: tasks.awaitingHeadApproval }).from(tasks).where(eq(tasks.id, task.id))
        expect(after!.waiting).toBe(false)
    })

    it("has finished delegations checked by that head", async () => {
        const task = await delegate("solanHead", { departmentId: teams.rohru, assigneeId: people.rohruWorker })
        expect(task.awaitingHeadApproval).toBe(false)
        const other = await delegate("otherHead", { departmentId: teams.rohru, assigneeId: people.rohruWorker })
        await post("solanHead", `/tasks/${other.id}/approve-assignment`)
        await db.update(tasks).set({ status: "pending_approval", approvalStage: "HOD", submittedAt: new Date() }).where(eq(tasks.id, other.id))
        const waiting = await get("solanHead", "/tasks/pending-approval")
        expect((waiting.body.data as { id: string }[]).map((t) => t.id)).toContain(other.id)
        expect((await as("solanHead", request(app).patch(`/tasks/${other.id}/verify`)).send({ action: "APPROVE" })).status).toBe(200)
        const [after] = await db.select({ stage: tasks.approvalStage, status: tasks.status }).from(tasks).where(eq(tasks.id, other.id))
        expect(after!.status === "done" || after!.stage === "PC").toBe(true)
    })

    it("has its leave decided by that head and by no other", async () => {
        const [startDate, endDate] = [dayFromNow(20).slice(0, 10), dayFromNow(21).slice(0, 10)]
        const asked = await post("rohruWorker", "/leave", { userId: people.rohruWorker, startDate, endDate, reason: "Family" })
        expect(asked.status).toBe(201)
        const id = asked.body.data.id as string
        await expect.poll(async () => (await db.select({ id: notifications.id }).from(notifications).where(and(eq(notifications.recipientId, people.solanHead!), eq(notifications.type, "LEAVE_REQUESTED")))).length).toBe(1)

        const idsFor = async (key: string) => JSON.stringify((await get(key, "/leave")).body.data)
        expect(await idsFor("solanHead")).toContain(id)
        expect(await idsFor("otherHead")).not.toContain(id)
        expect((await post("otherHead", `/leave/${id}/approve`)).status).toBe(403)
        expect((await post("solanHead", `/leave/${id}/approve`)).status).toBe(200)
        expect((await db.select({ status: personLeaves.status }).from(personLeaves).where(eq(personLeaves.id, id)))[0]!.status).toBe("APPROVED")
    })
})
