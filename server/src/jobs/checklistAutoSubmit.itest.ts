import { afterAll, beforeAll, describe, expect, it } from "vitest"
import request from "supertest"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { db } from "../config/db.js"
import { env } from "../config/env.js"
import { auditLogs, departments, notifications, refreshTokens, stores, users } from "../db/schema/core.js"
import { checklistDefinitions } from "../db/schema/checklistDefinition.js"
import { checklistInstanceImages, checklistInstanceItems, checklistInstances } from "../db/schema/checklistInstance.js"
import { hashPassword } from "../utils/password.js"
import { orgLocalDate } from "../modules/checklistInstances/checklistReportRange.js"
import { bootApp, PASSWORD } from "../test/integrationHarness.js"
import { generateInstanceForDefinition, loadDefinitionForGeneration } from "./checklistInstanceGenerator.job.js"
import { autoSubmitForgottenRuns } from "./checklistAutoSubmit.job.js"

const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000
const today = orgLocalDate(new Date())
const shift = (key: string, days: number) => new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
const localAt = (key: string, hour: number) => new Date(Date.parse(`${key}T${String(hour).padStart(2, "0")}:00:00Z`) - env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)

let app: Application
let adminToken = ""
let workerToken = ""
const storeId = createId()
const departmentId = createId()
const workerId = createId()
const userIds: string[] = []
const definitionIds: string[] = []

const runWith = async (questions: number) => {
    const due = shift(today, 2)
    const res = await request(app).post("/checklist-definitions").set("Authorization", `Bearer ${adminToken}`).send({
        name: `GST filing ${createId().slice(0, 6)}`,
        storeIds: [storeId],
        recurrence: "MONTHLY",
        startDate: shift(due, -40),
        occurrenceDays: [Number(due.slice(8, 10))],
        earlyDays: 5,
        lateDays: 5,
        assigneeIds: [workerId],
        items: Array.from({ length: questions }, (_, i) => ({ label: `Return ${i + 1} filed?`, itemType: "YES_NO" })),
    })
    expect(res.status).toBe(201)
    const definitionId = res.body.data.id as string
    definitionIds.push(definitionId)
    await generateInstanceForDefinition((await loadDefinitionForGeneration(definitionId))!, localAt(shift(due, -5), 10))
    const [run] = await db.select().from(checklistInstances).where(and(eq(checklistInstances.definitionId, definitionId), isNull(checklistInstances.deletedAt)))
    return run!
}

/** Answers the first `count` questions as the worker, then backdates the answers by `hoursAgo`. */
const answer = async (instanceId: string, count: number, hoursAgo: number) => {
    const items = await db.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, instanceId))
    for (const item of items.slice(0, count)) {
        const res = await request(app).patch(`/checklist-instance-items/${item.id}`).set("Authorization", `Bearer ${workerToken}`).send({ isDone: true, booleanAnswer: "YES" })
        expect(res.status).toBe(200)
    }
    await db.update(checklistInstanceItems).set({ completedAt: new Date(Date.now() - hoursAgo * HOUR_MS) })
        .where(inArray(checklistInstanceItems.id, items.slice(0, count).map((i) => i.id)))
}

const statusOf = async (instanceId: string) =>
    (await db.select().from(checklistInstances).where(eq(checklistInstances.id, instanceId)))[0]!

beforeAll(async () => {
    app = await bootApp()
    const tag = createId().slice(0, 8)
    await db.insert(stores).values({ id: storeId, name: `Auto submit store ${tag}` })
    await db.insert(departments).values({ id: departmentId, name: `Accounts ${tag}`, shortName: `Accounts ${tag}`, storeId })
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

describe("checklist auto-submit", () => {
    it("submits a fully answered run two hours after its last answer, as the person who answered", async () => {
        const run = await runWith(2)
        await answer(run.id, 2, 2.5)
        await autoSubmitForgottenRuns()
        expect(await statusOf(run.id)).toMatchObject({ verificationStatus: "PENDING_APPROVAL", submittedBy: workerId })
        const [audit] = await db.select().from(auditLogs).where(and(eq(auditLogs.entityId, run.id), eq(auditLogs.action, "SUBMIT")))
        expect(audit?.after).toMatchObject({ autoSubmitted: true })
    })

    it("leaves a run alone while its last answer is under two hours old", async () => {
        const run = await runWith(1)
        await answer(run.id, 1, 1)
        await autoSubmitForgottenRuns()
        expect((await statusOf(run.id)).verificationStatus).toBe("NOT_SUBMITTED")
    })

    it("waits two hours after the last photo too", async () => {
        const run = await runWith(1)
        await answer(run.id, 1, 3)
        const [item] = await db.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, run.id))
        const photoId = createId()
        await db.insert(checklistInstanceImages).values({ id: photoId, url: "/uploads/none.jpg", sizeBytes: 1, mimeType: "image/jpeg", captureMethod: "LIVE", checklistInstanceItemId: item!.id, uploadedBy: workerId, createdAt: new Date(Date.now() - HOUR_MS) })
        await autoSubmitForgottenRuns()
        expect((await statusOf(run.id)).verificationStatus).toBe("NOT_SUBMITTED")

        await db.update(checklistInstanceImages).set({ createdAt: new Date(Date.now() - 2.5 * HOUR_MS) }).where(eq(checklistInstanceImages.id, photoId))
        await autoSubmitForgottenRuns()
        expect((await statusOf(run.id)).verificationStatus).toBe("PENDING_APPROVAL")
    })

    it("never submits a run with questions still open", async () => {
        const run = await runWith(2)
        await answer(run.id, 1, 3)
        await autoSubmitForgottenRuns()
        expect((await statusOf(run.id)).verificationStatus).toBe("NOT_SUBMITTED")
    })
})
