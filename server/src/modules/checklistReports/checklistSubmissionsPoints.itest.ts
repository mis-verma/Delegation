import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq } from "drizzle-orm"
import { db } from "../../config/db.js"
import { stores } from "../../db/schema/core.js"
import { checklistDefinitions } from "../../db/schema/checklistDefinition.js"
import { checklistInstanceItems, checklistInstances } from "../../db/schema/checklistInstance.js"
import { assertThrowawayDatabase, createTestUsers, removeTestUsers } from "../../test/integrationHarness.js"
import { settingsService } from "../settings/settings.service.js"
import { checklistSubmissionsService } from "./checklistSubmissions.service.js"
import { checklistSubmissionsQuerySchema } from "./checklistReport.validation.js"

const storeId = createId()
const auditDef = createId()
const dailyDef = createId()
const auditRun = createId()
const dailyRun = createId()
let userIds: string[] = []

const run = (id: string, definitionId: string, scoringMode: "RULE" | "POINTS") => ({
    id, definitionId, title: id, recurrence: "MONTHLY" as const, storeId, periodKey: id, scopeKey: id, scoringMode,
    periodStart: new Date("2031-05-01T00:00:00Z"), periodEnd: new Date("2031-06-01T00:00:00Z"),
    verificationStatus: "PENDING_APPROVAL" as const, submittedAt: new Date("2031-05-02T10:00:00Z"),
})
const rating = (instanceId: string, numericValue: number | null, extra: Partial<typeof checklistInstanceItems.$inferInsert> = {}) => ({
    id: createId(), instanceId, label: "Rate it", itemType: "RATING" as const, ratingScale: 5, numericValue, isDone: numericValue !== null, ...extra,
})

const yesNo = (instanceId: string, booleanAnswer: "YES" | "NO" | null, extra: Partial<typeof checklistInstanceItems.$inferInsert> = {}) => ({
    id: createId(), instanceId, label: "Clean?", itemType: "YES_NO" as const, acceptableAnswers: ["YES"], booleanAnswer, isDone: booleanAnswer !== null, ...extra,
})

beforeAll(async () => {
    assertThrowawayDatabase()
    await settingsService.init()
    const [admin] = await createTestUsers(["ADMIN"])
    userIds = [admin!.id]
    await db.insert(stores).values({ id: storeId, name: `Points ${storeId}` })
    await db.insert(checklistDefinitions).values([
        { id: auditDef, name: "Audit", recurrence: "MONTHLY", scoringMode: "POINTS", startDate: new Date("2031-01-01T00:00:00Z"), createdBy: admin!.id },
        { id: dailyDef, name: "Daily", recurrence: "MONTHLY", startDate: new Date("2031-01-01T00:00:00Z"), createdBy: admin!.id },
    ])
    await db.insert(checklistInstances).values([run(auditRun, auditDef, "POINTS"), run(dailyRun, dailyDef, "RULE")])
    await db.insert(checklistInstanceItems).values([
        rating(auditRun, 4),
        rating(auditRun, 3, { requiredImageCount: 2 }),
        rating(auditRun, null),
        rating(auditRun, 5, { isNotApplicable: true }),
        rating(auditRun, 1, { waivedAt: new Date() }),
        yesNo(auditRun, "YES"),
        yesNo(auditRun, "YES", { sendBackCount: 1 }),
        yesNo(auditRun, "NO"),
        yesNo(auditRun, null),
        yesNo(auditRun, "YES", { acceptableAnswers: null }),
        { id: createId(), instanceId: auditRun, label: "Tick", itemType: "STANDARD", isDone: true },
        { id: createId(), instanceId: dailyRun, label: "Open?", itemType: "YES_NO", isDone: true, booleanAnswer: "YES", acceptableAnswers: ["YES"] },
    ])
})

afterAll(async () => {
    await db.delete(checklistInstances).where(eq(checklistInstances.storeId, storeId))
    await db.delete(checklistDefinitions).where(eq(checklistDefinitions.id, auditDef))
    await db.delete(checklistDefinitions).where(eq(checklistDefinitions.id, dailyDef))
    await removeTestUsers(userIds)
    await db.delete(stores).where(eq(stores.id, storeId))
})

describe("audit score in the submissions report", () => {
    it("adds rating stars and one mark for each good answer, the way the run's own Audit score does", async () => {
        const page = await checklistSubmissionsService.list(checklistSubmissionsQuerySchema.parse({ storeIds: storeId, from: "2031-05-01", to: "2031-05-31", status: "all" }))
        const audit = page.rows.find((r) => r.id === auditRun)!
        expect(audit).toMatchObject({ scoringMode: "POINTS", pointsEarned: 9, pointsMax: 19, pointsPct: 47.4 })
        const daily = page.rows.find((r) => r.id === dailyRun)!
        expect(daily).toMatchObject({ scoringMode: "RULE", compliancePct: 100 })
    })
})
