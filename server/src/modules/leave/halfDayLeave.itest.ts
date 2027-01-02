import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"
import request from "supertest"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { and, eq, inArray } from "drizzle-orm"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { auditLogs, departments, holidays, notifications, personLeaves, refreshTokens, stores, users, type Role } from "../../db/schema/core.js"
import { checklistDefinitionAssignees, checklistDefinitions } from "../../db/schema/checklistDefinition.js"
import { checklistInstanceAssignees, checklistInstances } from "../../db/schema/checklistInstance.js"
import { generateInstanceForDefinition, loadDefinitionForGeneration } from "../../jobs/checklistInstanceGenerator.job.js"
import { bootApp, PASSWORD } from "../../test/integrationHarness.js"
import { hashPassword } from "../../utils/password.js"
import { orgLocalDate } from "../checklistInstances/checklistReportRange.js"
import { notifyChecklistOverdue } from "../notifications/checklistNotifications.js"
import { leaveUserIdsOn } from "./leaveLookup.js"

const DAY_MS = 86_400_000
const shift = (key: string, days: number) => new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
const noonOf = (key: string) => new Date(Date.parse(`${key}T12:00:00Z`) - env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)
/** A working day well ahead, so the scheduled jobs leave it alone. */
const day = (() => {
    const ahead = shift(orgLocalDate(new Date()), 20)
    return new Date(`${ahead}T00:00:00Z`).getUTCDay() === 0 ? shift(ahead, 1) : ahead
})()
const MORNING = { opensTime: "09:30", cutoffTime: "11:00" }
const EVENING = { opensTime: "19:00", cutoffTime: "21:30" }

type Who = "admin" | "pc" | "awayPc" | "head" | "keyHolder" | "colleague" | "shopLead"

let app: Application
const storeId = createId()
const otherStoreId = createId()
const sales = createId()
const people: Record<Who, { id: string; role: Role; departmentId?: string; storeId?: string }> = {
    admin: { id: createId(), role: "ADMIN" },
    pc: { id: createId(), role: "PC", storeId },
    awayPc: { id: createId(), role: "PC", storeId: otherStoreId },
    head: { id: createId(), role: "MANAGER", departmentId: sales, storeId },
    keyHolder: { id: createId(), role: "USER", departmentId: sales, storeId },
    colleague: { id: createId(), role: "USER", departmentId: sales, storeId },
    shopLead: { id: createId(), role: "USER", storeId },
}
const ids = Object.values(people).map((p) => p.id)
const tokens = {} as Record<Who, string>
const definitionIds: string[] = []

const as = (who: Who) => {
    const call = (method: "get" | "post" | "put" | "patch" | "delete", path: string) => request(app)[method](path).set("Authorization", `Bearer ${tokens[who]}`)
    return { get: (path: string) => call("get", path), post: (path: string) => call("post", path), put: (path: string) => call("put", path), patch: (path: string) => call("patch", path), delete: (path: string) => call("delete", path) }
}

const checklist = async (name: string, extra: Record<string, unknown> = {}) => {
    const res = await as("admin").post("/checklist-definitions").send({
        name: `${name} ${createId().slice(0, 6)}`, storeIds: [storeId], recurrence: "DAILY", startDate: shift(day, -60), lateDays: 0,
        assigneeIds: [people.keyHolder.id], items: [{ label: "Done?", itemType: "YES_NO" }], ...extra,
    })
    expect(res.status).toBe(201)
    definitionIds.push(res.body.data.id as string)
    return res.body.data as { id: string; name: string; isVeryCritical: boolean }
}
const generate = async (definitionId: string) => generateInstanceForDefinition((await loadDefinitionForGeneration(definitionId))!, noonOf(day))
const peopleOn = async (definitionId: string) =>
    (await db.select({ id: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees).innerJoin(checklistInstances, eq(checklistInstances.id, checklistInstanceAssignees.instanceId))
        .where(and(eq(checklistInstances.definitionId, definitionId), eq(checklistInstances.periodKey, day)))).map((r) => r.id).sort()
const leave = (who: Who, dayPart?: string, by: Who = "admin") => as(by).post("/leave").send({ userId: people[who].id, startDate: day, endDate: day, dayPart })
const clearDay = async () => {
    await db.delete(personLeaves).where(inArray(personLeaves.userId, ids))
    await db.delete(holidays).where(eq(holidays.date, day))
    if (definitionIds.length) await db.delete(checklistInstances).where(inArray(checklistInstances.definitionId, definitionIds))
}

beforeAll(async () => {
    app = await bootApp()
    const tag = createId().slice(0, 8)
    await db.insert(stores).values([{ id: storeId, name: `Half-day store ${tag}` }, { id: otherStoreId, name: `Other store ${tag}` }])
    await db.insert(departments).values({ id: sales, name: `Sales ${tag}`, shortName: `Sales ${tag}`, storeId })
    const passwordHash = await hashPassword(PASSWORD)
    for (const [who, person] of Object.entries(people) as [Who, (typeof people)[Who]][]) {
        const email = `${who.toLowerCase()}.${tag}@itest.local`
        await db.insert(users).values({ ...person, email, passwordHash, firstName: who, isActive: true, mustChangePassword: false, weekOffDays: [] })
        tokens[who] = (await request(app).post("/auth/login").send({ email, password: PASSWORD })).body.accessToken as string
    }
})
beforeEach(clearDay)

afterAll(async () => {
    await clearDay()
    if (definitionIds.length) await db.delete(checklistDefinitions).where(inArray(checklistDefinitions.id, definitionIds))
    await db.delete(notifications).where(inArray(notifications.recipientId, ids))
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, ids))
    await db.delete(refreshTokens).where(inArray(refreshTokens.userId, ids))
    await db.delete(users).where(inArray(users.id, ids))
    await db.delete(departments).where(eq(departments.id, sales))
    await db.delete(stores).where(inArray(stores.id, [storeId, otherStoreId]))
})

describe("half-day leave", () => {
    it("takes only the checklists of that half, made before or after the leave", async () => {
        const [morning, evening, allDay, later] = [await checklist("Morning", MORNING), await checklist("Evening", EVENING), await checklist("All day", { opensTime: "09:30", cutoffTime: "18:30" }), await checklist("Later", MORNING)]
        for (const { id } of [morning, evening, allDay]) await generate(id)
        const res = await leave("keyHolder", "FIRST_HALF")
        expect(res.body).toMatchObject({ status: "APPROVED", removedRuns: 1 })
        await generate(later.id)
        expect(await peopleOn(morning.id)).toEqual([])
        expect(await peopleOn(later.id)).toEqual([])
        expect(await peopleOn(evening.id)).toEqual([people.keyHolder.id])
        expect(await peopleOn(allDay.id)).toEqual([people.keyHolder.id])
        expect((await leaveUserIdsOn(day, [people.keyHolder.id])).size).toBe(0)
    })

    it("becomes the whole day once the other half is off too", async () => {
        const allDay = await checklist("All day", { opensTime: "09:30", cutoffTime: "18:30" })
        await generate(allDay.id)
        expect((await leave("keyHolder", "FIRST_HALF")).status).toBe(201)
        expect((await leave("keyHolder", "FIRST_HALF")).status).toBe(409)
        expect((await leave("keyHolder")).status).toBe(409)
        expect((await leave("keyHolder", "SECOND_HALF")).body.removedRuns).toBe(1)
        expect(await peopleOn(allDay.id)).toEqual([])
        expect((await leaveUserIdsOn(day, [people.keyHolder.id])).size).toBe(1)
    })

    it("adds up with a half-day holiday", async () => {
        const allDay = await checklist("All day", { opensTime: "09:30", cutoffTime: "18:30" })
        await generate(allDay.id)
        expect((await as("admin").post("/holidays").send({ date: day, name: "Half Diwali", dayPart: "SECOND_HALF" })).status).toBe(201)
        expect(await peopleOn(allDay.id)).toEqual([people.keyHolder.id])
        expect((await leave("keyHolder", "FIRST_HALF")).body.removedRuns).toBe(1)
        await generate(allDay.id)
        expect(await peopleOn(allDay.id)).toEqual([])
    })

    it("is for one date only", async () => {
        const res = await as("admin").post("/leave").send({ userId: people.keyHolder.id, startDate: day, endDate: shift(day, 1), dayPart: "FIRST_HALF" })
        expect(res.status).toBe(400)
    })

    it("says which half in the list, in the request and in the answer", async () => {
        const asked = await leave("keyHolder", "SECOND_HALF", "keyHolder")
        expect(asked.body).toMatchObject({ status: "PENDING", removedRuns: 0 })
        const entry = (await as("head").get("/leave")).body.data.find((e: { id: string }) => e.id === asked.body.data.id)
        expect(entry).toMatchObject({ dayPart: "SECOND_HALF", canDecide: true })
        const messagesTo = async (who: Who) => (await db.select({ message: notifications.message }).from(notifications).where(eq(notifications.recipientId, people[who].id))).map((n) => n.message).join("\n")
        await expect.poll(() => messagesTo("head")).toContain("second half, from 2:00 PM")
        expect((await as("head").post(`/leave/${asked.body.data.id}/approve`).send({})).status).toBe(200)
        await expect.poll(() => messagesTo("keyHolder")).toContain("half-day leave")
    })

    it("warns when nobody else can do a very critical checklist", async () => {
        const shutter = await checklist("Shutter Opening Key", MORNING)
        const preview = async (dayPart: string) => (await as("admin").get(`/leave/preview?userId=${people.keyHolder.id}&startDate=${day}&endDate=${day}&dayPart=${dayPart}`)).body.data.uncovered as string[]
        expect(shutter.isVeryCritical).toBe(true)
        expect(await preview("FIRST_HALF")).toEqual([shutter.name])
        expect(await preview("SECOND_HALF")).toEqual([])
        await db.insert(checklistDefinitionAssignees).values({ definitionId: shutter.id, userId: people.colleague.id })
        expect(await preview("FULL")).toEqual([])
        await leave("colleague")
        expect(await preview("FULL")).toEqual([shutter.name])
    })
})

describe("the manager of a store", () => {
    const setManager = (managerId: string | null, id = storeId) => as("admin").patch(`/stores/${id}`).send({ managerId })
    const rowFor = async (who: Who, id: string) => (await as(who).get("/leave")).body.data.find((e: { id: string }) => e.id === id)

    afterEach(() => setManager(null))

    it("sees, decides and adds leave for everyone at the store, and hears about requests", async () => {
        const { id } = (await leave("keyHolder", "FULL", "keyHolder")).body.data as { id: string }
        expect(await rowFor("shopLead", id)).toBeUndefined()
        expect((await as("shopLead").post(`/leave/${id}/approve`).send({})).status).toBe(403)

        expect((await setManager(people.shopLead.id)).status).toBe(200)
        expect(await rowFor("shopLead", id)).toMatchObject({ canDecide: true, awaitsHod: true })
        expect(await rowFor("colleague", id)).toBeUndefined()
        expect((await as("shopLead").post(`/leave/${id}/approve`).send({})).status).toBe(200)
        expect(await rowFor("shopLead", id)).toMatchObject({ status: "APPROVED", canTakeBack: true })
        expect((await as("shopLead").post(`/leave/${id}/take-back`).send({ note: "Needed at work" })).status).toBe(200)

        expect((await leave("head", "FULL", "shopLead")).body.status).toBe("APPROVED")
        expect((await leave("shopLead", "FULL", "shopLead")).body.status).toBe("PENDING")
        expect((await leave("awayPc", "FULL", "shopLead")).status).toBe(403)

        const asked = (await leave("keyHolder", "FULL", "keyHolder")).body.status
        expect(asked).toBe("PENDING")
        const told = async () => (await db.select({ id: notifications.id }).from(notifications).where(and(eq(notifications.recipientId, people.shopLead.id), eq(notifications.type, "LEAVE_REQUESTED")))).length
        await expect.poll(told).toBeGreaterThan(0)
    })

    it("has no say at another store, and has to be a real person", async () => {
        expect((await setManager(people.shopLead.id, otherStoreId)).status).toBe(200)
        const { id } = (await leave("keyHolder", "FULL", "keyHolder")).body.data as { id: string }
        expect(await rowFor("shopLead", id)).toBeUndefined()
        expect((await as("shopLead").post(`/leave/${id}/decline`).send({})).status).toBe(403)
        expect((await setManager(null, otherStoreId)).status).toBe(200)
        expect((await setManager(createId())).status).toBe(400)
    })
})

describe("leave rejected after it was approved", () => {
    const takeBack = (who: Who, id: string, note?: string) => as(who).post(`/leave/${id}/take-back`).send({ note })

    it("needs a reason, comes from the head, and makes the person expected at work again", async () => {
        const { id } = (await leave("keyHolder")).body.data as { id: string }
        expect((await leaveUserIdsOn(day, [people.keyHolder.id])).size).toBe(1)
        expect((await takeBack("head", id)).status).toBe(400)
        expect((await takeBack("head", id, "  ")).status).toBe(400)
        expect((await takeBack("keyHolder", id, "Mine")).status).toBe(403)
        expect((await takeBack("colleague", id, "Theirs")).status).toBe(403)
        expect((await as("head").get("/leave")).body.data.find((e: { id: string }) => e.id === id)).toMatchObject({ canTakeBack: true, canDecide: false })

        expect((await takeBack("head", id, "The reason was not true")).status).toBe(200)
        expect((await leaveUserIdsOn(day, [people.keyHolder.id])).size).toBe(0)
        const entry = (await as("keyHolder").get("/leave")).body.data.find((e: { id: string }) => e.id === id)
        expect(entry).toMatchObject({ status: "DECLINED", declineNote: "The reason was not true", decidedByName: "head", canTakeBack: false })
        const told = async () => (await db.select({ message: notifications.message }).from(notifications).where(and(eq(notifications.recipientId, people.keyHolder.id), eq(notifications.type, "LEAVE_DECLINED")))).map((n) => n.message).join("\n")
        await expect.poll(told).toContain("The reason was not true")
        expect((await takeBack("head", id, "Again")).status).toBe(409)
        // The days are free again, so they can ask anew.
        expect((await leave("keyHolder", "FULL", "keyHolder")).body.status).toBe("PENDING")
    })

    it("is not for a request that still waits", async () => {
        const { id } = (await leave("keyHolder", "FULL", "keyHolder")).body.data as { id: string }
        expect((await takeBack("head", id, "Too many away")).status).toBe(409)
        expect((await as("head").post(`/leave/${id}/decline`).send({})).status).toBe(200)
    })
})

describe("very critical checklists", () => {
    it("come first in the team list, and alone when asked for", async () => {
        const plain = await checklist("Aaa cashier", MORNING)
        const shutter = await checklist("Zzz shutter", MORNING)
        for (const { id } of [shutter, plain]) await generate(id)
        const list = async (query = "") => (await as("pc").get(`/checklist-instances?storeId=${storeId}&limit=100${query}`)).body.data as { definitionId: string; isVeryCritical: boolean }[]
        const all = await list()
        expect(all.findIndex((r) => !r.isVeryCritical)).toBe(all.filter((r) => r.isVeryCritical).length)
        expect(all.map((r) => r.definitionId)).toEqual(expect.arrayContaining([plain.id, shutter.id]))
        const only = await list("&veryCritical=1")
        expect(only.length).toBeGreaterThan(0)
        expect(only.every((r) => r.isVeryCritical)).toBe(true)

        const { version } = (await as("admin").get(`/checklist-definitions/${shutter.id}`)).body.data
        const off = await as("admin").put(`/checklist-definitions/${shutter.id}`).send({
            name: shutter.name, storeIds: [storeId], recurrence: "DAILY", startDate: shift(day, -60), lateDays: 0, ...MORNING,
            assigneeIds: [people.keyHolder.id], items: [{ label: "Done?", itemType: "YES_NO" }], isVeryCritical: false, version,
        })
        expect(off.body.data.isVeryCritical).toBe(false)
        expect((await list("&veryCritical=1")).some((r) => r.definitionId === shutter.id)).toBe(false)
    })

    it("tell every PC when they are late, not only the PC of that store", async () => {
        const shutter = await checklist("Shutter Closing Key", EVENING)
        await generate(shutter.id)
        const [run] = await db.select().from(checklistInstances).where(eq(checklistInstances.definitionId, shutter.id))
        const reached = async (veryCritical: boolean) => {
            await db.delete(notifications).where(inArray(notifications.recipientId, ids))
            await notifyChecklistOverdue({ _id: run!.id, title: run!.title, storeId: run!.storeId, assigneeIds: [], veryCritical })
            return db.select({ to: notifications.recipientId, title: notifications.title }).from(notifications).where(inArray(notifications.recipientId, [people.pc.id, people.awayPc.id]))
        }
        expect(await reached(true)).toHaveLength(2)
        expect((await reached(true))[0]!.title).toMatch(/^Very critical: Shutter/)
        expect((await reached(false)).map((n) => n.to)).toEqual([people.pc.id])
    })
})
