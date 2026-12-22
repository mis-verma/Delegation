import type { Request, Response } from "express"
import { beforeEach, describe, expect, it, vi } from "vitest"

const service = vi.hoisted(() => ({ listForUser: vi.fn(), summary: vi.fn() }))
vi.mock("./todo.service.js", () => ({ todoService: service }))

import { todoController } from "./todo.controller.js"
import { PRIVATE_TODO_SUMMARY } from "./todoPrivacy.js"

const call = async (handler: typeof todoController.list, viewingAs?: { adminId: string }) => {
    const json = vi.fn()
    handler({ user: { sub: "u1", role: "USER" }, query: {}, viewingAs } as unknown as Request, { json } as unknown as Response, vi.fn())
    await vi.waitFor(() => expect(json).toHaveBeenCalled())
    return json.mock.calls[0]![0].data
}

describe("to-dos are private", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        service.listForUser.mockResolvedValue([{ id: "t1" }])
        service.summary.mockResolvedValue({ ...PRIVATE_TODO_SUMMARY, total: 1 })
    })

    it("gives a person only their own list", async () => {
        expect(await call(todoController.list)).toEqual([{ id: "t1" }])
        expect(service.listForUser).toHaveBeenCalledWith("u1", undefined)
    })

    it("gives an admin previewing that person nothing", async () => {
        expect(await call(todoController.list, { adminId: "a1" })).toEqual([])
        expect(await call(todoController.summary, { adminId: "a1" })).toEqual(PRIVATE_TODO_SUMMARY)
        expect(service.listForUser).not.toHaveBeenCalled()
        expect(service.summary).not.toHaveBeenCalled()
    })
})
