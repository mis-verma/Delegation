import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq, inArray } from "drizzle-orm"
import { db } from "../../config/db.js"
import { auditLogs, departments, stores, users } from "../../db/schema/core.js"
import { assertThrowawayDatabase, createTestUsers, removeTestUsers } from "../../test/integrationHarness.js"
import { resolvePeopleAndDepartment } from "../tasks/ai/providers/task.ai.service.js"
import { departmentService } from "./department.service.js"

const tag = createId().slice(0, 8)
const [rohru, solan] = [{ id: createId(), name: `Rohru ${tag}` }, { id: createId(), name: `Solan ${tag}` }]
let adminId = ""
let userIds: string[] = []
const made: string[] = []

const create = async (name: string, storeId?: string) => {
    const department = await departmentService.create({ name, storeId }, adminId)
    made.push(department.id)
    return department
}

beforeAll(async () => {
    assertThrowawayDatabase()
    const rows = await createTestUsers(["ADMIN", "USER", "AGENT"])
    userIds = rows.map((r) => r.id)
    adminId = rows[0]!.id
    await db.insert(stores).values([rohru, solan])
})

afterAll(async () => {
    await removeTestUsers(userIds)
    await db.delete(auditLogs).where(inArray(auditLogs.entityId, made))
    await db.delete(departments).where(inArray(departments.id, made))
    await db.delete(stores).where(inArray(stores.id, [rohru.id, solan.id]))
})

describe("departments inside stores", () => {
    it("lets every store have its own Sales, however the name was typed", async () => {
        const inRohru = await create(`Sales – ${rohru.name}`, rohru.id)
        const inSolan = await create("Sales", solan.id)
        expect(inRohru).toMatchObject({ shortName: "Sales", name: `Sales · ${rohru.name}` })
        expect(inSolan).toMatchObject({ shortName: "Sales", name: `Sales · ${solan.name}` })
        await expect(create("sales", rohru.id)).rejects.toThrow(`${rohru.name} already has a department called sales`)
    })

    it("keeps the full name right when the department moves or its store is renamed", async () => {
        const accounts = await create("Accounts", rohru.id)
        const moved = await departmentService.update(accounts.id, { name: accounts.name, storeId: solan.id }, adminId)
        expect(moved).toMatchObject({ shortName: "Accounts", name: `Accounts · ${solan.name}` })
        await departmentService.renameForStore(solan.id, `Solan New ${tag}`)
        expect((await departmentService.getById(accounts.id)).name).toBe(`Accounts · Solan New ${tag}`)
        const companyWide = await departmentService.update(accounts.id, { name: `Audit ${tag}`, storeId: null }, adminId)
        expect(companyWide).toMatchObject({ shortName: `Audit ${tag}`, name: `Audit ${tag}` })
    })

    it("never picks one of two people with the same name", async () => {
        const [first, second] = [userIds[1]!, userIds[2]!]
        const [inRohru, inSolan] = [made[0]!, made[1]!]
        await db.update(users).set({ firstName: "Asha", lastName: tag, storeId: rohru.id, departmentId: inRohru }).where(eq(users.id, first))
        await db.update(users).set({ firstName: "Asha", lastName: tag, storeId: solan.id, departmentId: inSolan }).where(eq(users.id, second))
        const shared = await resolvePeopleAndDepartment({ person: `Asha ${tag}` })
        expect(shared.person).toMatchObject({ match: null, confidence: "shared" })
        expect(shared.person.among.map((p) => p.id).sort()).toEqual([first, second].sort())
        const placed = await resolvePeopleAndDepartment({ person: `Asha ${tag}`, department: `Sales ${rohru.name}` })
        expect([placed.person.match?.id, placed.department.match?.id]).toEqual([first, inRohru])
    })
})
