import { afterAll, beforeAll, describe, expect, it } from "vitest"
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
import { ringDueAlarms } from "../modules/checklistInstances/checklistAlarm.js"
import { latestAlarmSlot } from "../modules/checklistInstances/alarmSnooze.js"
import { bootApp, PASSWORD } from "../test/integrationHarness.js"
import { generateInstanceForDefinition, loadDefinitionForGeneration } from "./checklistInstanceGenerator.job.js"
import { checklistsDueCountdown } from "./dueReminders.job.js"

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
    await db.insert(departments).values({ id: departmentId, name: `Accounts ${tag}`, storeId, alarmReminders: true })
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
        // Alarms ring at set times of day (11 AM and 4 PM): ring as if just after the latest one.
        const ringAt = new Date(latestAlarmSlot(Date.now(), env.CHECKLIST_TIMEZONE_OFFSET_MINUTES) + 60_000)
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

    it("sends a due-in-2-days and a due-tomorrow notice once each, not on the day the run appeared", async () => {
        const due = shift(today, 2)
        const { id } = await create(monthly(due))
        await generateAt(id, localAt(shift(due, -5), 10))
        const [run] = await runsOf(id)
        await db.update(checklistInstances).set({ upcomingNotifiedAt: localAt(shift(due, -5), 10) }).where(eq(checklistInstances.id, run!.id))

        const titles = async () => (await db.select().from(notifications)
            .where(and(eq(notifications.checklistInstanceId, run!.id), eq(notifications.type, "CHECKLIST_DUE_COUNTDOWN")))).map((n) => n.title)

        await checklistsDueCountdown(localAt(today, 8))
        expect(await titles()).toEqual([])
        await checklistsDueCountdown(localAt(today, 10))
        await checklistsDueCountdown(localAt(today, 11))
        expect(await titles()).toEqual([expect.stringMatching(/^Due in 2 days: /)])
        await checklistsDueCountdown(localAt(shift(today, 1), 10))
        expect((await titles()).sort()).toEqual([expect.stringMatching(/^Due in 2 days: /), expect.stringMatching(/^Due tomorrow: /)].sort())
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
