import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq } from "drizzle-orm"
import { db } from "../../config/db.js"
import { departments, stores, users } from "../../db/schema/core.js"
import { checklistDefinitions } from "../../db/schema/checklistDefinition.js"
import { checklistInstanceAssignees, checklistInstanceReviewers, checklistInstances } from "../../db/schema/checklistInstance.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { assertThrowawayDatabase, createTestUsers, removeTestUsers } from "../../test/integrationHarness.js"
import { settingsService } from "../settings/settings.service.js"
import { approvalBoard, approvalResponses } from "./checklistApprovalBoard.js"
import { addDays, orgLocalDate } from "./checklistReportRange.js"

const storeId = createId()
const [sales, accounts] = [createId(), createId()]
const definitionId = createId()
const today = orgLocalDate(Date.now())
const run = { waiting: createId(), oldWaiting: createId(), approved: createId(), sentBack: createId(), old: createId(), open: createId(), accounts: createId(), withPc: createId() }
let admin: AccessTokenPayload
let head: AccessTokenPayload
let person: AccessTokenPayload
let userIds: string[] = []

type Status = "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "NOT_SUBMITTED"

const row = (id: string, daysAgo: number, verificationStatus: Status, approvalStage: "HOD" | "PC" | null = null) => {
    const start = new Date(`${addDays(today, -daysAgo)}T00:00:00.000Z`)
    return {
        id, definitionId, title: "Shutter opening", recurrence: "DAILY" as const, storeId, periodKey: id, scopeKey: id,
        periodStart: start, periodEnd: new Date(start.getTime() + 86_400_000), verificationStatus, approvalStage,
        submittedAt: verificationStatus === "NOT_SUBMITTED" ? null : new Date(start.getTime() + 3_600_000),
    }
}
const mineOf = async (user: AccessTokenPayload, days = 30) => (await approvalBoard(user, { days })).filter((entry) => entry.definitionId === definitionId)

beforeAll(async () => {
    assertThrowawayDatabase()
    await settingsService.init()
    const created = await createTestUsers(["ADMIN", "MANAGER", "USER", "SENIOR"])
    const [adminRow, headRow, seller, accountant] = created
    userIds = created.map((u) => u.id)
    await db.insert(stores).values({ id: storeId, name: `Board ${storeId}` })
    await db.insert(departments).values([sales, accounts].map((id) => ({ id, name: `Board ${id}`, shortName: id, storeId })))
    for (const [id, departmentId] of [[headRow!.id, sales], [seller!.id, sales], [accountant!.id, accounts]] as const) await db.update(users).set({ departmentId }).where(eq(users.id, id))
    admin = { sub: adminRow!.id, role: "ADMIN" }
    head = { sub: headRow!.id, role: "MANAGER", departmentId: sales }
    person = { sub: seller!.id, role: "USER", departmentId: sales }

    await db.insert(checklistDefinitions).values({ id: definitionId, name: "Shutter opening", recurrence: "DAILY", startDate: new Date(), createdBy: admin.sub })
    await db.insert(checklistInstances).values([
        row(run.waiting, 0, "PENDING_APPROVAL", "HOD"),
        row(run.withPc, 1, "PENDING_APPROVAL", "PC"),
        row(run.approved, 2, "APPROVED"),
        row(run.sentBack, 3, "REJECTED"),
        row(run.accounts, 4, "APPROVED"),
        row(run.open, 5, "NOT_SUBMITTED"),
        row(run.old, 60, "APPROVED"),
        row(run.oldWaiting, 70, "PENDING_APPROVAL", "HOD"),
    ])
    await db.insert(checklistInstanceAssignees).values(Object.values(run).map((instanceId) => ({ instanceId, userId: instanceId === run.accounts ? accountant!.id : seller!.id })))
    await db.insert(checklistInstanceReviewers).values({ instanceId: run.waiting, userId: head.sub })
})

afterAll(async () => {
    await db.delete(checklistDefinitions).where(eq(checklistDefinitions.id, definitionId))
    await removeTestUsers(userIds)
    for (const id of [sales, accounts]) await db.delete(departments).where(eq(departments.id, id))
    await db.delete(stores).where(eq(stores.id, storeId))
})

describe("approval board", () => {
    it("counts what came in over the days asked for, and every run still waiting", async () => {
        expect(await mineOf(admin)).toMatchObject([{ name: "Shutter opening", storeId, total: 6, pending: 3, approved: 2, sentBack: 1 }])
        expect((await mineOf(admin))[0]?.latestDay).toEqual(new Date(`${today}T00:00:00.000Z`))
        expect(await mineOf(admin, 90)).toMatchObject([{ total: 7, pending: 3, approved: 3, sentBack: 1 }])
    })

    it("shows a department head only their own people's runs, and calls only their own turn pending", async () => {
        expect(await mineOf(head)).toMatchObject([{ total: 5, pending: 2, approved: 1, sentBack: 1 }])
    })

    it("shows nothing to someone who approves nothing", async () => {
        expect(await mineOf(person)).toEqual([])
        const { data, meta } = await approvalResponses(person, definitionId, { storeId, days: 30 })
        expect(data).toEqual([])
        expect(meta.checklist).toBeNull()
    })
})

describe("approval responses", () => {
    it("lists one checklist latest date first and says which ones this person can decide", async () => {
        const { data, meta } = await approvalResponses(head, definitionId, { storeId, days: 30 })
        expect(data.map((r) => [r.id, r.canDecide])).toEqual([[run.waiting, true], [run.withPc, false], [run.approved, false], [run.sentBack, false], [run.oldWaiting, true]])
        expect(meta).toMatchObject({ total: 5, hasNext: false, checklist: { name: "Shutter opening" }, counts: { total: 5, pending: 2, approved: 1, sentBack: 1 } })
    })

    it("narrows the list to one status and keeps the counts of all", async () => {
        const approved = await approvalResponses(admin, definitionId, { storeId, days: 30, status: "approved" })
        expect(approved.data.map((r) => r.id)).toEqual([run.approved, run.accounts])
        expect(approved.meta).toMatchObject({ total: 2, counts: { total: 6, pending: 3, approved: 2, sentBack: 1 } })
        const first = await approvalResponses(admin, definitionId, { storeId, days: 30, status: "pending", page: 1, limit: 2 })
        expect(first.data.map((r) => r.id)).toEqual([run.waiting, run.withPc])
        expect(first.meta.hasNext).toBe(true)
    })
})
