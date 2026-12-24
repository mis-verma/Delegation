import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq, inArray } from "drizzle-orm"
import { db } from "../../config/db.js"
import { auditLogs, departments, stores, users } from "../../db/schema/core.js"
import { checklistDefinitions } from "../../db/schema/checklistDefinition.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { assertThrowawayDatabase, createTestUsers, removeTestUsers } from "../../test/integrationHarness.js"
import { settingsService } from "../settings/settings.service.js"
import { checklistBulkImportService } from "./checklistBulkImport.service.js"
import { checklistDefinitionService } from "./checklistDefinition.service.js"
import { createChecklistDefinitionSchema } from "./checklistDefinition.validation.js"

const storeIds = [createId(), createId()]
const departmentId = createId()
const roster = [{ start: "2031-03-03", end: "2031-03-20", location: "Shimla", venue: undefined, venueClass: undefined }]
let admin: AccessTokenPayload
let userIds: string[] = []
const made: string[] = []

const create = async (name: string, storeId: string, extra: Record<string, unknown> = {}) => {
    const input = createChecklistDefinitionSchema.parse({
        name, storeIds: [storeId], recurrence: "DAILY", startDate: "2031-03-01T00:00:00.000Z", assigneeIds: [], items: [{ label: `${name} question` }], ...extra,
    })
    const definition = await checklistDefinitionService.create(input, admin)
    made.push(definition.id)
    return definition.id
}

beforeAll(async () => {
    assertThrowawayDatabase()
    await settingsService.init()
    const rows = await createTestUsers(["ADMIN", "MANAGER", "USER"])
    userIds = rows.map((r) => r.id)
    admin = { sub: userIds[0]!, role: "ADMIN" }
    await db.insert(stores).values(storeIds.map((id) => ({ id, name: `Share ${id}` })))
    await db.insert(departments).values({ id: departmentId, name: `Share ${departmentId}`, shortName: "Share", storeId: storeIds[1]! })
    await db.update(users).set({ storeId: storeIds[1]!, departmentId }).where(eq(users.id, userIds[2]!))
})

afterAll(async () => {
    await db.delete(auditLogs).where(inArray(auditLogs.entityId, made))
    await db.delete(checklistDefinitions).where(inArray(checklistDefinitions.id, made))
    await removeTestUsers(userIds)
    await db.delete(departments).where(eq(departments.id, departmentId))
    await db.delete(stores).where(inArray(stores.id, storeIds))
})

describe("sharing settings with other checklists", () => {
    it("changes only the picked checklists and only the named settings", async () => {
        const source = await create("Opening", storeIds[0]!, { opensTime: "09:00", cutoffTime: "19:30", lateUntilTime: "20:30", activeWeekdays: [1, 2], reviewerIds: [userIds[1]] })
        const picked = await create("Opening", storeIds[1]!, { opensTime: "08:00", cutoffTime: "12:00", activeWeekdays: [1, 2, 3], assigneeIds: [userIds[2]] })
        const left = await create("Closing", storeIds[1]!, { opensTime: "08:00", cutoffTime: "12:00" })
        const weekly = await create("Weekly", storeIds[1]!, { recurrence: "WEEKLY" })

        const siblings = await checklistDefinitionService.siblingsOf(source)
        expect(siblings.find((s) => s.id === picked)).toMatchObject({ storeIds: [storeIds[1]], departmentIds: [departmentId] })
        expect(siblings.some((s) => s.id === source || s.id === weekly)).toBe(false)

        const result = await checklistDefinitionService.shareSettings(source, { settings: ["times", "reviewers"], definitionIds: [picked, weekly, source] }, admin.sub)
        expect(result).toEqual({ applied: [{ id: picked, name: "Opening" }], failed: [] })
        expect(await checklistDefinitionService.getById(picked)).toMatchObject({
            opensTime: "09:00", cutoffTime: "19:30", lateUntilTime: "20:30", activeWeekdays: [1, 2, 3], reviewerIds: [userIds[1]], assigneeIds: [userIds[2]], version: 2, items: [{ label: "Opening question" }],
        })
        expect(await checklistDefinitionService.getById(left)).toMatchObject({ cutoffTime: "12:00", reviewerIds: [], version: 1 })
    })

    it("keeps a checklist's roster and picked days when people are added from a sheet", async () => {
        const exhibition = await create("Exhibition", storeIds[1]!, { exhibitionRanges: roster })
        const monthly = await create("Monthly", storeIds[1]!, { recurrence: "MONTHLY", occurrenceDays: [10], scoringMode: "POINTS", earlyDays: 2 })
        const rows = [exhibition, monthly].map((checklistDefinitionId) => ({ checklistDefinitionId, storeId: storeIds[1]!, userId: userIds[2]! }))
        expect(await checklistBulkImportService.applyBatch(rows, {}, admin.sub)).toMatchObject({ updatedDefinitions: 2, failed: [] })
        const kept = await checklistDefinitionService.getById(exhibition)
        expect(kept.exhibitionRanges).toMatchObject([{ start: "2031-03-03", end: "2031-03-20", location: "Shimla" }])
        expect(kept.assigneeIds).toEqual([userIds[2]])
        expect(await checklistDefinitionService.getById(monthly)).toMatchObject({ occurrenceDays: [10], earlyDays: 2, scoringMode: "POINTS" })
    })
})
