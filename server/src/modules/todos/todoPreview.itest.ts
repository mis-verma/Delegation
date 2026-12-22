import { afterAll, beforeAll, describe, expect, it } from "vitest"
import request from "supertest"
import type { Application } from "express"
import { eq } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import { db } from "../../config/db.js"
import { notifications } from "../../db/schema/core.js"
import { todos } from "../../db/schema/task.js"
import { bootApp, createTestUsers, PASSWORD, removeTestUsers } from "../../test/integrationHarness.js"

let app: Application
let accounts: Awaited<ReturnType<typeof createTestUsers>>
let adminToken: string
let ownerToken: string
let ownerId: string

const signIn = async (email: string) => {
    const res = await request(app).post("/auth/login").send({ email, password: PASSWORD })
    return res.body.accessToken as string
}

const asSelf = async (path: string) => (await request(app).get(path).set("Authorization", `Bearer ${ownerToken}`).expect(200)).body.data
const asPreview = async (path: string) =>
    (await request(app).get(path).set("Authorization", `Bearer ${adminToken}`).set("X-View-As", ownerId).expect(200)).body.data

const today = encodeURIComponent(new Date().toISOString())

beforeAll(async () => {
    app = await bootApp()
    accounts = await createTestUsers(["ADMIN", "USER"])
    ownerId = accounts[1]!.id
    adminToken = await signIn(accounts[0]!.email)
    ownerToken = await signIn(accounts[1]!.email)
    await db.insert(todos).values({ id: createId(), userId: ownerId, text: "Private errand" })
    await db.insert(notifications).values(["TODO_DUE_SOON", "TODO_OVERDUE", "TASK_ASSIGNED"].map((type) => ({
        id: createId(), recipientId: ownerId, type, title: type, message: `About ${type}`,
    }) as typeof notifications.$inferInsert))
})

afterAll(async () => {
    if (ownerId) {
        await db.delete(todos).where(eq(todos.userId, ownerId))
        await db.delete(notifications).where(eq(notifications.recipientId, ownerId))
    }
    await removeTestUsers((accounts ?? []).map((a) => a.id))
})

describe("an admin previewing someone's account", () => {
    it("gets none of their to-dos, while the person still sees them", async () => {
        expect(await asSelf("/todos")).toHaveLength(1)
        expect(await asPreview("/todos")).toEqual([])
        expect((await asSelf("/todos/summary")).total).toBe(1)
        expect((await asPreview("/todos/summary")).total).toBe(0)
    })

    it("gets no to-do counts or rows on the dashboard", async () => {
        expect((await asSelf(`/dashboard/summaries?today=${today}`)).todos.total).toBe(1)
        expect((await asPreview(`/dashboard/summaries?today=${today}`)).todos.total).toBe(0)
        const kinds = (data: { groups: { kind: string }[] }) => data.groups.map((g) => g.kind)
        expect(kinds(await asSelf(`/dashboard/work-items?today=${today}`))).toContain("todo")
        expect(kinds(await asPreview(`/dashboard/work-items?today=${today}`))).not.toContain("todo")
    })

    it("gets no alerts that quote a to-do, and the unread count matches", async () => {
        const types = (rows: { type: string }[]) => rows.map((r) => r.type).sort()
        expect(types(await asSelf("/notifications"))).toEqual(["TASK_ASSIGNED", "TODO_DUE_SOON", "TODO_OVERDUE"])
        expect(types(await asPreview("/notifications"))).toEqual(["TASK_ASSIGNED"])
        expect((await asSelf("/notifications/unread-count")).unread).toBe(3)
        expect((await asPreview("/notifications/unread-count")).unread).toBe(1)
    })
})
