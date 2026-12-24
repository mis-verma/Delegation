import { afterAll, beforeAll, describe, expect, it } from "vitest"
import request from "supertest"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { inArray } from "drizzle-orm"
import { db } from "../../config/db.js"
import { tags, taskTags, tasks, todos } from "../../db/schema/task.js"
import { bootApp, createTestUsers, PASSWORD, removeTestUsers } from "../../test/integrationHarness.js"

type Label = { id: string; name: string; icon: string | null; todos?: number }

let app: Application
let accounts: Awaited<ReturnType<typeof createTestUsers>>
let admin: string
let person: string
const labelIds: string[] = []
const run = createId().slice(0, 6)

const signIn = async (email: string) => (await request(app).post("/auth/login").send({ email, password: PASSWORD })).body.accessToken as string
const as = (req: request.Test, token: string) => req.set("Authorization", `Bearer ${token}`)

const newLabel = async (name: string, icon?: string): Promise<Label> => {
    const res = await as(request(app).post("/tags"), admin).send({ name: `${name} ${run}`, color: "teal", ...(icon ? { icon } : {}) }).expect(201)
    labelIds.push(res.body.data.id)
    return res.body.data
}

const newTodo = async (tagIds: string[], token = person) =>
    (await as(request(app).post("/todos"), token).send({ text: "Labelled", tagIds }).expect(201)).body.data as { id: string; tags: Label[] }

const myTodo = async (id: string) =>
    ((await as(request(app).get("/todos"), person).expect(200)).body.data as { id: string; tags: Label[] }[]).find((todo) => todo.id === id)

beforeAll(async () => {
    app = await bootApp()
    accounts = await createTestUsers(["ADMIN", "USER"])
    admin = await signIn(accounts[0]!.email)
    person = await signIn(accounts[1]!.email)
})

afterAll(async () => {
    const ids = (accounts ?? []).map((a) => a.id)
    if (ids.length) {
        await db.delete(todos).where(inArray(todos.userId, ids))
        await db.delete(tasks).where(inArray(tasks.userId, ids))
    }
    if (labelIds.length) await db.delete(tags).where(inArray(tags.id, labelIds))
    await removeTestUsers(ids)
})

describe("label icons", () => {
    it("saves an icon, changes it, clears it and refuses an unknown one", async () => {
        const label = await newLabel("Repair", "wrench")
        expect(label.icon).toBe("wrench")
        const change = (icon: string | null) => as(request(app).patch(`/tags/${label.id}`), admin).send({ icon })
        expect((await change("camera")).body.data.icon).toBe("camera")
        expect((await change(null)).body.data.icon).toBeNull()
        expect((await change("no-such-icon")).status).toBe(400)
    })

    it("is only changed by an Admin or PC", async () => {
        const label = await newLabel("Locked", "lock")
        expect((await as(request(app).patch(`/tags/${label.id}`), person).send({ icon: "star" })).status).toBe(403)
    })
})

describe("labels on to-dos", () => {
    it("come back with their icon, and an edit replaces them", async () => {
        const [first, second] = [await newLabel("Bank", "rupee"), await newLabel("Call", "phone")]
        const todo = await newTodo([first.id, first.id])
        expect(todo.tags).toMatchObject([{ id: first.id, icon: "rupee" }])
        await as(request(app).patch(`/todos/${todo.id}`), person).send({ tagIds: [second.id] }).expect(200)
        expect((await myTodo(todo.id))?.tags.map((tag) => tag.id)).toEqual([second.id])
        await as(request(app).patch(`/todos/${todo.id}`), person).send({ completed: true }).expect(200)
        expect((await myTodo(todo.id))?.tags).toHaveLength(1)
        await as(request(app).patch(`/todos/${todo.id}`), person).send({ tagIds: [] }).expect(200)
        expect((await myTodo(todo.id))?.tags).toEqual([])
    })

    it("leave out a label that no longer exists", async () => {
        expect((await newTodo([createId()])).tags).toEqual([])
    })

    it("come back when a cleared to-do is restored", async () => {
        const label = await newLabel("Restore")
        await as(request(app).post("/todos/restore"), person).send({ todos: [{ text: `Back ${run}`, tagIds: [label.id] }] }).expect(201)
        const list = (await as(request(app).get("/todos"), person)).body.data as { text: string; tags: Label[] }[]
        expect(list.find((todo) => todo.text === `Back ${run}`)?.tags.map((tag) => tag.id)).toEqual([label.id])
    })

    it("count as use, so the label is not offered for deleting", async () => {
        const label = await newLabel("Errand")
        await newTodo([label.id])
        const report = (await as(request(app).get("/tags/cleanup"), admin).expect(200)).body.data as { tags: Label[]; unused: Label[] }
        expect(report.tags.find((tag) => tag.id === label.id)?.todos).toBe(1)
        expect(report.unused.some((tag) => tag.id === label.id)).toBe(false)
        const res = await as(request(app).post("/tags/bulk-delete"), admin).send({ ids: [label.id] }).expect(200)
        expect(res.body.data).toMatchObject({ deleted: 0, keptIds: [label.id] })
    })
})

describe("merging labels", () => {
    it("moves to-dos and delegations, even when one carries several of the spellings", async () => {
        const [keep, one, two] = [await newLabel("Main"), await newLabel("Mian"), await newLabel("Maine")]
        const both = await newTodo([one.id, two.id])
        const already = await newTodo([keep.id, one.id])
        const taskId = createId()
        await db.insert(tasks).values({ id: taskId, title: "Merge check", userId: accounts[0]!.id })
        await db.insert(taskTags).values([one, two].map((tag) => ({ taskId, tagId: tag.id })))

        const res = await as(request(app).post("/tags/merge"), admin).send({ fromIds: [one.id, two.id], intoId: keep.id })
        expect(res.status).toBe(200)
        expect(res.body.data).toMatchObject({ merged: 2, movedTasks: 1 })
        for (const id of [both.id, already.id]) expect((await myTodo(id))?.tags.map((tag) => tag.id)).toEqual([keep.id])
        const left = await db.select({ tagId: taskTags.tagId }).from(taskTags).where(inArray(taskTags.taskId, [taskId]))
        expect(left).toEqual([{ tagId: keep.id }])
    })
})
