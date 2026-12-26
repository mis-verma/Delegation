import { afterAll, beforeAll, describe, expect, it } from "vitest"
import request from "supertest"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { and, asc, eq, inArray, isNull } from "drizzle-orm"
import { db } from "../config/db.js"
import { env } from "../config/env.js"
import { auditLogs, departments, notifications, refreshTokens, stores, users, type Role } from "../db/schema/core.js"
import { checklistDefinitions } from "../db/schema/checklistDefinition.js"
import { checklistInstanceItems, checklistInstances } from "../db/schema/checklistInstance.js"
import { hashPassword } from "../utils/password.js"
import { orgLocalDate } from "../modules/checklistInstances/checklistReportRange.js"
import { bootApp, PASSWORD } from "../test/integrationHarness.js"
import { generateInstanceForDefinition, loadDefinitionForGeneration } from "./checklistInstanceGenerator.job.js"

const DAY_MS = 24 * 60 * 60 * 1000
const today = orgLocalDate(new Date())
const shift = (key: string, days: number) => new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
const morningOf = (key: string) => new Date(Date.parse(`${key}T10:00:00Z`) - env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)
const sundayOf = (key: string) => shift(key, (7 - new Date(`${key}T00:00:00Z`).getUTCDay()) % 7)
const lastSunday = shift(sundayOf(today), -7)

type Who = "admin" | "worker" | "other"

let app: Application
const storeId = createId()
const departmentId = createId()
const people: Record<Who, { id: string; role: Role; departmentId?: string }> = {
    admin: { id: createId(), role: "ADMIN" },
    worker: { id: createId(), role: "USER", departmentId },
    other: { id: createId(), role: "USER", departmentId },
}
const tokens = {} as Record<Who, string>
const definitionIds: string[] = []

const call = (who: Who, method: "get" | "post" | "patch" | "put", path: string) => request(app)[method](path).set("Authorization", `Bearer ${tokens[who]}`)

const body = (extra: Record<string, unknown> = {}) => ({
    name: `Housekeeping ${createId().slice(0, 6)}`,
    storeIds: [storeId],
    recurrence: "WEEKLY",
    startDate: shift(today, -60),
    staysOpen: true,
    assigneeIds: [people.worker.id],
    items: [{ label: "Floor clean?", itemType: "YES_NO" }, { label: "Glass clean?", itemType: "YES_NO" }],
    ...extra,
})

const runsOf = (definitionId: string) =>
    db.select().from(checklistInstances).where(and(eq(checklistInstances.definitionId, definitionId), isNull(checklistInstances.deletedAt))).orderBy(asc(checklistInstances.periodKey))
const keysOf = async (definitionId: string) => (await runsOf(definitionId)).map((r) => r.periodKey)
const generateOn = async (definitionId: string, day: string) => generateInstanceForDefinition((await loadDefinitionForGeneration(definitionId))!, morningOf(day))

/** A checklist whose only run so far opened on `day`. */
const startedOn = async (day: string, extra: Record<string, unknown> = {}) => {
    const res = await call("admin", "post", "/checklist-definitions").send(body(extra))
    expect(res.status).toBe(201)
    const definitionId = res.body.data.id as string
    definitionIds.push(definitionId)
    await db.delete(checklistInstances).where(eq(checklistInstances.definitionId, definitionId))
    await generateOn(definitionId, day)
    return definitionId
}

const save = async (definitionId: string, extra: Record<string, unknown>) => {
    const { version, name } = (await call("admin", "get", `/checklist-definitions/${definitionId}`)).body.data
    const res = await call("admin", "put", `/checklist-definitions/${definitionId}`).send(body({ name, version, ...extra }))
    expect(res.status).toBe(200)
}

const itemsOf = (runId: string) => db.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, runId)).orderBy(checklistInstanceItems.order)
const answer = (itemId: string) => call("worker", "patch", `/checklist-instance-items/${itemId}`).send({ isDone: true, booleanAnswer: "YES" })
const complete = async (runId: string) => {
    for (const item of await itemsOf(runId)) expect((await answer(item.id)).status).toBe(200)
    expect((await call("worker", "patch", `/checklist-instances/${runId}/submit`)).status).toBe(200)
}
const view = async (runId: string) => (await call("worker", "get", `/checklist-instances/${runId}`)).body.data
const mine = async () => ((await call("worker", "get", "/checklist-instances/mine?limit=100")).body.data as { id: string }[]).map((r) => r.id)

beforeAll(async () => {
    app = await bootApp()
    const tag = createId().slice(0, 8)
    await db.insert(stores).values({ id: storeId, name: `Open store ${tag}` })
    await db.insert(departments).values({ id: departmentId, name: `Housekeeping ${tag}`, shortName: `Housekeeping ${tag}`, storeId })
    const passwordHash = await hashPassword(PASSWORD)
    for (const [who, person] of Object.entries(people) as [Who, (typeof people)[Who]][]) {
        const email = `${who}.${tag}@itest.local`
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
    await db.delete(departments).where(eq(departments.id, departmentId))
    await db.delete(stores).where(eq(stores.id, storeId))
})

describe("checklists that stay open until they are submitted", () => {
    it("keeps a late week open with no second copy, and opens the next the Monday after it is submitted", async () => {
        const definitionId = await startedOn(shift(lastSunday, -3))
        const [run] = await runsOf(definitionId)
        expect(run).toMatchObject({ periodKey: lastSunday, earlyDays: 6, lateDays: 0, staysOpen: true, isCritical: false })
        const [first] = await itemsOf(run!.id)
        expect((await answer(first!.id)).status).toBe(200)

        await generateOn(definitionId, today)
        expect(await keysOf(definitionId)).toEqual([lastSunday])
        expect(await view(run!.id)).toMatchObject({ isMissed: false, isLate: true, staysOpen: true })
        expect(await mine()).toContain(run!.id)

        await complete(run!.id)
        await generateOn(definitionId, today)
        expect(await keysOf(definitionId)).toEqual([lastSunday])
        await generateOn(definitionId, shift(sundayOf(today), 1))
        expect(await keysOf(definitionId)).toEqual([lastSunday, shift(sundayOf(today), 7)])
    })

    it("opens the next week as usual after an on-time one, and waits while that one is sent back", async () => {
        const definitionId = await startedOn(shift(lastSunday, -3))
        const [run] = await runsOf(definitionId)
        const onTime = { completedFirstAt: morningOf(shift(lastSunday, -1)), submittedAt: morningOf(shift(lastSunday, -1)) }
        await db.update(checklistInstances).set({ ...onTime, verificationStatus: "REJECTED", rejectionCount: 1 }).where(eq(checklistInstances.id, run!.id))
        await generateOn(definitionId, today)
        expect(await keysOf(definitionId)).toEqual([lastSunday])

        await db.update(checklistInstances).set({ submittedAt: new Date(), verificationStatus: "PENDING_APPROVAL" }).where(eq(checklistInstances.id, run!.id))
        await generateOn(definitionId, today)
        expect(await keysOf(definitionId)).toEqual([lastSunday, sundayOf(today)])
    })

    it("runs a monthly one from the 1st to the last day and carries it over", async () => {
        const definitionId = await startedOn("2026-10-14", { recurrence: "MONTHLY", startDate: "2026-09-10" })
        expect((await runsOf(definitionId))[0]).toMatchObject({ periodKey: "2026-10-31", earlyDays: 30 })
        await generateOn(definitionId, "2026-11-02")
        expect(await keysOf(definitionId)).toEqual(["2026-10-31"])
    })

    it("follows edits while it waits, and closes as missed once the switch is off", async () => {
        const definitionId = await startedOn(shift(lastSunday, -3))
        const [run] = await runsOf(definitionId)
        await save(definitionId, { assigneeIds: [people.worker.id, people.other.id], items: [{ label: "Lift clean?", itemType: "YES_NO" }] })
        expect(await keysOf(definitionId)).toEqual([lastSunday])
        expect((await itemsOf(run!.id)).map((i) => i.label)).toEqual(["Lift clean?"])
        expect(await view(run!.id)).toMatchObject({ staysOpen: true, earlyDays: 6 })

        await save(definitionId, { staysOpen: false })
        expect(await view(run!.id)).toMatchObject({ staysOpen: false, isMissed: true })
        const [item] = await itemsOf(run!.id)
        expect((await answer(item!.id)).status).toBe(400)
    })

    it("keeps a started run when it is switched on, instead of adding a second", async () => {
        // Any day but a Sunday, which is already the due day of a week that stays open.
        const due = shift(today, sundayOf(today) === shift(today, 1) ? 2 : 1)
        const definitionId = await startedOn(today, { staysOpen: false, startDate: shift(due, -70), earlyDays: 3 })
        const [run] = await runsOf(definitionId)
        const [first] = await itemsOf(run!.id)
        expect((await answer(first!.id)).status).toBe(200)
        await save(definitionId, { startDate: shift(due, -70) })
        const runs = await runsOf(definitionId)
        expect(runs.map((r) => [r.id, r.staysOpen])).toEqual([[run!.id, true]])
    })

    it("sleeps while the checklist is paused, and has a due day to show in the calendar", async () => {
        const definitionId = await startedOn(shift(lastSunday, -3))
        const [run] = await runsOf(definitionId)
        const week = sundayOf(today)
        const dues = (await call("worker", "get", `/checklist-instances/mine/due-dates?from=${shift(week, -6)}&to=${week}`)).body.data as { definitionId: string; dueOn: string; earlyDays: number }[]
        expect(dues.find((d) => d.definitionId === definitionId)).toMatchObject({ dueOn: week, earlyDays: 6 })
        expect(await mine()).toContain(run!.id)
        expect((await call("admin", "patch", `/checklist-definitions/${definitionId}/active`).send({ isActive: false })).status).toBe(200)
        expect(await mine()).not.toContain(run!.id)
        expect((await call("admin", "patch", `/checklist-definitions/${definitionId}/active`).send({ isActive: true })).status).toBe(200)
        expect(await keysOf(definitionId)).toEqual([lastSunday])
        expect(await mine()).toContain(run!.id)
    })

    it("ignores the switch on a daily checklist", async () => {
        const definitionId = await startedOn(today, { recurrence: "DAILY", activeWeekdays: [0, 1, 2, 3, 4, 5, 6] })
        const [definition] = await db.select().from(checklistDefinitions).where(eq(checklistDefinitions.id, definitionId))
        expect(definition!.staysOpen).toBe(false)
    })
})
