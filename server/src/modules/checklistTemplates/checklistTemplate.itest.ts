import { afterAll, beforeAll, describe, expect, it } from "vitest"
import request from "supertest"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { inArray } from "drizzle-orm"
import { db } from "../../config/db.js"
import { checklistTemplateItems, checklistTemplates } from "../../db/schema/index.js"
import { bootApp, createTestUsers, PASSWORD, removeTestUsers } from "../../test/integrationHarness.js"

type Step = { id: string; label: string; order: number; requiredImageCount: number; maxImageCount: number | null; requiresLivePhoto: boolean; defaultAssigneeId: string | null }
type Template = { id: string; name: string; items: Step[] }

let app: Application
let accounts: Awaited<ReturnType<typeof createTestUsers>>
let admin: string
let pc: string
const run = createId().slice(0, 6)
const made: string[] = []

const signIn = async (email: string) => (await request(app).post("/auth/login").send({ email, password: PASSWORD })).body.accessToken as string
const as = (req: request.Test, token: string) => req.set("Authorization", `Bearer ${token}`)
const create = async (labels: string[]): Promise<Template> => {
    const res = await as(request(app).post("/checklist-templates"), admin)
        .send({ name: `Opening ${run}`, appliesTo: "TASK", items: labels.map((label, order) => ({ label, order })) }).expect(201)
    made.push(res.body.data.id)
    return res.body.data
}
const save = (id: string, body: object, token = admin) => as(request(app).patch(`/checklist-templates/${id}`), token).send(body)
const read = async (id: string) => (await as(request(app).get(`/checklist-templates/${id}`), admin).expect(200)).body.data as Template
const labels = (template: Template) => template.items.map((item) => item.label)
const blank = { requiredImageCount: 0, maxImageCount: null, requiresLivePhoto: false, defaultAssigneeId: null }
const keep = ({ order: _order, ...step }: Step) => ({ id: step.id, label: step.label, ...blank })

beforeAll(async () => {
    app = await bootApp()
    accounts = await createTestUsers(["ADMIN", "PC"])
    admin = await signIn(accounts[0]!.email)
    pc = await signIn(accounts[1]!.email)
})

afterAll(async () => {
    if (made.length) {
        await db.delete(checklistTemplateItems).where(inArray(checklistTemplateItems.templateId, made))
        await db.delete(checklistTemplates).where(inArray(checklistTemplates.id, made))
    }
    await removeTestUsers((accounts ?? []).map((a) => a.id))
})

describe("saving a task template", () => {
    it("renames, reorders, changes, adds and deletes steps in one save", async () => {
        const { id, items: [first, second, third] } = await create(["Shutters", "Lights", "Cash"])
        const res = await save(id, {
            name: `Opening new ${run}`,
            items: [
                { ...keep(third!), requiredImageCount: 2, maxImageCount: 4, requiresLivePhoto: true, defaultAssigneeId: accounts[1]!.id },
                keep(first!),
                { label: "Showcase", ...blank },
            ],
            removedItemIds: [second!.id],
        }).expect(200)
        const saved: Template = res.body.data
        expect(saved.name).toBe(`Opening new ${run}`)
        expect(labels(saved)).toEqual(["Cash", "Shutters", "Showcase"])
        expect(saved.items[0]).toMatchObject({ id: third!.id, requiredImageCount: 2, maxImageCount: 4, requiresLivePhoto: true, defaultAssigneeId: accounts[1]!.id })
    })

    it("leaves the steps alone when only the name is sent, and a step it was not told about", async () => {
        const { id, items: [first] } = await create(["One", "Two"])
        await save(id, { name: `Renamed ${run}` }).expect(200)
        expect(labels(await read(id))).toEqual(["One", "Two"])
        await save(id, { items: [{ ...keep(first!), label: "One again" }] }).expect(200)
        expect(labels(await read(id)).sort()).toEqual(["One again", "Two"])
    })

    it("lets a PC edit but not delete steps", async () => {
        const { id, items: [first, second] } = await create(["Keep", "Also keep"])
        await save(id, { items: [keep(second!), keep(first!)] }, pc).expect(200)
        await save(id, { items: [keep(first!)], removedItemIds: [second!.id] }, pc).expect(403)
        expect(labels(await read(id))).toEqual(["Also keep", "Keep"])
    })

    it("refuses a step of another template and changes nothing", async () => {
        const mine = await create(["Mine"])
        const other = await create(["Theirs"])
        await save(mine.id, { name: "Lost", items: [keep(other.items[0]!)] }).expect(409)
        expect((await read(mine.id)).name).toBe(`Opening ${run}`)
        expect(labels(await read(other.id))).toEqual(["Theirs"])
    })
})
