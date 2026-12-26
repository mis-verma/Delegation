import { afterAll, beforeAll, describe, expect, it } from "vitest"
import request from "supertest"
import sharp from "sharp"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { db } from "../../config/db.js"
import { auditLogs, departments, notifications, refreshTokens, stores, users } from "../../db/schema/core.js"
import { checklistDefinitions } from "../../db/schema/checklistDefinition.js"
import { checklistInstanceImages, checklistInstanceItems, checklistInstances } from "../../db/schema/checklistInstance.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { hashPassword } from "../../utils/password.js"
import { bootApp, PASSWORD } from "../../test/integrationHarness.js"
import { approvalBoard } from "../checklistInstances/checklistApprovalBoard.js"
import { orgLocalDate } from "../checklistInstances/checklistReportRange.js"
import { periodReport } from "../checklistInstances/checklistInstanceReports.js"
import { checklistReportService } from "../checklistReports/checklistReport.service.js"
import { checklistSubmissionsService } from "../checklistReports/checklistSubmissions.service.js"
import { checklistSubmissionsQuerySchema } from "../checklistReports/checklistReport.validation.js"
import { attentionService } from "../exceptions/attention.service.js"
import { scoreService } from "../scores/score.service.js"

const today = orgLocalDate(new Date())
const storeId = createId()
const departmentId = createId()
const ids = { admin: createId(), worker: createId() }
const viewer: AccessTokenPayload = { sub: ids.admin, role: "ADMIN" }
const tokens = {} as Record<keyof typeof ids, string>
const made: string[] = []
let app: Application
let photoFile: Buffer

const call = (who: keyof typeof ids, method: "get" | "post" | "patch" | "put", path: string) => request(app)[method](path).set("Authorization", `Bearer ${tokens[who]}`)
const body = (extra: Record<string, unknown> = {}) => ({
    name: `Housekeeping ${createId().slice(0, 6)}`,
    storeIds: [storeId],
    recurrence: "DAILY",
    startDate: today,
    activeWeekdays: [0, 1, 2, 3, 4, 5, 6],
    assigneeIds: [ids.worker],
    items: [{ label: "Floor clean?", itemType: "YES_NO" }, { label: "Glass clean?", itemType: "YES_NO" }, { label: "Any dust?", itemType: "YES_NO", acceptableAnswers: ["NO"] }],
    ...extra,
})
const create = async (extra: Record<string, unknown> = {}) => {
    const res = await call("admin", "post", "/checklist-definitions").send(body(extra))
    expect(res.status).toBe(201)
    made.push(res.body.data.id as string)
    return res.body.data.id as string
}
const goodAnswersOf = async (definitionId: string) =>
    ((await call("admin", "get", `/checklist-definitions/${definitionId}`)).body.data.items as { acceptableAnswers: string[] | null }[]).map((i) => i.acceptableAnswers)
const runOf = async (definitionId: string) => {
    const [run] = await db.select().from(checklistInstances).where(and(eq(checklistInstances.definitionId, definitionId), isNull(checklistInstances.deletedAt)))
    return run!
}
const itemsOf = (runId: string) => db.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, runId)).orderBy(checklistInstanceItems.order)
const fill = async (definitionId: string, answers: ("YES" | "NO")[]) => {
    const run = await runOf(definitionId)
    for (const [i, item] of (await itemsOf(run.id)).entries()) {
        expect((await call("worker", "patch", `/checklist-instance-items/${item.id}`).send({ isDone: true, booleanAnswer: answers[i] })).status).toBe(200)
    }
    expect((await call("worker", "patch", `/checklist-instances/${run.id}/submit`)).status).toBe(200)
    return run.id
}

beforeAll(async () => {
    app = await bootApp()
    // Noise, so the photo check does not turn it down as blurred or dark.
    photoFile = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#888888", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).jpeg().toBuffer()
    const tag = createId().slice(0, 8)
    await db.insert(stores).values({ id: storeId, name: `Audit store ${tag}` })
    await db.insert(departments).values({ id: departmentId, name: `Audit ${tag}`, shortName: `Audit ${tag}`, storeId })
    const passwordHash = await hashPassword(PASSWORD)
    for (const who of ["admin", "worker"] as const) {
        const email = `${who}.${tag}@itest.local`
        await db.insert(users).values({ id: ids[who], email, passwordHash, firstName: who, role: who === "admin" ? "ADMIN" : "USER", isActive: true, mustChangePassword: false, storeId, departmentId: who === "worker" ? departmentId : null })
        tokens[who] = (await request(app).post("/auth/login").send({ email, password: PASSWORD })).body.accessToken as string
    }
})

afterAll(async () => {
    const userIds = Object.values(ids)
    if (made.length) await db.delete(checklistDefinitions).where(inArray(checklistDefinitions.id, made))
    await db.delete(notifications).where(inArray(notifications.recipientId, userIds))
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, userIds))
    await db.delete(refreshTokens).where(inArray(refreshTokens.userId, userIds))
    await db.delete(users).where(inArray(users.id, userIds))
    await db.delete(departments).where(eq(departments.id, departmentId))
    await db.delete(stores).where(eq(stores.id, storeId))
})

describe("audits", () => {
    it("gives Yes the mark when nobody named a good answer, and leaves a checklist's questions alone", async () => {
        expect(await goodAnswersOf(await create({ scoringMode: "POINTS" }))).toEqual([["YES"], ["YES"], ["NO"]])
        expect(await goodAnswersOf(await create())).toEqual([null, null, ["NO"]])
    })

    it("takes today's open run along when a checklist becomes an audit", async () => {
        const id = await create()
        const { version, name } = (await call("admin", "get", `/checklist-definitions/${id}`)).body.data
        expect((await call("admin", "put", `/checklist-definitions/${id}`).send(body({ name, version, scoringMode: "POINTS" }))).status).toBe(200)
        const run = await runOf(id)
        expect(run.scoringMode).toBe("POINTS")
        expect((await itemsOf(run.id)).map((i) => i.acceptableAnswers)).toEqual([["YES"], ["YES"], ["NO"]])
    })

    it("does the same for checklists the kind is shared with", async () => {
        const source = await create({ scoringMode: "POINTS" })
        const target = await create()
        const res = await call("admin", "post", `/checklist-definitions/${source}/share-settings`).send({ settings: ["scoringMode"], definitionIds: [target] })
        expect(res.status).toBe(200)
        expect(await goodAnswersOf(target)).toEqual([["YES"], ["YES"], ["NO"]])
        expect((await runOf(target)).scoringMode).toBe("POINTS")
    })

    it("keeps the time of the answer when its live photo comes later, and finishes on the marks once it is there", async () => {
        const id = await create({ scoringMode: "POINTS", items: [{ label: "Entrance clean?", itemType: "YES_NO", yesActions: ["REQUIRE_PHOTO"], requiresLivePhoto: true }] })
        const run = await runOf(id)
        const [item] = await itemsOf(run.id)
        const submit = () => call("worker", "patch", `/checklist-instances/${run.id}/submit`)

        expect((await call("worker", "patch", `/checklist-instance-items/${item!.id}`).send({ isDone: true, booleanAnswer: "YES" })).status).toBe(200)
        const answeredAt = new Date(Math.floor(Date.now() / 1000) * 1000 - 20 * 60_000)
        await db.update(checklistInstanceItems).set({ completedAt: answeredAt }).where(eq(checklistInstanceItems.id, item!.id))
        expect((await submit()).status).toBe(400)

        const photo = (method: string) => call("worker", "post", `/checklist-instance-items/${item!.id}/images`)
            .field("captureMethod", method).field("purpose", "CONDITIONAL_YES").attach("images", photoFile, { filename: "entrance.jpg", contentType: "image/jpeg" })
        expect((await photo("GALLERY")).status).toBe(400)
        expect((await photo("LIVE")).status).toBe(201)

        const [saved] = await itemsOf(run.id)
        const [image] = await db.select().from(checklistInstanceImages).where(eq(checklistInstanceImages.checklistInstanceItemId, item!.id))
        expect(saved!.completedAt).toEqual(answeredAt)
        expect(image!.createdAt.getTime() - answeredAt.getTime()).toBeGreaterThanOrEqual(19 * 60_000)

        expect((await submit()).status).toBe(200)
        expect(await runOf(id)).toMatchObject({ verificationStatus: "APPROVED", verifiedBy: null, verifiedAt: null, approvalStage: null, submittedBy: ids.worker })
        const board = await approvalBoard(viewer, { days: 7 })
        expect(board.some((entry) => entry.definitionId === id)).toBe(false)
        const listed = async (status: string) =>
            (await checklistSubmissionsService.list(checklistSubmissionsQuerySchema.parse({ storeIds: storeId, from: today, to: today, status }))).rows.some((r) => r.id === run.id)
        expect([await listed("submitted"), await listed("approved")]).toEqual([true, false])

        // Whoever sent it in may still correct it for a while, and sending it in again finishes it again.
        expect((await call("worker", "post", `/checklist-instances/${run.id}/revoke`).send({ keepAnswers: true })).status).toBe(200)
        expect((await runOf(id)).verificationStatus).toBe("NOT_SUBMITTED")
        expect((await submit()).status).toBe(200)
        await db.update(checklistInstances).set({ submittedAt: new Date(Date.now() - 31 * 60_000) }).where(eq(checklistInstances.id, run.id))
        expect((await call("worker", "post", `/checklist-instances/${run.id}/revoke`).send({ keepAnswers: true })).status).toBe(400)
    })

    it("never closes the rest of a run while an answer still owes its photo", async () => {
        const question = (label: string) => ({ label, itemType: "YES_NO", yesActions: ["REQUIRE_PHOTO"] })
        const id = await create({ scoringMode: "POINTS", assigneeIds: [ids.admin], items: [question("Entrance clean?"), question("Doormat dry?")] })
        const run = await runOf(id)
        const [first] = await itemsOf(run.id)
        const answerFirst = (answer: "YES" | "NO") => call("admin", "patch", `/checklist-instance-items/${first!.id}`).send({ isDone: true, booleanAnswer: answer })
        const closeRest = () => call("admin", "post", `/checklist-instances/${run.id}/complete-all`).send({ reason: "Store closed early today" })

        expect((await answerFirst("YES")).status).toBe(200)
        expect((await closeRest()).status).toBe(400)
        expect((await runOf(id)).verificationStatus).toBe("NOT_SUBMITTED")

        // No asks for no photo here. The question left open needs one, so it is waived and earns no mark.
        expect((await answerFirst("NO")).status).toBe(200)
        expect((await closeRest()).status).toBe(200)
        expect((await runOf(id)).verificationStatus).toBe("APPROVED")
        const [, second] = await itemsOf(run.id)
        expect(second).toMatchObject({ isDone: true, booleanAnswer: null, waiveReason: "Store closed early today" })
    })

    it("takes No on an audit without a reason, and still asks for one on a checklist", async () => {
        const items = [{ label: "Glass clean?", itemType: "YES_NO", noActions: ["ASK_REASON"] }]
        const sayNo = async (definitionId: string) => {
            const [item] = await itemsOf((await runOf(definitionId)).id)
            return (await call("worker", "patch", `/checklist-instance-items/${item!.id}`).send({ isDone: true, booleanAnswer: "NO" })).status
        }
        expect(await sayNo(await create({ scoringMode: "POINTS", items }))).toBe(200)
        expect(await sayNo(await create({ items }))).toBe(400)
    })

    it("still sends a checklist for approval", async () => {
        const runId = await fill(await create(), ["YES", "YES", "NO"])
        const [run] = await db.select().from(checklistInstances).where(eq(checklistInstances.id, runId))
        expect(run!.verificationStatus).toBe("PENDING_APPROVAL")
    })

    it("scores an audit by its marks and leaves it out of every checklist score", async () => {
        await db.delete(checklistDefinitions).where(inArray(checklistDefinitions.id, made.splice(0)))
        const seen = async () => {
            const scores = await scoreService.collect(viewer, today, new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10), true, { storeId })
            const report = await periodReport(viewer, today, today, storeId)
            const cells = await attentionService.heatmap(viewer, today, today, { storeId })
            const windows = await checklistReportService.build(viewer, { from: today, to: today, storeId, groupBy: "person" })
            return JSON.stringify({ people: scores.people, total: scores.total.checklist, report: report.byStore, cells: { people: cells.people, totals: cells.totals, mostMissed: cells.mostMissed }, windows: windows.people })
        }
        const before = await seen()
        const auditRun = await fill(await create({ scoringMode: "POINTS" }), ["YES", "NO", "NO"])
        expect(await seen()).toBe(before)

        const page = await checklistSubmissionsService.list(checklistSubmissionsQuerySchema.parse({ storeIds: storeId, from: today, to: today, status: "all" }))
        expect(page.rows.find((r) => r.id === auditRun)).toMatchObject({ scoringMode: "POINTS", pointsEarned: 2, pointsMax: 3, pointsPct: 66.7 })

        // The same answers on a checklist do count.
        await fill(await create(), ["YES", "NO", "NO"])
        expect(await seen()).not.toBe(before)
    })
})
