import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq, inArray } from "drizzle-orm"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { auditLogs, departments, stores, users } from "../../db/schema/core.js"
import { checklistDefinitions } from "../../db/schema/checklistDefinition.js"
import { checklistInstanceReviewers, checklistInstances } from "../../db/schema/checklistInstance.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { assertThrowawayDatabase, createTestUsers, removeTestUsers } from "../../test/integrationHarness.js"
import { settingsService } from "../settings/settings.service.js"
import { updateSettingsSchema } from "../settings/settings.validation.js"
import { alarmClock } from "./checklistAlarm.js"
import { decisions } from "./checklistInstanceQueries.js"

const storeId = createId()
const departmentId = createId()
const definitionId = createId()
const [reviewedRun, otherRun] = [createId(), createId()]
let admin: AccessTokenPayload
let head: AccessTokenPayload
let userIds: string[] = []

const localAt = (day: string, hour: number) => new Date(Date.parse(`${day}T${String(hour).padStart(2, "0")}:00:00Z`) - env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)
const decide = (entityId: string, action: string, at: Date) => ({ entityType: "ChecklistInstance", entityId, action, actorId: admin.sub, createdAt: at })
const week = { from: "2031-03-03", to: "2031-03-09" }

beforeAll(async () => {
    assertThrowawayDatabase()
    await settingsService.init()
    const [adminRow, headRow] = await createTestUsers(["ADMIN", "MANAGER"])
    userIds = [adminRow!.id, headRow!.id]
    await db.insert(stores).values({ id: storeId, name: `Decisions ${storeId}` })
    await db.insert(departments).values({ id: departmentId, name: `Decisions ${departmentId}`, shortName: `Decisions ${departmentId}`, storeId })
    await db.update(users).set({ departmentId }).where(eq(users.id, headRow!.id))
    admin = { sub: adminRow!.id, role: "ADMIN" }
    head = { sub: headRow!.id, role: "MANAGER", departmentId }

    await db.insert(checklistDefinitions).values({ id: definitionId, name: "Opening", recurrence: "DAILY", startDate: localAt("2031-03-01", 0), createdBy: admin.sub })
    await db.insert(checklistInstances).values([reviewedRun, otherRun].map((id) => ({
        id, definitionId, title: "Opening", recurrence: "DAILY" as const, storeId, periodKey: id, scopeKey: id,
        periodStart: new Date("2031-03-04T00:00:00Z"), periodEnd: new Date("2031-03-05T00:00:00Z"), verificationStatus: "APPROVED" as const,
    })))
    await db.insert(checklistInstanceReviewers).values({ instanceId: reviewedRun, userId: head.sub })
    await db.insert(auditLogs).values([
        decide(reviewedRun, "SUBMIT", localAt("2031-03-04", 9)),
        decide(reviewedRun, "SEND_BACK", localAt("2031-03-04", 10)),
        decide(reviewedRun, "APPROVE", localAt("2031-03-09", 23)),
        decide(otherRun, "APPROVE", localAt("2031-03-05", 10)),
        decide(otherRun, "APPROVE", localAt("2031-03-12", 10)),
    ])
})

afterAll(async () => {
    await db.delete(auditLogs).where(inArray(auditLogs.entityId, [reviewedRun, otherRun]))
    await db.delete(checklistDefinitions).where(eq(checklistDefinitions.id, definitionId))
    await removeTestUsers(userIds)
    await db.delete(departments).where(eq(departments.id, departmentId))
    await db.delete(stores).where(eq(stores.id, storeId))
})

describe("approval history", () => {
    it("lists a past week newest first, with totals and without submissions", async () => {
        const { data, meta } = await decisions(admin, week)
        expect(data.map((d) => [d.instanceId, d.action])).toEqual([[reviewedRun, "APPROVE"], [otherRun, "APPROVE"], [reviewedRun, "SEND_BACK"]])
        expect(meta).toMatchObject({ total: 3, approved: 2, sentBack: 1, hasNext: false })
    })

    it("counts each local day, newest first", async () => {
        const { meta } = await decisions(admin, { ...week, limit: 1 })
        expect(meta.days).toEqual([
            { day: "2031-03-09", approved: 1, sentBack: 0 },
            { day: "2031-03-05", approved: 1, sentBack: 0 },
            { day: "2031-03-04", approved: 0, sentBack: 1 },
        ])
    })

    it("marks a decision replaced even when the newer one is in a later week", async () => {
        const { data } = await decisions(admin, week)
        expect(data.map((d) => d.isLatest)).toEqual([true, false, false])
        expect(data.every((d) => d.isApprovedNow)).toBe(true)
    })

    it("pages without losing the totals", async () => {
        const { data, meta } = await decisions(admin, { ...week, page: 2, limit: 2 })
        expect(data).toHaveLength(1)
        expect(meta).toMatchObject({ total: 3, approved: 2, hasNext: false })
    })

    it("narrows to one result and keeps both counts", async () => {
        const sentBack = await decisions(admin, { ...week, result: "sent_back" })
        expect(sentBack.data.map((d) => d.action)).toEqual(["SEND_BACK"])
        expect(sentBack.meta).toMatchObject({ total: 1, approved: 2, sentBack: 1, hasNext: false })
        const approved = await decisions(admin, { ...week, result: "approved" })
        expect(approved.data.map((d) => d.action)).toEqual(["APPROVE", "APPROVE"])
        expect(approved.meta).toMatchObject({ total: 2, approved: 2, sentBack: 1 })
    })

    it("shows a department head only the checklists they review", async () => {
        const { data, meta } = await decisions(head, week)
        expect(new Set(data.map((d) => d.instanceId))).toEqual(new Set([reviewedRun]))
        expect(meta).toMatchObject({ total: 2, approved: 1, sentBack: 1 })
    })
})

describe("alarm times setting", () => {
    it("starts at 11 AM and 4 PM and follows what an admin saves", async () => {
        expect(alarmClock().times).toEqual(["11:00", "16:00"])
        await settingsService.update(updateSettingsSchema.parse({ checklistAlarmTimes: ["17:30", "09:00"] }), admin.sub)
        expect(alarmClock().times).toEqual(["09:00", "17:30"])
        await settingsService.update({ checklistAlarmTimes: ["11:00", "16:00"] }, admin.sub)
    })
})
