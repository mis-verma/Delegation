import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq, inArray } from "drizzle-orm"
import { db } from "../../config/db.js"
import { auditLogs, departments, stores, users } from "../../db/schema/core.js"
import { assertThrowawayDatabase, createTestUsers, removeTestUsers } from "../../test/integrationHarness.js"
import { resolvePeopleAndDepartment } from "../tasks/ai/providers/task.ai.service.js"
import { userService } from "../users/user.service.js"
import { departmentService } from "./department.service.js"

const tag = createId().slice(0, 8)
const [rohru, solan] = [{ id: createId(), name: `Rohru ${tag}` }, { id: createId(), name: `Solan ${tag}` }]
let adminId = ""
let userIds: string[] = []
const made: string[] = []

const create = async (name: string, storeId?: string, parentId?: string) => {
    const department = await departmentService.create({ name, storeId, parentId }, adminId)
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
    await db.delete(departments).where(inArray(departments.id, [...made].reverse()))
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

    it("keeps a sub-department with its department: same store, same name around it, hidden together", async () => {
        const [sales, repairs] = [await create("Showroom", rohru.id), await create("Repairs", rohru.id)]
        const gold = await create("Gold", solan.id, sales.id)
        expect(gold).toMatchObject({ parentId: sales.id, storeId: rohru.id, shortName: "Gold", name: `Showroom › Gold · ${rohru.name}` })
        await expect(create("gold", undefined, sales.id)).rejects.toThrow("Showroom already has a sub-department called gold")
        await expect(create("Rings", undefined, gold.id)).rejects.toThrow("Gold is a sub-department itself")
        await expect(departmentService.update(sales.id, { parentId: repairs.id }, adminId)).rejects.toThrow("Showroom has sub-departments of its own")
        await expect(departmentService.update(repairs.id, { parentId: repairs.id }, adminId)).rejects.toThrow("inside itself")
        await expect(departmentService.remove(sales.id, adminId)).rejects.toThrow("1 sub-department")

        await departmentService.update(sales.id, { name: "Counter", storeId: solan.id }, adminId)
        expect(await departmentService.getById(gold.id)).toMatchObject({ storeId: solan.id, name: `Counter › Gold · ${solan.name}` })
        await departmentService.renameForStore(solan.id, `Theog ${tag}`)
        expect((await departmentService.getById(gold.id)).name).toBe(`Counter › Gold · Theog ${tag}`)

        await departmentService.update(sales.id, { isActive: false }, adminId)
        expect((await departmentService.getById(gold.id)).isActive).toBe(false)
        await expect(departmentService.update(gold.id, { isActive: true }, adminId)).rejects.toThrow("Counter is inactive")
        const alone = await departmentService.update(gold.id, { parentId: null, isActive: true }, adminId)
        expect(alone).toMatchObject({ parentId: null, storeId: solan.id, isActive: true, name: `Gold · ${solan.name}` })
    })

    it("offers a person the occupations of their sub-department and the department around it", async () => {
        const person = userIds[1]!
        const [front, back] = [await create("Front", rohru.id), await create("Back", rohru.id)]
        const rings = await create("Rings", undefined, front.id)
        await departmentService.update(front.id, { occupations: [{ name: "Cashier" }, { name: "Greeter" }] }, adminId)
        const goldsmith = await departmentService.addOccupation(rings.id, "Goldsmith", adminId)
        expect(await departmentService.addOccupation(rings.id, "goldsmith", adminId)).toEqual(goldsmith)
        const cashier = (await departmentService.getById(front.id)).occupations.find((o) => o.name === "Cashier")!
        const backCashier = await departmentService.addOccupation(back.id, "cashier", adminId)

        await userService.update(person, { departmentId: rings.id, occupationId: cashier.id }, adminId, "ADMIN")
        await expect(userService.update(person, { occupationId: backCashier.id }, adminId, "ADMIN")).rejects.toThrow("isn't in this person's department")

        // The same occupation is waiting in the department they move to; one it does not have is dropped.
        expect((await userService.update(person, { departmentId: back.id }, adminId, "ADMIN")).occupationId).toBe(backCashier.id)
        await userService.update(person, { departmentId: rings.id, occupationId: goldsmith.id }, adminId, "ADMIN")
        await userService.bulkUpdate({ ids: [person], departmentId: front.id }, adminId)
        expect((await userService.getById(person)).occupationId).toBeNull()

        // Renaming keeps the person's occupation, and the list given is the whole list.
        await userService.update(person, { departmentId: rings.id, occupationId: cashier.id }, adminId, "ADMIN")
        const renamed = await departmentService.update(front.id, { occupations: [{ id: cashier.id, name: "Head cashier" }] }, adminId)
        expect(renamed.occupations).toEqual([{ id: cashier.id, name: "Head cashier" }])
        expect((await userService.getById(person)).occupationId).toBe(cashier.id)
        const swapped = await departmentService.update(front.id, { occupations: [{ id: cashier.id, name: "Greeter" }, { name: "Head cashier" }] }, adminId)
        const [greeter, headCashier] = swapped.occupations
        await departmentService.update(front.id, { occupations: [{ id: greeter!.id, name: "Head cashier" }, { id: headCashier!.id, name: "Greeter" }] }, adminId)
        expect((await departmentService.getById(front.id)).occupations.map((o) => o.id)).toEqual([headCashier!.id, greeter!.id])
        await departmentService.update(rings.id, { parentId: null }, adminId)
        expect((await userService.getById(person)).occupationId).toBeNull()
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
