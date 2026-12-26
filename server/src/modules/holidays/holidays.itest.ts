import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import request from "supertest"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { and, eq, inArray, sql } from "drizzle-orm"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { auditLogs, departments, extraWorkingDays, holidays, notifications, refreshTokens, stores, users, type Role } from "../../db/schema/core.js"
import { checklistDefinitions } from "../../db/schema/checklistDefinition.js"
import { checklistInstanceAssignees, checklistInstanceItems, checklistInstances } from "../../db/schema/checklistInstance.js"
import { hashPassword } from "../../utils/password.js"
import { orgLocalDate } from "../checklistInstances/checklistReportRange.js"
import { isIdleHolidayRun, loadOffDayRules, notIdleHolidayRunSql } from "../scores/offDayRules.js"
import { bootApp, PASSWORD } from "../../test/integrationHarness.js"
import { generateInstanceForDefinition, loadDefinitionForGeneration } from "../../jobs/checklistInstanceGenerator.job.js"

const DAY_MS = 24 * 60 * 60 * 1000
const today = orgLocalDate(new Date())
const shift = (key: string, days: number) => new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
const noonOf = (key: string) => new Date(Date.parse(`${key}T12:00:00Z`) - env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)

type Who = "admin" | "accountant" | "seller" | "goldSeller"

let app: Application
const storeId = createId()
const accounts = createId()
const sales = createId()
const gold = createId()
const people: Record<Who, { id: string; role: Role; departmentId?: string }> = {
    admin: { id: createId(), role: "ADMIN" },
    accountant: { id: createId(), role: "USER", departmentId: accounts },
    seller: { id: createId(), role: "USER", departmentId: sales },
    goldSeller: { id: createId(), role: "USER", departmentId: gold },
}
const workers = [people.accountant.id, people.seller.id, people.goldSeller.id]
const tokens = {} as Record<Who, string>
const definitionIds: string[] = []
const dates: string[] = []

const as = (who: Who) => {
    const call = (method: "get" | "post" | "patch" | "delete", path: string) => request(app)[method](path).set("Authorization", `Bearer ${tokens[who]}`)
    return { get: (path: string) => call("get", path), post: (path: string) => call("post", path), patch: (path: string) => call("patch", path), delete: (path: string) => call("delete", path) }
}

/** A weekday this far back or ahead, never used by another test here. */
const freshDay = (from: string, step: 1 | -1): string => {
    let day = from
    while (dates.includes(day) || new Date(`${day}T00:00:00Z`).getUTCDay() === 0) day = shift(day, step)
    dates.push(day)
    return day
}

const checklist = async (extra: Record<string, unknown> = {}) => {
    const res = await as("admin").post("/checklist-definitions").send({
        name: `Counter check ${createId().slice(0, 6)}`, storeIds: [storeId], recurrence: "DAILY", startDate: shift(today, -120), lateDays: 0,
        assigneeIds: workers, items: [{ label: "Counter clean?", itemType: "YES_NO" }], ...extra,
    })
    expect(res.status).toBe(201)
    definitionIds.push(res.body.data.id as string)
    return res.body.data.id as string
}
const generate = async (definitionId: string, day: string) => generateInstanceForDefinition((await loadDefinitionForGeneration(definitionId))!, noonOf(day))
const runsOn = (definitionId: string, day: string) =>
    db.select().from(checklistInstances).where(and(eq(checklistInstances.definitionId, definitionId), eq(checklistInstances.periodKey, day)))
const peopleOn = async (definitionId: string, day: string) => {
    const runs = await runsOn(definitionId, day)
    if (!runs.length) return []
    return (await db.select({ id: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees).where(inArray(checklistInstanceAssignees.instanceId, runs.map((r) => r.id)))).map((r) => r.id).sort()
}
const TWO_QUESTIONS = [{ label: "Counter clean?", itemType: "YES_NO" }, { label: "Lights off?", itemType: "YES_NO" }]
const answerOneAs = async (userId: string, runId: string) => {
    const [item] = await db.select({ id: checklistInstanceItems.id }).from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, runId)).limit(1)
    await db.update(checklistInstanceItems).set({ isDone: true, booleanAnswer: "YES", completedBy: userId, completedAt: new Date() }).where(eq(checklistInstanceItems.id, item!.id))
}
const addHoliday = async (date: string, openDepartmentIds?: string[]) => {
    const res = await as("admin").post("/holidays").send({ date, name: "Test holiday", openDepartmentIds })
    expect(res.status).toBe(201)
    return res.body as { data: { id: string; openDepartmentIds: string[] }; removedRuns: number }
}
/** The score rule as SQL and as code must always agree. */
const countsInScores = async (definitionId: string, day: string) => {
    const [run] = await runsOn(definitionId, day)
    const [rows] = await db.execute(sql`SELECT ci.id FROM ${checklistInstances} ci WHERE ci.id = ${run!.id} AND ${notIdleHolidayRunSql("ci")}`) as unknown as [unknown[]]
    const assignees = await db.select({ id: users.id, departmentId: users.departmentId, storeId: users.storeId }).from(checklistInstanceAssignees)
        .innerJoin(users, eq(users.id, checklistInstanceAssignees.userId)).where(eq(checklistInstanceAssignees.instanceId, run!.id))
    const idle = isIdleHolidayRun(await loadOffDayRules(day, day), { date: day, recurrence: run!.recurrence, complete: false, storeId }, assignees)
    expect(rows.length > 0).toBe(!idle)
    return !idle
}

beforeAll(async () => {
    app = await bootApp()
    const tag = createId().slice(0, 8)
    await db.insert(stores).values({ id: storeId, name: `Holiday store ${tag}` })
    await db.insert(departments).values([
        { id: accounts, name: `Accounts ${tag}`, shortName: `Accounts ${tag}`, storeId },
        { id: sales, name: `Sales ${tag}`, shortName: `Sales ${tag}`, storeId },
    ])
    await db.insert(departments).values({ id: gold, name: `Gold ${tag}`, shortName: `Gold ${tag}`, storeId, parentId: sales })
    const passwordHash = await hashPassword(PASSWORD)
    for (const [who, person] of Object.entries(people) as [Who, (typeof people)[Who]][]) {
        const email = `${who.toLowerCase()}.${tag}@itest.local`
        await db.insert(users).values({ ...person, email, passwordHash, firstName: who, isActive: true, mustChangePassword: false, storeId })
        tokens[who] = (await request(app).post("/auth/login").send({ email, password: PASSWORD })).body.accessToken as string
    }
})

const clearDays = async () => {
    if (dates.length) await Promise.all([db.delete(holidays).where(inArray(holidays.date, dates)), db.delete(extraWorkingDays).where(inArray(extraWorkingDays.date, dates))])
}
beforeEach(clearDays)

afterAll(async () => {
    const ids = Object.values(people).map((p) => p.id)
    await clearDays()
    if (definitionIds.length) await db.delete(checklistDefinitions).where(inArray(checklistDefinitions.id, definitionIds))
    await db.delete(notifications).where(inArray(notifications.recipientId, ids))
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, ids))
    await db.delete(refreshTokens).where(inArray(refreshTokens.userId, ids))
    await db.delete(users).where(inArray(users.id, ids))
    await db.delete(departments).where(eq(departments.id, gold))
    await db.delete(departments).where(inArray(departments.id, [accounts, sales]))
    await db.delete(stores).where(eq(stores.id, storeId))
})

describe("holidays where some departments still work", () => {
    it("stops every checklist when nobody is picked", async () => {
        const day = freshDay(shift(today, -30), 1)
        const each = await checklist({ responseMode: "PER_USER" })
        expect((await addHoliday(day)).data.openDepartmentIds).toEqual([])
        await generate(each, day)
        expect(await peopleOn(each, day)).toEqual([])
    })

    it("keeps the picked department and its sub-departments running, and nobody else", async () => {
        const day = freshDay(shift(today, -30), 1)
        const each = await checklist({ responseMode: "PER_USER" })
        const shared = await checklist()
        const accountsOnly = await checklist({ assigneeIds: [people.accountant.id] })
        await addHoliday(day, [sales])
        for (const id of [each, shared, accountsOnly]) await generate(id, day)
        const working = [people.seller.id, people.goldSeller.id].sort()
        expect(await peopleOn(each, day)).toEqual(working)
        expect(await peopleOn(shared, day)).toEqual(working)
        expect(await peopleOn(accountsOnly, day)).toEqual([])
        expect(await countsInScores(shared, day)).toBe(true)
    })

    it("clears only the runs of people who are off when a past day is made a holiday", async () => {
        const day = freshDay(shift(today, -30), 1)
        const each = await checklist({ responseMode: "PER_USER" })
        const shared = await checklist()
        for (const id of [each, shared]) await generate(id, day)
        const preview = await as("admin").get(`/holidays/preview?date=${day}&open=${sales}`)
        expect(preview.body.data).toEqual({ untouchedRuns: 1, startedRuns: 0 })
        expect((await as("admin").get(`/holidays/preview?date=${day}`)).body.data.untouchedRuns).toBe(4)

        expect((await addHoliday(day, [sales])).removedRuns).toBe(1)
        const working = [people.seller.id, people.goldSeller.id].sort()
        expect(await peopleOn(each, day)).toEqual(working)
        expect(await peopleOn(shared, day)).toEqual(working)
    })

    it("never leaves a checklist a working colleague started as missed for the people who are off", async () => {
        const day = freshDay(shift(today, -30), 1)
        const shared = await checklist({ items: TWO_QUESTIONS })
        await generate(shared, day)
        const [run] = await runsOn(shared, day)
        await answerOneAs(people.seller.id, run!.id)
        const checklistDue = async (who: Who) => {
            const res = await as(who).get(`/scores?scope=person&from=${day}&to=${day}`)
            expect(res.status).toBe(200)
            return res.body.data.checklist.due as number
        }
        await addHoliday(day, [sales])
        expect(await peopleOn(shared, day)).toEqual([people.seller.id, people.goldSeller.id].sort())
        expect(await checklistDue("accountant")).toBe(0)
        expect(await checklistDue("seller")).toBe(1)
    })

    it("keeps someone who is off on a checklist they answered themselves", async () => {
        const day = freshDay(shift(today, -30), 1)
        const shared = await checklist({ items: TWO_QUESTIONS })
        await generate(shared, day)
        const [run] = await runsOn(shared, day)
        await answerOneAs(people.accountant.id, run!.id)
        await addHoliday(day, [sales])
        expect(await peopleOn(shared, day)).toEqual([...workers].sort())
    })

    it("lets the choice be changed later, and scores follow it", async () => {
        const day = freshDay(shift(today, -30), 1)
        const each = await checklist({ assigneeIds: [people.goldSeller.id] })
        await generate(each, day)
        const { data } = await addHoliday(day, [sales])
        expect(await countsInScores(each, day)).toBe(true)

        const forbidden = await as("seller").patch(`/holidays/${data.id}`).send({ name: "Mine", openDepartmentIds: [] })
        expect(forbidden.status).toBe(403)
        const unknown = await as("admin").patch(`/holidays/${data.id}`).send({ name: "Diwali", openDepartmentIds: [createId()] })
        expect(unknown.status).toBe(400)

        const renamed = await as("admin").patch(`/holidays/${data.id}`).send({ name: "Diwali", openDepartmentIds: [sales] })
        expect(renamed.body).toMatchObject({ data: { name: "Diwali", openDepartmentIds: [sales] }, removedRuns: 0 })
        const closed = await as("admin").patch(`/holidays/${data.id}`).send({ name: "Diwali", openDepartmentIds: [] })
        expect(closed.body.removedRuns).toBe(1)
        expect(await peopleOn(each, day)).toEqual([])
    })

    it("remakes today's shared run for exactly the people who work", async () => {
        dates.push(today)
        const shared = await checklist({ activeWeekdays: [0, 1, 2, 3, 4, 5, 6] })
        await db.update(users).set({ weekOffDays: [] }).where(inArray(users.id, workers))
        await generate(shared, today)
        expect(await peopleOn(shared, today)).toEqual([...workers].sort())
        const { data } = await addHoliday(today, [sales])
        await expect.poll(() => peopleOn(shared, today), { timeout: 15_000 }).toEqual([people.seller.id, people.goldSeller.id].sort())
        await as("admin").patch(`/holidays/${data.id}`).send({ name: "Diwali", openDepartmentIds: [sales, accounts] })
        await expect.poll(() => peopleOn(shared, today), { timeout: 15_000 }).toEqual([...workers].sort())
    })

    it("counts an extra working day for a department in its sub-departments too", async () => {
        const day = freshDay(shift(today, -30), 1)
        const each = await checklist({ responseMode: "PER_USER" })
        await addHoliday(day)
        await db.insert(extraWorkingDays).values({ date: day, reason: "Stock count", scope: "DEPARTMENT", targetIds: [sales], createdBy: people.admin.id })
        await generate(each, day)
        expect(await peopleOn(each, day)).toEqual([people.seller.id, people.goldSeller.id].sort())
        expect(await countsInScores(each, day)).toBe(true)
    })
})
