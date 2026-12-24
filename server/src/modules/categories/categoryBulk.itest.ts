import { afterAll, beforeAll, describe, expect, it } from "vitest"
import request from "supertest"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { inArray } from "drizzle-orm"
import { db } from "../../config/db.js"
import { categories, departments } from "../../db/schema/core.js"
import { bootApp, createTestUsers, PASSWORD, removeTestUsers } from "../../test/integrationHarness.js"

type Sub = { name: string; tatHours: number | null; assigneeId: string | null; sortOrder: number }
type Saved = { id: string; name: string; icon: string | null; isActive: boolean; departmentId: string; priority: string | null; tatHours: number | null; assigneeIds: string[]; subcategories: Sub[] }

let app: Application
let accounts: Awaited<ReturnType<typeof createTestUsers>>
let admin: string
let person: string
const run = createId().slice(0, 6)
const teams = [createId(), createId()] as const
const made: string[] = []

const signIn = async (email: string) => (await request(app).post("/auth/login").send({ email, password: PASSWORD })).body.accessToken as string
const as = (req: request.Test, token: string) => req.set("Authorization", `Bearer ${token}`)
const create = async (name: string, extra: object = {}): Promise<Saved> => {
    const res = await as(request(app).post("/categories"), admin).send({ name: `${name} ${run}`, departmentId: teams[0], ...extra }).expect(201)
    made.push(res.body.data.id)
    return res.body.data
}
const read = async (id: string) => (await as(request(app).get(`/categories/${id}`), admin).expect(200)).body.data as Saved
const bulk = (ids: string[], change: object, token = admin) => as(request(app).patch("/categories/bulk"), token).send({ ids, change })

beforeAll(async () => {
    app = await bootApp()
    accounts = await createTestUsers(["ADMIN", "USER"])
    admin = await signIn(accounts[0]!.email)
    person = await signIn(accounts[1]!.email)
    await db.insert(departments).values(teams.map((id, i) => ({ id, name: `Bulk team ${i} ${run}`, shortName: `B${i}${run}` })))
})

afterAll(async () => {
    if (made.length) await db.delete(categories).where(inArray(categories.id, made))
    await as(request(app).patch("/settings"), admin).send({ categoryDepartmentId: null, categoryPriority: null, categoryTatHours: null })
    await db.delete(departments).where(inArray(departments.id, [...teams]))
    await removeTestUsers((accounts ?? []).map((a) => a.id))
})

describe("creating a category", () => {
    it("saves its icon and its subcategories, with their own values, in one go", async () => {
        const saved = await create("Printer", { icon: "monitor", subcategories: [{ name: "Toner", tatHours: 4, assigneeId: accounts[1]!.id }, { name: "Paper jam" }] })
        expect(saved.icon).toBe("monitor")
        expect(saved.subcategories.map((s) => s.name)).toEqual(["Toner", "Paper jam"])
        expect(saved.subcategories[0]).toMatchObject({ tatHours: 4, assigneeId: accounts[1]!.id })
    })

    it("refuses repeated subcategory names, unknown icons and unknown teams, and saves nothing", async () => {
        const send = (body: object) => as(request(app).post("/categories"), admin).send({ name: `Refused ${run}`, departmentId: teams[0], ...body })
        await send({ subcategories: [{ name: "Same" }, { name: "same" }] }).expect(400)
        await send({ icon: "spaceship" }).expect(400)
        await send({ subcategories: [{ name: "Lost", departmentId: "gone" }] }).expect(400)
        const { body } = await as(request(app).get("/categories"), admin).expect(200)
        expect((body.data as Saved[]).some((c) => c.name === `Refused ${run}`)).toBe(false)
    })

    it("says so when the new name is taken", async () => {
        const first = await create("Taken")
        const second = await create("Free")
        await as(request(app).patch(`/categories/${second.id}`), admin).send({ name: first.name }).expect(409)
    })
})

describe("changing many categories", () => {
    it("changes only what was sent, on every picked category", async () => {
        const [a, b] = [await create("One", { priority: "LOW", tatHours: 8 }), await create("Two", { priority: "HIGH", tatHours: 8 })]
        await bulk([a.id, b.id], { departmentId: teams[1], tatHours: 48, assigneeIds: [accounts[1]!.id] }).expect(200)
        const [after, other] = [await read(a.id), await read(b.id)]
        expect(after).toMatchObject({ name: a.name, departmentId: teams[1], tatHours: 48, priority: "LOW", isActive: true, assigneeIds: [accounts[1]!.id] })
        expect(other).toMatchObject({ departmentId: teams[1], tatHours: 48, priority: "HIGH" })

        await bulk([a.id, b.id], { isActive: false, assigneeIds: [], tatHours: null }).expect(200)
        expect(await read(a.id)).toMatchObject({ isActive: false, assigneeIds: [], tatHours: null, priority: "LOW" })
    })

    it("takes off people of the old team when only the team changes", async () => {
        const saved = await create("Moved", { assigneeIds: [accounts[1]!.id] })
        await bulk([saved.id], { departmentId: teams[1] }).expect(200)
        expect((await read(saved.id)).assigneeIds).toEqual([])
    })

    it("is all or nothing, needs a change, and is only for admins and PCs", async () => {
        const kept = await create("Kept")
        await bulk([kept.id, "missing"], { isActive: false }).expect(404)
        await bulk([kept.id], { departmentId: "gone" }).expect(400)
        await bulk([kept.id], {}).expect(400)
        await bulk([kept.id], { isActive: false }, person).expect(403)
        expect((await read(kept.id)).isActive).toBe(true)
    })
})

describe("defaults for new categories", () => {
    it("are shared by the organization and can be cleared", async () => {
        const save = (body: object) => as(request(app).patch("/settings"), admin).send(body)
        const { body } = await save({ categoryDepartmentId: teams[0], categoryPriority: "MEDIUM", categoryTatHours: 48, categoryHeadWhenBlank: true }).expect(200)
        expect(body.data).toMatchObject({ categoryDepartmentId: teams[0], categoryPriority: "MEDIUM", categoryTatHours: 48, categoryHeadWhenBlank: true })
        await save({ categoryDepartmentId: "gone" }).expect(400)
        expect((await save({ categoryDepartmentId: null }).expect(200)).body.data.categoryDepartmentId).toBeNull()
    })
})
