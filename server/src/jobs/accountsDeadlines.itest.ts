import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import request from "supertest"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { db } from "../config/db.js"
import { env } from "../config/env.js"
import { auditLogs, departments, notifications, refreshTokens, stores, users } from "../db/schema/core.js"
import { checklistDefinitions } from "../db/schema/checklistDefinition.js"
import { checklistInstanceAssignees, checklistInstanceItems, checklistInstances } from "../db/schema/checklistInstance.js"
import { hashPassword } from "../utils/password.js"
import { orgLocalDate } from "../modules/checklistInstances/checklistReportRange.js"
import { alarmClock, ringDueAlarms } from "../modules/checklistInstances/checklistAlarm.js"
import { latestAlarmSlot } from "../modules/checklistInstances/alarmSnooze.js"
import { bootApp, PASSWORD } from "../test/integrationHarness.js"
import { generateInstanceForDefinition, loadDefinitionForGeneration } from "./checklistInstanceGenerator.job.js"
import { sendPendingNotices } from "../modules/checklistInstances/pendingNotice.service.js"

const DAY_MS = 24 * 60 * 60 * 1000
const today = orgLocalDate(new Date())
const shift = (key: string, days: number) => new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
const localAt = (key: string, hour: number) => new Date(Date.parse(`${key}T${String(hour).padStart(2, "0")}:00:00Z`) - env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)
const dayOfMonth = (key: string) => Number(key.slice(8, 10))

let app: Application
let adminToken = ""
let workerToken = ""
const storeId = createId()
const departmentId = createId()
const workerId = createId()
const userIds: string[] = []
const definitionIds: string[] = []

const monthly = (dueKey: string, extra: Record<string, unknown> = {}) => ({
    name: `TDS payment ${createId().slice(0, 6)}`,
    storeIds: [storeId],
    recurrence: "MONTHLY",
    startDate: shift(dueKey, -40),
    occurrenceDays: [dayOfMonth(dueKey)],
    earlyDays: 5,
    lateDays: 5,
    assigneeIds: [workerId],
    items: [{ label: "Challan paid and saved?", itemType: "YES_NO" }],
    ...extra,
})

const create = async (body: Record<string, unknown>) => {
    const res = await request(app).post("/checklist-definitions").set("Authorization", `Bearer ${adminToken}`).send(body)
    expect(res.status).toBe(201)
    definitionIds.push(res.body.data.id as string)
    return res.body.data as { id: string; earlyDays: number; lateDays: number; occurrenceDays: number[] | null }
}

const runsOf = (definitionId: string) =>
    db.select().from(checklistInstances).where(and(eq(checklistInstances.definitionId, definitionId), isNull(checklistInstances.deletedAt)))

const generateAt = async (definitionId: string, now: Date) => {
    const definition = (await loadDefinitionForGeneration(definitionId))!
    await generateInstanceForDefinition(definition, now)
}

const runDueOn = async (dueKey: string) => {
    const { id } = await create(monthly(dueKey))
    await generateAt(id, localAt(shift(dueKey, -5), 10))
    const [run] = await runsOf(id)
    expect(run?.periodKey).toBe(dueKey)
    return run!
}

const tickFirstItem = (instanceId: string) =>
    db.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, instanceId)).then(async ([item]) =>
        request(app).patch(`/checklist-instance-items/${item!.id}`).set("Authorization", `Bearer ${workerToken}`).send({ isDone: true, booleanAnswer: "YES" }))

beforeAll(async () => {
    app = await bootApp()
    const tag = createId().slice(0, 8)
    await db.insert(stores).values({ id: storeId, name: `Accounts store ${tag}` })
    await db.insert(departments).values({ id: departmentId, name: `Accounts ${tag}`, shortName: `Accounts ${tag}`, storeId, alarmReminders: true })
    const passwordHash = await hashPassword(PASSWORD)
    const admin = { id: createId(), email: `admin.${tag}@itest.local` }
    const worker = { id: workerId, email: `accounts.${tag}@itest.local` }
    await db.insert(users).values({ ...admin, passwordHash, firstName: "Admin", role: "ADMIN", isActive: true, mustChangePassword: false })
    await db.insert(users).values({ ...worker, passwordHash, firstName: "Accountant", role: "USER", isActive: true, mustChangePassword: false, storeId, departmentId })
    userIds.push(admin.id, worker.id)
    adminToken = (await request(app).post("/auth/login").send({ email: admin.email, password: PASSWORD })).body.accessToken as string
    workerToken = (await request(app).post("/auth/login").send({ email: worker.email, password: PASSWORD })).body.accessToken as string
})

afterAll(async () => {
    if (definitionIds.length) await db.delete(checklistDefinitions).where(inArray(checklistDefinitions.id, definitionIds))
    await db.delete(refreshTokens).where(inArray(refreshTokens.userId, userIds))
    await db.delete(notifications).where(inArray(notifications.recipientId, userIds))
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, userIds))
    await db.delete(users).where(inArray(users.id, userIds))
    await db.delete(departments).where(eq(departments.id, departmentId))
    await db.delete(stores).where(eq(stores.id, storeId))
})

describe("accounts deadlines: early and late days, alarms and snooze", () => {
    it("saves the due date and early and late days, and keeps them when an edit leaves them out", async () => {
        const due = shift(today, 10)
        const made = await create(monthly(due))
        expect(made).toMatchObject({ earlyDays: 5, lateDays: 5, occurrenceDays: [dayOfMonth(due)] })
        const current = await request(app).get(`/checklist-definitions/${made.id}`).set("Authorization", `Bearer ${adminToken}`)
        const { earlyDays: _early, lateDays: _late, ...withoutDays } = monthly(due)
        const res = await request(app).put(`/checklist-definitions/${made.id}`).set("Authorization", `Bearer ${adminToken}`)
            .send({ ...withoutDays, version: current.body.data.version })
        expect(res.status).toBe(200)
        expect(res.body.data).toMatchObject({ earlyDays: 5, lateDays: 5 })
    })

    it("shows each run exactly as many days early as set, with the days copied onto the run", async () => {
        const due = shift(today, 10)
        const { id } = await create(monthly(due))
        await generateAt(id, localAt(shift(due, -6), 10))
        expect(await runsOf(id)).toHaveLength(0)
        await generateAt(id, localAt(shift(due, -5), 10))
        const runs = await runsOf(id)
        expect(runs).toHaveLength(1)
        expect(runs[0]).toMatchObject({ periodKey: due, earlyDays: 5, lateDays: 5, cutoffTime: null })
    })

    it("can be filled during the late days and shows as late, not missed", async () => {
        const run = await runDueOn(shift(today, -2))
        const view = await request(app).get(`/checklist-instances/${run.id}`).set("Authorization", `Bearer ${workerToken}`)
        expect(view.status).toBe(200)
        expect(view.body.data).toMatchObject({ isLate: true, isMissed: false })
        expect((await tickFirstItem(run.id)).status).toBe(200)
    })

    it("closes once the late days are over", async () => {
        const run = await runDueOn(shift(today, -7))
        const view = await request(app).get(`/checklist-instances/${run.id}`).set("Authorization", `Bearer ${workerToken}`)
        expect(view.body.data).toMatchObject({ isLate: false, isMissed: true })
        const res = await tickFirstItem(run.id)
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(/closed/)
    })

    it("rings an overdue alarm in the late days, and a snooze until tomorrow silences it", async () => {
        const run = await runDueOn(shift(today, -1))
        // Alarms ring at the times set in Settings: ring as if just after the latest one.
        const ringAt = new Date(latestAlarmSlot(Date.now(), alarmClock()) + 60_000)
        expect(await ringDueAlarms(ringAt)).toBeGreaterThanOrEqual(1)
        const [notice] = await db.select().from(notifications)
            .where(and(eq(notifications.recipientId, workerId), eq(notifications.checklistInstanceId, run.id)))
        expect(notice?.title).toMatch(/^Checklist awaiting you \(overdue\): /)

        const mine = await request(app).get("/checklist-instances/mine/alarms").set("Authorization", `Bearer ${workerToken}`)
        const alarm = (mine.body.data as { instanceId: string; kind: string; late: boolean; snoozeChoices: string[] }[]).find((a) => a.instanceId === run.id)
        expect(alarm).toMatchObject({ kind: "DUE", late: true, snoozeChoices: ["30m", "2h", "tomorrow"] })

        const snoozed = await request(app).post(`/checklist-instances/${run.id}/alarm/snooze`).set("Authorization", `Bearer ${workerToken}`).send({ choice: "tomorrow" })
        expect(snoozed.status).toBe(200)
        expect(snoozed.body.data.snoozedUntil).toBe(localAt(shift(today, 1), 11).toISOString())

        await db.update(checklistInstanceAssignees).set({ alarmRungAt: null }).where(eq(checklistInstanceAssignees.instanceId, run.id))
        await ringDueAlarms(ringAt)
        const notices = await db.select().from(notifications)
            .where(and(eq(notifications.recipientId, workerId), eq(notifications.checklistInstanceId, run.id), eq(notifications.type, "CHECKLIST_ALARM")))
        expect(notices).toHaveLength(1)
    })

    describe("pending notices", () => {
        // Each test starts with nothing else waiting for the accountant, so a notice covers only its own runs.
        beforeEach(async () => {
            await db.update(checklistInstances).set({ verificationStatus: "APPROVED" }).where(eq(checklistInstances.storeId, storeId))
            await db.delete(notifications).where(eq(notifications.recipientId, workerId))
        })

        const waiting = async (dueKey: string, extra: Record<string, unknown> = {}) => {
            const { id } = await create(monthly(dueKey, extra))
            await generateAt(id, localAt(shift(dueKey, -5), 10))
            return (await runsOf(id)).find((run) => run.periodKey === dueKey)!
        }
        const notices = async () => (await db.select().from(notifications).where(eq(notifications.recipientId, workerId)).orderBy(notifications.createdAt))
            .filter((n) => ["CHECKLIST_UPCOMING", "CHECKLIST_DUE_COUNTDOWN", "CHECKLIST_OVERDUE"].includes(n.type))
        const titles = async () => (await notices()).map((n) => n.title)

        it("follows one question from 5 days before to 5 days after, once per reminder, from 9 AM", async () => {
            const due = shift(today, 8)
            const run = await waiting(due)
            const sent: string[] = []
            const seen = new Set<string>()
            for (let day = -5; day <= 6; day++) {
                for (const hour of [8, 9, 15]) {
                    await sendPendingNotices(localAt(shift(due, day), hour))
                    const fresh = (await notices()).filter((n) => !seen.has(n.id))
                    fresh.forEach((n) => { seen.add(n.id); sent.push(`${day} ${hour}:00 ${n.title}`) })
                }
            }
            const question = "Challan paid and saved?"
            expect(sent).toEqual([
                `-5 9:00 Due in 5 days: ${question}`, `-2 9:00 Due in 2 days: ${question}`, `-1 9:00 Due tomorrow: ${question}`,
                `1 9:00 Overdue: ${question}`, `5 9:00 Overdue, last day: ${question}`,
            ])
            expect((await notices()).every((n) => n.checklistInstanceId === run.id)).toBe(true)
        })

        it("sends a summary for a checklist with several questions, and one for several checklists", async () => {
            const due = shift(today, 5)
            const ten = Array.from({ length: 10 }, (_, i) => ({ label: `Question ${i + 1}`, itemType: "YES_NO" }))
            const run = await waiting(due, { items: ten })
            await sendPendingNotices(localAt(today, 10))
            const [first] = await notices()
            expect(first).toMatchObject({ title: `Due in 5 days: ${run.title}`, checklistInstanceId: run.id })
            expect(first!.message).toMatch(/^Your monthly checklist is pending; please fill it out\. It is due on .* You can submit it early\.$/)
            expect(first!.message).not.toContain("Question 1")

            await waiting(shift(today, 4))
            await sendPendingNotices(localAt(today, 11))
            const all = await notices()
            expect(all).toHaveLength(2)
            expect(all.find((n) => n.id !== first!.id)).toMatchObject({ title: "Due in 4 days: 2 monthly checklists", checklistInstanceId: null })
        })

        it("stops once it is filled, and the last-day reminder still opens a run that can be filled", async () => {
            const run = await waiting(shift(today, -5))
            await sendPendingNotices(localAt(today, 10))
            expect(await titles()).toEqual(["Overdue, last day: Challan paid and saved?"])
            expect((await tickFirstItem(run.id)).status).toBe(200)
            await db.update(checklistInstances).set({ dueNoticeDaysLeft: null }).where(eq(checklistInstances.id, run.id))
            await sendPendingNotices(localAt(today, 11))
            expect(await notices()).toHaveLength(1)
        })

        it("gives a new checklist the days of its recurrence when none are sent", async () => {
            const { earlyDays: _early, lateDays: _late, ...withoutDays } = monthly(shift(today, 10))
            expect(await create(withoutDays)).toMatchObject({ earlyDays: 5, lateDays: 5 })
            expect(await create({ ...withoutDays, name: "Weekly one", recurrence: "WEEKLY", occurrenceDays: undefined })).toMatchObject({ earlyDays: 3, lateDays: 3 })
        })
    })

    it("lists my upcoming due dates for the calendar", async () => {
        const due = shift(today, 20)
        const { id } = await create(monthly(due))
        const res = await request(app).get(`/checklist-instances/mine/due-dates?from=${today}&to=${shift(today, 40)}`).set("Authorization", `Bearer ${workerToken}`)
        expect(res.status).toBe(200)
        const mine = (res.body.data as { definitionId: string; dueOn: string; earlyDays: number; lateDays: number }[]).filter((d) => d.definitionId === id)
        expect(mine[0]).toMatchObject({ dueOn: due, earlyDays: 5, lateDays: 5 })
    })
})
