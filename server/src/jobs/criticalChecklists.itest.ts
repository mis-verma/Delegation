import { afterAll, beforeAll, describe, expect, it } from "vitest"
import request from "supertest"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { db } from "../config/db.js"
import { env } from "../config/env.js"
import { auditLogs, departments, notifications, refreshTokens, stores, users, type Role } from "../db/schema/core.js"
import { checklistDefinitions } from "../db/schema/checklistDefinition.js"
import { checklistInstanceItems, checklistInstances } from "../db/schema/checklistInstance.js"
import { hashPassword } from "../utils/password.js"
import { orgLocalDate } from "../modules/checklistInstances/checklistReportRange.js"
import { alarmClock, ringDueAlarms } from "../modules/checklistInstances/checklistAlarm.js"
import { latestAlarmSlot } from "../modules/checklistInstances/alarmSnooze.js"
import { bootApp, PASSWORD } from "../test/integrationHarness.js"
import { generateInstanceForDefinition, loadDefinitionForGeneration } from "./checklistInstanceGenerator.job.js"

const DAY_MS = 24 * 60 * 60 * 1000
const today = orgLocalDate(new Date())
const shift = (key: string, days: number) => new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
const morningOf = (key: string) => new Date(Date.parse(`${key}T10:00:00Z`) - env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)

type Who = "admin" | "worker" | "head" | "senior" | "otherHead" | "pc" | "mainHead" | "goldWorker" | "goldHead"

let app: Application
const storeId = createId()
const accounts = createId()
const sales = createId()
const showroom = createId()
const gold = createId()
const people: Record<Who, { id: string; role: Role; departmentId?: string }> = {
    admin: { id: createId(), role: "ADMIN" },
    worker: { id: createId(), role: "USER", departmentId: accounts },
    head: { id: createId(), role: "MANAGER", departmentId: accounts },
    senior: { id: createId(), role: "SENIOR", departmentId: accounts },
    otherHead: { id: createId(), role: "MANAGER", departmentId: sales },
    pc: { id: createId(), role: "PC" },
    mainHead: { id: createId(), role: "MANAGER", departmentId: showroom },
    goldWorker: { id: createId(), role: "USER", departmentId: gold },
    goldHead: { id: createId(), role: "MANAGER", departmentId: gold },
}
const tokens = {} as Record<Who, string>
const definitionIds: string[] = []

const as = (who: Who) => {
    const call = (method: "get" | "post" | "patch" | "put", path: string) => request(app)[method](path).set("Authorization", `Bearer ${tokens[who]}`)
    return { get: (path: string) => call("get", path), post: (path: string) => call("post", path), patch: (path: string) => call("patch", path), put: (path: string) => call("put", path) }
}

const body = (dueKey: string, extra: Record<string, unknown> = {}) => ({
    name: `GST return ${createId().slice(0, 6)}`,
    storeIds: [storeId],
    recurrence: "MONTHLY",
    startDate: shift(dueKey, -40),
    occurrenceDays: [Number(dueKey.slice(8, 10))],
    lateDays: 0,
    isCritical: true,
    headGraceDays: 5,
    assigneeIds: [people.worker.id],
    items: [{ label: "Return filed?", itemType: "YES_NO" }, { label: "Challan saved?", itemType: "YES_NO" }],
    ...extra,
})

const runDueOn = async (dueKey: string, extra: Record<string, unknown> = {}) => {
    const res = await as("admin").post("/checklist-definitions").send(body(dueKey, extra))
    expect(res.status).toBe(201)
    const definitionId = res.body.data.id as string
    definitionIds.push(definitionId)
    await generateInstanceForDefinition((await loadDefinitionForGeneration(definitionId))!, morningOf(shift(dueKey, -1)))
    const runs = await db.select().from(checklistInstances).where(and(eq(checklistInstances.definitionId, definitionId), isNull(checklistInstances.deletedAt)))
    return runs.find((run) => run.periodKey === dueKey)!
}

const itemsOf = (runId: string) => db.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, runId)).orderBy(checklistInstanceItems.order)
const answer = (who: Who, itemId: string, isDone = true) => as(who).patch(`/checklist-instance-items/${itemId}`).send(isDone ? { isDone, booleanAnswer: "YES" } : { isDone })
const view = async (who: Who, runId: string) => (await as(who).get(`/checklist-instances/${runId}`)).body.data
const criticalFor = async (who: Who) => (await as(who).get("/checklist-instances/team/critical")).body.data as { id: string; canComplete: boolean; doneItems: number; assigneeNames: string[] }[]
const alarmsFor = async (who: Who) => (await as(who).get("/checklist-instances/mine/alarms")).body.data as { instanceId: string; asHead: boolean; closesAt: string; snoozeChoices: string[]; snoozedUntil: string | null }[]
const completeAs = async (who: Who, runId: string) => {
    for (const item of await itemsOf(runId)) expect((await answer(who, item.id)).status).toBe(200)
    return as(who).patch(`/checklist-instances/${runId}/submit`)
}

beforeAll(async () => {
    app = await bootApp()
    const tag = createId().slice(0, 8)
    await db.insert(stores).values({ id: storeId, name: `Critical store ${tag}` })
    await db.insert(departments).values([
        { id: accounts, name: `Accounts ${tag}`, shortName: `Accounts ${tag}`, storeId },
        { id: sales, name: `Sales ${tag}`, shortName: `Sales ${tag}`, storeId },
        { id: showroom, name: `Showroom ${tag}`, shortName: `Showroom ${tag}`, storeId },
    ])
    await db.insert(departments).values({ id: gold, name: `Gold ${tag}`, shortName: `Gold ${tag}`, storeId, parentId: showroom })
    const passwordHash = await hashPassword(PASSWORD)
    for (const [who, person] of Object.entries(people) as [Who, (typeof people)[Who]][]) {
        const email = `${who.toLowerCase()}.${tag}@itest.local`
        await db.insert(users).values({ ...person, email, passwordHash, firstName: who, isActive: true, mustChangePassword: false, storeId })
        tokens[who] = (await request(app).post("/auth/login").send({ email, password: PASSWORD })).body.accessToken as string
    }
})

afterAll(async () => {
    const ids = Object.values(people).map((p) => p.id)
    if (definitionIds.length) await db.delete(checklistDefinitions).where(inArray(checklistDefinitions.id, definitionIds))
    await db.delete(notifications).where(inArray(notifications.recipientId, ids))
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, ids))
    await db.delete(refreshTokens).where(inArray(refreshTokens.userId, ids))
    await db.delete(users).where(inArray(users.id, ids))
    await db.delete(departments).where(eq(departments.id, gold))
    await db.delete(departments).where(inArray(departments.id, [accounts, sales, showroom]))
    await db.delete(stores).where(eq(stores.id, storeId))
})

describe("critical checklists: a department head completes what their team missed", () => {
    it("lets only the department's head fill and submit a missed run, then hands it to the other head", async () => {
        const run = await runDueOn(shift(today, -3))
        const [first] = await itemsOf(run.id)
        expect((await answer("worker", first!.id)).status).toBe(400)
        expect((await answer("otherHead", first!.id)).status).toBe(403)
        expect(await view("head", run.id)).toMatchObject({ isMissed: true, isCritical: true, canCompleteAsHead: true })
        expect((await criticalFor("head")).find((r) => r.id === run.id)).toMatchObject({ canComplete: true, doneItems: 0, assigneeNames: ["worker"] })
        expect((await criticalFor("otherHead")).some((r) => r.id === run.id)).toBe(false)

        expect((await answer("head", first!.id)).status).toBe(200)
        expect((await answer("head", first!.id, false)).status).toBe(200)
        const submitted = await completeAs("head", run.id)
        expect(submitted.status).toBe(200)
        expect(submitted.body.data).toMatchObject({ verificationStatus: "PENDING_APPROVAL", approvalStage: "HOD", submittedBy: people.head.id })

        expect((await as("head").patch(`/checklist-instances/${run.id}/verify`).send({ action: "APPROVE" })).status).toBe(403)
        const queueOf = async (who: Who) => ((await as(who).get("/checklist-instances/pending-verification")).body.data as { id: string }[]).map((r) => r.id)
        expect(await queueOf("head")).not.toContain(run.id)
        expect(await queueOf("senior")).toContain(run.id)
        expect((await as("senior").patch(`/checklist-instances/${run.id}/verify`).send({ action: "APPROVE" })).body.data).toMatchObject({ approvalStage: "PC" })
        expect((await as("pc").patch(`/checklist-instances/${run.id}/verify`).send({ action: "APPROVE" })).body.data).toMatchObject({ verificationStatus: "APPROVED" })
        expect((await criticalFor("head")).some((r) => r.id === run.id)).toBe(false)
    })

    it("goes straight to PC when no other head is left, and a send-back stays with the head after their days", async () => {
        await db.update(users).set({ isActive: false }).where(eq(users.id, people.senior.id))
        const run = await runDueOn(shift(today, -3))
        expect((await completeAs("head", run.id)).body.data).toMatchObject({ approvalStage: "PC" })
        const [first] = await itemsOf(run.id)
        const back = await as("pc").patch(`/checklist-instances/${run.id}/send-back`).send({ itemIds: [first!.id], note: "Wrong month" })
        expect(back.status).toBe(200)
        const told = await db.select().from(notifications).where(and(eq(notifications.recipientId, people.head.id), eq(notifications.checklistInstanceId, run.id), eq(notifications.type, "CHECKLIST_REJECTED")))
        expect(told).toHaveLength(1)
        await db.update(checklistInstances).set({ headGraceDays: 0 }).where(eq(checklistInstances.id, run.id))
        expect((await completeAs("head", run.id)).body.data).toMatchObject({ verificationStatus: "PENDING_APPROVAL", approvalStage: "PC" })
        await db.update(users).set({ isActive: true }).where(eq(users.id, people.senior.id))
    })

    it("counts a head who only submits the team's answers as the filler too", async () => {
        const run = await runDueOn(shift(today, -3))
        await db.update(checklistInstanceItems).set({ isDone: true, booleanAnswer: "YES", completedBy: people.worker.id, completedAt: new Date() }).where(eq(checklistInstanceItems.instanceId, run.id))
        expect((await as("head").patch(`/checklist-instances/${run.id}/submit`)).body.data).toMatchObject({ approvalStage: "HOD" })
        expect((await as("head").patch(`/checklist-instances/${run.id}/verify`).send({ action: "APPROVE" })).status).toBe(403)
        const queue = (await as("head").get("/checklist-instances/pending-verification")).body.data as { id: string }[]
        expect(queue.some((r) => r.id === run.id)).toBe(false)
    })

    it("keeps the head read-only before it is missed, once their days are over, and on checklists that aren't critical", async () => {
        const refused = async (runId: string) => {
            const [first] = await itemsOf(runId)
            expect((await answer("head", first!.id)).status).toBe(403)
            expect(await view("head", runId)).toMatchObject({ canCompleteAsHead: false })
        }
        const open = await runDueOn(shift(today, 1))
        await refused(open.id)
        expect((await criticalFor("head")).find((r) => r.id === open.id)).toMatchObject({ canComplete: false })
        const over = await runDueOn(shift(today, -6))
        await refused(over.id)
        expect((await criticalFor("head")).some((r) => r.id === over.id)).toBe(false)
        await refused((await runDueOn(shift(today, -2), { isCritical: false })).id)
    })

    it("counts the head's days from when it closed for the team, and an edit reaches runs already missed", async () => {
        const late = await runDueOn(shift(today, -8), { lateDays: 4 })
        expect(late).toMatchObject({ isCritical: true, headGraceDays: 5, lateDays: 4 })
        expect(await view("head", late.id)).toMatchObject({ canCompleteAsHead: true })

        const plain = await runDueOn(shift(today, -8), { isCritical: false })
        const { version } = (await as("admin").get(`/checklist-definitions/${plain.definitionId}`)).body.data
        const saved = await as("admin").put(`/checklist-definitions/${plain.definitionId}`).send(body(shift(today, -8), { headGraceDays: 10, version }))
        expect(saved.status).toBe(200)
        expect(saved.body.data).toMatchObject({ isCritical: true, headGraceDays: 10 })
        expect(await view("head", plain.id)).toMatchObject({ canCompleteAsHead: true })
    })

    it("never marks a daily run critical", async () => {
        const run = await runDueOn(today, { recurrence: "DAILY", occurrenceDays: null, activeWeekdays: null })
        expect(run).toMatchObject({ isCritical: false, headGraceDays: 0 })
    })

    it("rings every head of the department and snoozes for one of them only", async () => {
        const run = await runDueOn(shift(today, -2))
        const ringAt = new Date(latestAlarmSlot(Date.now(), alarmClock()) + 60_000)
        await ringDueAlarms(ringAt)
        const noticesTo = (who: Who) => db.select().from(notifications).where(and(eq(notifications.recipientId, people[who].id), eq(notifications.checklistInstanceId, run.id), eq(notifications.type, "CHECKLIST_ALARM")))
        const [notice] = await noticesTo("head")
        expect(notice?.title).toBe(`Critical checklist missed: ${run.title}`)
        expect(notice?.message).toMatch(/2 questions are still open\. You can complete it until the end of/)
        expect(await noticesTo("otherHead")).toHaveLength(0)

        expect((await alarmsFor("head")).find((a) => a.instanceId === run.id)).toMatchObject({ asHead: true, snoozeChoices: ["30m", "2h", "tomorrow"], snoozedUntil: null })
        expect((await as("head").post(`/checklist-instances/${run.id}/alarm/snooze`).send({ choice: "tomorrow" })).status).toBe(200)
        expect((await alarmsFor("head")).find((a) => a.instanceId === run.id)?.snoozedUntil).toBeTruthy()
        expect((await alarmsFor("senior")).find((a) => a.instanceId === run.id)?.snoozedUntil).toBeNull()
        expect((await as("otherHead").post(`/checklist-instances/${run.id}/alarm/snooze`).send({ choice: "2h" })).status).toBe(403)

        await ringDueAlarms(new Date(ringAt.getTime() + 60_000))
        expect(await noticesTo("head")).toHaveLength(1)
        expect(await noticesTo("senior")).toHaveLength(1)

        await completeAs("senior", run.id)
        expect((await alarmsFor("senior")).some((a) => a.instanceId === run.id)).toBe(false)
    })
})

describe("critical checklists of a sub-department: the head of the main department looks after them too", () => {
    const goldRun = (dueKey: string, extra: Record<string, unknown> = {}) => runDueOn(dueKey, { assigneeIds: [people.goldWorker.id], ...extra })
    const statusOf = async (who: Who, runId: string) => (await as(who).get(`/checklist-instances/${runId}`)).status
    const queueOf = async (who: Who) => ((await as(who).get("/checklist-instances/pending-verification")).body.data as { id: string }[]).map((r) => r.id)
    const teamListOf = async (who: Who) => ((await as(who).get("/checklist-instances?limit=200")).body.data as { id: string }[]).map((r) => r.id)
    const noticesTo = (who: Who, runId: string, type: string) => db.select().from(notifications)
        .where(and(eq(notifications.recipientId, people[who].id), eq(notifications.checklistInstanceId, runId), eq(notifications.type, type)))

    it("shows them, rings and lets the main head complete a missed one, then asks the sub-department's head to approve", async () => {
        const run = await goldRun(shift(today, -3))
        await ringDueAlarms(new Date(latestAlarmSlot(Date.now(), alarmClock()) + 60_000))
        expect(await noticesTo("mainHead", run.id, "CHECKLIST_ALARM")).toHaveLength(1)
        expect(await noticesTo("goldHead", run.id, "CHECKLIST_ALARM")).toHaveLength(1)
        expect(await noticesTo("otherHead", run.id, "CHECKLIST_ALARM")).toHaveLength(0)
        expect((await criticalFor("mainHead")).find((r) => r.id === run.id)).toMatchObject({ canComplete: true, assigneeNames: ["goldWorker"] })
        expect(await teamListOf("mainHead")).toContain(run.id)
        expect(await view("mainHead", run.id)).toMatchObject({ canCompleteAsHead: true })

        expect((await completeAs("mainHead", run.id)).body.data).toMatchObject({ approvalStage: "HOD", submittedBy: people.mainHead.id })
        expect(await queueOf("mainHead")).not.toContain(run.id)
        expect((await as("mainHead").patch(`/checklist-instances/${run.id}/verify`).send({ action: "APPROVE" })).status).toBe(403)
        expect(await queueOf("goldHead")).toContain(run.id)
    })

    it("lets the main head approve one, also when the sub-department has no head of its own", async () => {
        const filled = await goldRun(shift(today, -3))
        await completeAs("goldHead", filled.id)
        expect(await queueOf("mainHead")).toContain(filled.id)
        expect((await as("mainHead").patch(`/checklist-instances/${filled.id}/verify`).send({ action: "APPROVE" })).body.data).toMatchObject({ approvalStage: "PC" })

        await db.update(users).set({ isActive: false }).where(eq(users.id, people.goldHead.id))
        const open = await goldRun(today)
        expect((await completeAs("goldWorker", open.id)).body.data).toMatchObject({ approvalStage: "HOD" })
        expect(await queueOf("mainHead")).toContain(open.id)
        await db.update(users).set({ isActive: true }).where(eq(users.id, people.goldHead.id))
    })

    it("leaves ordinary ones to the sub-department, and a main department's own ones to its own head", async () => {
        const plain = await goldRun(shift(today, -2), { isCritical: false })
        expect(await statusOf("mainHead", plain.id)).toBe(403)
        expect(await teamListOf("mainHead")).not.toContain(plain.id)
        expect(await statusOf("goldHead", plain.id)).toBe(200)

        const above = await runDueOn(shift(today, -2), { assigneeIds: [people.mainHead.id] })
        expect(await statusOf("goldHead", above.id)).toBe(403)
        expect((await criticalFor("goldHead")).some((r) => r.id === above.id)).toBe(false)
    })
})

describe("the checklist tabs", () => {
    type Upcoming = { definitionId: string; opensOn: string; dueOn: string; assigneeIds: string[]; storeIds: string[] }
    const upcoming = async (who: Who, scope: "mine" | "team", cadence: string) =>
        (await as(who).get(`/checklist-instances/upcoming?scope=${scope}&cadence=${cadence}`)).body.data as Upcoming[]
    const summaryOf = async (who: Who, cadence: string) =>
        (await as(who).get(`/checklist-instances/summary?mine=1&cadence=${cadence}&from=${shift(today, -10)}&to=${shift(today, 31)}`)).body.data as { pending: number; due: number }

    it("shows a yearly checklist that is not open yet to its people and to the heads who look after it", async () => {
        const dueOn = shift(today, 90)
        const run = await runDueOn(today, { recurrence: "YEARLY", startDate: dueOn, occurrenceDays: undefined, earlyDays: 5, isCritical: false })
        expect(run).toBeUndefined()
        const definitionId = definitionIds.at(-1)!
        const row = { definitionId, dueOn, opensOn: shift(dueOn, -5), assigneeIds: [people.worker.id], storeIds: [storeId] }
        expect(await upcoming("worker", "mine", "YEARLY")).toEqual([expect.objectContaining(row)])
        for (const who of ["head", "admin", "pc"] as const) expect(await upcoming(who, "team", "YEARLY")).toContainEqual(expect.objectContaining(row))
        for (const who of ["otherHead", "goldWorker"] as const) expect((await upcoming(who, "team", "YEARLY")).map((r) => r.definitionId)).not.toContain(definitionId)
        expect((await upcoming("worker", "mine", "QUARTERLY")).map((r) => r.definitionId)).not.toContain(definitionId)
        expect((await as("worker").get("/checklist-instances/upcoming?scope=mine&cadence=HOURLY")).status).toBe(400)
    })

    it("counts and lists a yearly run under Yearly from the day it opens", async () => {
        const dueOn = shift(today, 3)
        const definitionId = (await as("admin").post("/checklist-definitions").send(body(dueOn, { recurrence: "YEARLY", startDate: dueOn, occurrenceDays: undefined, earlyDays: 5 }))).body.data.id as string
        definitionIds.push(definitionId)
        await generateInstanceForDefinition((await loadDefinitionForGeneration(definitionId))!, new Date())
        expect(await summaryOf("worker", "YEARLY")).toMatchObject({ pending: 1, due: 1 })
        const listed = (await as("worker").get("/checklist-instances/mine?cadence=YEARLY&limit=50")).body.data as { definitionId: string }[]
        expect(listed.map((r) => r.definitionId)).toEqual([definitionId])
    })
})
