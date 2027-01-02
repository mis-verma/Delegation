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
import { dayReport, dayReportQuerySchema } from "./checklistDayReport.js"
import { assertCanView, hydrateInstances } from "./checklistInstanceShared.js"

const [storeId, otherStoreId] = [createId(), createId()]
const [sales, accounts] = [createId(), createId()]
const [daily, weekly, audit] = [createId(), createId(), createId()]
const run = { seller: createId(), accountant: createId(), sentBack: createId(), open: createId(), missed: createId(), earlier: createId(), elsewhere: createId(), binned: createId(), week: createId(), early: createId() }
const people: Record<"admin" | "head" | "seller" | "accountant" | "reviewer", AccessTokenPayload> = {} as never
let userIds: string[] = []

type Row = typeof checklistInstances.$inferInsert
const DAY = 86_400_000
const at = (day: string) => new Date(`${day}T00:00:00.000Z`)
const row = (id: string, definitionId: string, day: string, more: Partial<Row> = {}): Row => ({
    id, definitionId, title: "Opening", recurrence: "DAILY", storeId, periodKey: id, scopeKey: id,
    periodStart: at(day), periodEnd: new Date(at(day).getTime() + DAY), verificationStatus: "PENDING_APPROVAL",
    submittedAt: new Date(at(day).getTime() + 5 * 3_600_000), ...more,
})
const read = (who: keyof typeof people, definitionId = daily, days: { from?: string; to?: string } = {}) => dayReport(people[who], definitionId, { storeId, ...days })
const idsOf = async (...args: Parameters<typeof read>) => (await read(...args)).runs.map((r) => r.id).sort()
const ALL_OF_IT = { from: "2031-05-01", to: "2031-05-31" }

beforeAll(async () => {
    assertThrowawayDatabase()
    await settingsService.init()
    const created = await createTestUsers(["ADMIN", "MANAGER", "USER", "SENIOR", "PC"])
    userIds = created.map((u) => u.id)
    const [admin, head, seller, accountant, reviewer] = userIds as [string, string, string, string, string]
    await db.insert(stores).values([storeId, otherStoreId].map((id) => ({ id, name: `Day ${id}` })))
    await db.insert(departments).values([sales, accounts].map((id) => ({ id, name: `Day ${id}`, shortName: id, storeId })))
    for (const [id, departmentId] of [[head, sales], [seller, sales], [accountant, accounts]] as const) await db.update(users).set({ departmentId }).where(eq(users.id, id))
    Object.assign(people, {
        admin: { sub: admin, role: "ADMIN" }, head: { sub: head, role: "MANAGER", departmentId: sales }, seller: { sub: seller, role: "USER", departmentId: sales },
        accountant: { sub: accountant, role: "USER", departmentId: accounts }, reviewer: { sub: reviewer, role: "USER" },
    })
    await db.insert(checklistDefinitions).values([daily, weekly, audit].map((id) => ({ id, name: `Day ${id}`, recurrence: "DAILY" as const, startDate: new Date(), createdBy: admin })))
    await db.insert(checklistInstances).values([
        row(run.seller, daily, "2031-05-10"),
        row(run.accountant, daily, "2031-05-10", { verificationStatus: "APPROVED" }),
        row(run.sentBack, daily, "2031-05-10", { verificationStatus: "REJECTED", submittedAt: null, sentBackAt: new Date() }),
        row(run.open, daily, "2031-05-11", { verificationStatus: "NOT_SUBMITTED", submittedAt: null }),
        row(run.missed, daily, "2031-05-09", { verificationStatus: "REJECTED", submittedAt: null }),
        row(run.earlier, daily, "2031-05-08"),
        row(run.elsewhere, daily, "2031-05-10", { storeId: otherStoreId }),
        row(run.binned, daily, "2031-05-10", { deletedAt: new Date() }),
        row(run.week, weekly, "2031-05-05", { recurrence: "WEEKLY", periodEnd: at("2031-05-12") }),
        row(run.early, audit, "2031-05-20", { scoringMode: "POINTS", verificationStatus: "APPROVED", submittedAt: at("2031-05-18") }),
    ])
    await db.insert(checklistInstanceAssignees).values(Object.values(run).map((instanceId) => ({ instanceId, userId: instanceId === run.accountant ? accountant : seller })))
    await db.insert(checklistInstanceReviewers).values({ instanceId: run.earlier, userId: reviewer })
})

afterAll(async () => {
    for (const id of [daily, weekly, audit]) await db.delete(checklistDefinitions).where(eq(checklistDefinitions.id, id))
    await removeTestUsers(userIds)
    for (const id of [sales, accounts]) await db.delete(departments).where(eq(departments.id, id))
    for (const id of [storeId, otherStoreId]) await db.delete(stores).where(eq(stores.id, id))
})

describe("dayReport", () => {
    it("opens on the latest day with a response and holds everyone's, without what was never sent, was binned or is another store's", async () => {
        const report = await read("admin")
        expect(report).toMatchObject({ from: "2031-05-10", to: "2031-05-10", total: 3, days: [{ day: "2031-05-10", responses: 3 }, { day: "2031-05-08", responses: 1 }] })
        expect(report.runs.map((r) => r.id).sort()).toEqual([run.seller, run.accountant, run.sentBack].sort())
        expect(report.runs.every((r) => r.assigneeNames.length === 1 && r.day === "2031-05-10")).toBe(true)
    })

    it("gives each person only the responses they may open one by one", async () => {
        expect(await idsOf("head", daily, ALL_OF_IT)).toEqual([run.seller, run.sentBack, run.earlier].sort())
        expect(await idsOf("seller", daily, ALL_OF_IT)).toEqual([run.seller, run.sentBack, run.earlier].sort())
        expect(await idsOf("accountant", daily, ALL_OF_IT)).toEqual([run.accountant])
        expect(await idsOf("reviewer", daily, ALL_OF_IT)).toEqual([run.earlier])
        for (const who of Object.keys(people) as (keyof typeof people)[]) {
            const { runs } = await read(who, daily, ALL_OF_IT)
            for (const instance of await hydrateInstances(await db.select().from(checklistInstances).where(eq(checklistInstances.definitionId, daily)))) {
                if (runs.some((r) => r.id === instance.id)) await expect(assertCanView(instance, people[who])).resolves.toBeUndefined()
            }
        }
    })

    it("says nothing, not even the name, to someone with no response to see", async () => {
        expect(await read("accountant", weekly)).toEqual({ checklist: null, days: [], from: null, to: null, total: 0, runs: [] })
    })

    it("finds a weekly checklist on any of its days", async () => {
        expect(await idsOf("admin", weekly, { from: "2031-05-09", to: "2031-05-09" })).toEqual([run.week])
        expect(await idsOf("admin", weekly, { from: "2031-05-12", to: "2031-05-12" })).toEqual([])
    })

    it("files an audit sent in early under the day it was sent", async () => {
        const report = await read("admin", audit)
        expect(report.from).toBe("2031-05-18")
        expect(report.runs.map((r) => r.id)).toEqual([run.early])
    })
})

describe("dayReportQuerySchema", () => {
    it("wants both days or neither, in order", () => {
        const ok = (query: object) => dayReportQuerySchema.safeParse({ storeId, ...query }).success
        expect([ok({}), ok(ALL_OF_IT), ok({ from: "2031-05-01" }), ok({ from: "2031-05-02", to: "2031-05-01" }), ok({ from: "yesterday", to: "today" })]).toEqual([true, true, false, false, false])
    })
})
