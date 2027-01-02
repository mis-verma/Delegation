import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import request from "supertest"
import sharp from "sharp"
import type { Application } from "express"
import { createId } from "@paralleldrive/cuid2"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { db } from "../../config/db.js"
import { auditLogs, departments, holidays, notifications, refreshTokens, stores, users } from "../../db/schema/core.js"
import { checklistDefinitions } from "../../db/schema/checklistDefinition.js"
import { checklistInstanceImages, checklistInstanceItems, checklistInstanceItemSubmissions, checklistInstanceAssignees, checklistInstances } from "../../db/schema/checklistInstance.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { hashPassword } from "../../utils/password.js"
import { bootApp, PASSWORD } from "../../test/integrationHarness.js"
import { approvalBoard } from "../checklistInstances/checklistApprovalBoard.js"
import { addDays, orgLocalDate } from "../checklistInstances/checklistReportRange.js"
import { MISSED_AUDITS_COUNT_FROM } from "../checklistInstances/missedAuditsFrom.js"
import { periodReport } from "../checklistInstances/checklistInstanceReports.js"
import { checklistReportService } from "../checklistReports/checklistReport.service.js"
import { checklistSubmissionsService } from "../checklistReports/checklistSubmissions.service.js"
import { checklistSubmissionsQuerySchema } from "../checklistReports/checklistReport.validation.js"
import { attentionService } from "../exceptions/attention.service.js"
import { scoreService } from "../scores/score.service.js"

// A day already gone by, with no Sunday from the day before it to the day after: an audit is not missed on a Sunday.
vi.mock("../checklistInstances/missedAuditsFrom.js", () => {
    const day = new Date(Date.now() - 7 * 86_400_000)
    while (![2, 3, 4, 5].includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() - 1)
    return { MISSED_AUDITS_COUNT_FROM: day.toISOString().slice(0, 10) }
})

const today = orgLocalDate(new Date())
const storeId = createId()
const departmentId = createId()
const ids = { admin: createId(), pc: createId(), worker: createId() }
const roleOf = { admin: "ADMIN", pc: "PC", worker: "USER" } as const
const viewer: AccessTokenPayload = { sub: ids.admin, role: "ADMIN" }
const tokens = {} as Record<keyof typeof ids, string>
const made: string[] = []
let app: Application
let photoFile: Buffer

const call = (who: keyof typeof ids, method: "get" | "post" | "patch" | "put" | "delete", path: string) => request(app)[method](path).set("Authorization", `Bearer ${tokens[who]}`)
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
    for (const who of ["admin", "pc", "worker"] as const) {
        const email = `${who}.${tag}@itest.local`
        await db.insert(users).values({ id: ids[who], email, passwordHash, firstName: who, role: roleOf[who], isActive: true, mustChangePassword: false, storeId, departmentId: who === "worker" ? departmentId : null })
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

    it("turns a photo for everyone when an admin does, also after the audit is finished", async () => {
        const id = await create({ scoringMode: "POINTS", items: [{ label: "Entrance clean?", itemType: "YES_NO", yesActions: ["REQUIRE_PHOTO"] }] })
        const run = await runOf(id)
        const [item] = await itemsOf(run.id)
        await call("worker", "patch", `/checklist-instance-items/${item!.id}`).send({ isDone: true, booleanAnswer: "YES" })
        const [photo] = (await call("worker", "post", `/checklist-instance-items/${item!.id}/images`)
            .field("captureMethod", "LIVE").field("purpose", "CONDITIONAL_YES").attach("images", photoFile, { filename: "entrance.jpg", contentType: "image/jpeg" })).body.data as { id: string; url: string }[]
        expect((await call("worker", "patch", `/checklist-instances/${run.id}/submit`)).status).toBe(200)

        const rowOf = async () => (await db.select().from(checklistInstanceImages).where(eq(checklistInstanceImages.id, photo!.id)))[0]!
        const before = await rowOf()
        const turn = (who: keyof typeof ids, quarterTurns: number) => call(who, "post", `/checklist-instance-images/${photo!.id}/rotate`).send({ quarterTurns })
        expect((await turn("worker", 1)).status).toBe(403)
        expect((await turn("admin", 4)).status).toBe(400)

        const res = await turn("admin", 1)
        expect(res.status).toBe(200)
        const after = await rowOf()
        expect(after.url).not.toBe(before.url)
        expect(after.contentHash).toBe(before.contentHash)
        expect((await runOf(id)).verificationStatus).toBe("APPROVED")

        const shown = await request(app).get(res.body.data.url as string).buffer(true)
        expect(await sharp(shown.body as Buffer).metadata()).toMatchObject({ width: 480, height: 640 })
        expect((await request(app).get(photo!.url)).status).toBe(404)
    })

    it("turns a team check photo too", async () => {
        const id = await create({ items: [{ label: "Uniform", itemType: "AUDIT", auditUserIds: [ids.worker], accessories: ["Badge"] }] })
        const [item] = await itemsOf((await runOf(id)).id)
        const [submission] = await db.select().from(checklistInstanceItemSubmissions).where(eq(checklistInstanceItemSubmissions.itemId, item!.id))
        const upload = await call("worker", "post", `/checklist-instance-item-submissions/${submission!.id}/images`)
            .field("captureMethod", "GALLERY").attach("images", photoFile, { filename: "badge.jpg", contentType: "image/jpeg" })
        expect(upload.status).toBe(201)
        const res = await call("admin", "post", `/checklist-instance-item-submission-images/${upload.body.data[0].id}/rotate`).send({ quarterTurns: 3 })
        expect(res.status).toBe(200)
        expect((await request(app).get(res.body.data.url as string)).status).toBe(200)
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

    it("calls itself an audit in what it says, and stays shut once it is finished", async () => {
        const runId = await fill(await create({ scoringMode: "POINTS" }), ["YES", "NO", "NO"])
        const again = await call("worker", "patch", `/checklist-instances/${runId}/submit`)
        expect([again.status, again.body.message]).toEqual([400, "This audit has already been submitted."])
        const [item] = await itemsOf(runId)
        const late = await call("worker", "patch", `/checklist-instance-items/${item!.id}`).send({ isDone: true, booleanAnswer: "NO" })
        expect([late.status, late.body.message]).toEqual([403, "This audit is completed and locked. Ask an admin to reopen it if something needs to change."])
        expect((await itemsOf(runId))[0]!.booleanAnswer).toBe("YES")

        const checklistId = await fill(await create(), ["YES", "YES", "NO"])
        expect((await call("worker", "patch", `/checklist-instances/${checklistId}/submit`)).body.message).toBe("This checklist has already been submitted.")
    })

    it("never ends up submitted with a question open or changed when two people press at once", async () => {
        for (let round = 0; round < 6; round++) {
            const run = await runOf(await create({ scoringMode: "POINTS" }))
            const items = await itemsOf(run.id)
            for (const item of items) await call("worker", "patch", `/checklist-instance-items/${item.id}`).send({ isDone: true, booleanAnswer: "YES" })
            const change = round % 2 ? { isDone: false } : { isDone: true, booleanAnswer: "NO" }
            const [submitted, changed] = await Promise.all([
                call("worker", "patch", `/checklist-instances/${run.id}/submit`),
                call("worker", "patch", `/checklist-instance-items/${items[0]!.id}`).send(change),
            ])
            expect([submitted.status, changed.status].every((status) => status < 500)).toBe(true)
            const [after] = await db.select().from(checklistInstances).where(eq(checklistInstances.id, run.id))
            const [first] = await itemsOf(run.id)
            if (after!.verificationStatus === "APPROVED") expect(first!.isDone).toBe(true)
            // An answer the server took back never shows as saved.
            if (changed.status !== 200) expect(first!.booleanAnswer).toBe("YES")
        }
    })

    it("still sends a checklist for approval", async () => {
        const runId = await fill(await create(), ["YES", "YES", "NO"])
        const [run] = await db.select().from(checklistInstances).where(eq(checklistInstances.id, runId))
        expect(run!.verificationStatus).toBe("PENDING_APPROVAL")
    })

    it("checks a uniform first, takes the photo later, and shows the same marks everywhere", async () => {
        const list = ["Shirt", "Badge", "Shoes", "Belt", "Hair tied"]
        const id = await create({
            scoringMode: "POINTS",
            items: [
                { label: "Uniform", itemType: "AUDIT", auditUserIds: [ids.worker, ids.admin], accessories: list, criticalAccessories: ["Shirt"], accessoryPoints: { Shoes: 3 } },
                { label: "Mirror clean?", itemType: "YES_NO" },
            ],
        })
        const run = await runOf(id)
        const [uniform, mirror] = await itemsOf(run.id)
        type Person = { id: string; userId: { id: string; firstName: string }; accessories: { name: string; checked: boolean; isCritical: boolean; points: number }[] }
        const people = async () => {
            const res = await call("worker", "get", `/checklist-instances/${run.id}`)
            return (res.body.data.items as { id: string; submissions: Person[] }[]).find((i) => i.id === uniform!.id)!.submissions
        }
        const personAt = async (userId: string) => (await people()).find((p) => p.userId.id === userId)!
        const base = "/checklist-instance-item-submissions"
        const check = async (person: Person, missing: string) => {
            const ticks = person.accessories.map((a) => ({ name: a.name, checked: a.name !== missing }))
            expect((await call("worker", "patch", `${base}/${person.id}/accessories`).send({ accessories: ticks })).status).toBe(200)
            expect((await call("worker", "patch", `${base}/${person.id}`).send({ isDone: true })).status).toBe(200)
        }
        const addPhoto = (personId: string) => call("worker", "post", `${base}/${personId}/images`)
            .field("captureMethod", "GALLERY").attach("images", photoFile, { filename: "uniform.jpg", contentType: "image/jpeg" })
        const submit = () => call("worker", "patch", `/checklist-instances/${run.id}/submit`)

        const firstNames = (await people()).map((p) => p.userId.firstName)
        expect(firstNames).toEqual([...firstNames].sort((a, b) => a.localeCompare(b)))
        for (const person of await people()) expect(person.accessories.map((a) => a.name)).toEqual(list)
        const [first, second] = [await personAt(ids.worker), await personAt(ids.admin)]
        expect(first.accessories[0]).toMatchObject({ name: "Shirt", isCritical: true, points: 1 })
        expect(first.accessories[2]).toMatchObject({ name: "Shoes", isCritical: false, points: 3 })

        // Checked with no photo yet. The first misses the badge (6 of 7 points), the second the must-have shirt (0).
        await check(first, "Badge")
        await check(second, "Shirt")
        expect((await call("worker", "patch", `/checklist-instance-items/${mirror!.id}`).send({ isDone: true, booleanAnswer: "YES" })).status).toBe(200)

        // Whoever fills it may take a person's check back and give it again, as with any other answer.
        const setChecked = (isDone: boolean) => call("worker", "patch", `${base}/${first.id}`).send({ isDone })
        expect((await setChecked(false)).status).toBe(200)
        expect((await itemsOf(run.id))[0]!.isDone).toBe(false)
        expect((await setChecked(true)).status).toBe(200)

        const refused = await submit()
        expect(refused.status).toBe(400)
        expect(refused.body.message).toContain("Uniform")
        const added = await addPhoto(first.id)
        expect(added.status).toBe(201)
        expect((await submit()).status).toBe(400)
        expect((await addPhoto(second.id)).status).toBe(201)
        expect((await submit()).status).toBe(200)
        // Something is missing, so it waits for approval in place of finishing on its marks.
        expect(await runOf(id)).toMatchObject({ verificationStatus: "PENDING_APPROVAL", approvalStage: "PC" })

        // Sent in, so the checks and photos stand.
        expect((await setChecked(false)).status).toBeGreaterThanOrEqual(400)
        expect((await addPhoto(first.id)).status).toBeGreaterThanOrEqual(400)
        expect((await call("admin", "delete", `/checklist-instance-item-submission-images/${added.body.data[0].id}`)).status).toBe(400)

        const page = await checklistSubmissionsService.list(checklistSubmissionsQuerySchema.parse({ storeIds: storeId, from: today, to: today, status: "all" }))
        // (6/7 + 0) / 2 + 1 = 1.4286 of 2 marks, to two decimals. The percent comes from that, not from the rounded 1.4.
        expect(page.rows.find((r) => r.id === run.id)).toMatchObject({ pointsEarned: 1.43, pointsMax: 2, pointsPct: 71.4 })

        const onBoard = async () => (await approvalBoard(viewer, { days: 7 })).find((entry) => entry.definitionId === id)
        expect(await onBoard()).toMatchObject({ pending: 1 })
        // Sent back and fixed: the reviewer sees it again, even with nothing missing now.
        expect((await call("admin", "patch", `/checklist-instances/${run.id}/send-back`).send({ itemIds: [uniform!.id], note: "Get the badge" })).status).toBe(200)
        await check(first, "")
        await check(second, "")
        expect((await submit()).status).toBe(200)
        expect((await runOf(id)).verificationStatus).toBe("PENDING_APPROVAL")
        expect((await call("admin", "patch", `/checklist-instances/${run.id}/verify`).send({ action: "APPROVE" })).status).toBe(200)
        expect(await runOf(id)).toMatchObject({ verificationStatus: "APPROVED", verifiedBy: ids.admin })
        expect(await onBoard()).toMatchObject({ pending: 0, approved: 1 })
    })

    it("sends one person of a uniform check back and keeps everyone else done", async () => {
        const id = await create({
            scoringMode: "POINTS",
            items: [{ label: "Uniform", itemType: "AUDIT", auditUserIds: [ids.worker, ids.admin], accessories: ["Shirt", "Badge"] }],
        })
        const run = await runOf(id)
        const [uniform] = await itemsOf(run.id)
        const people = () => db.select().from(checklistInstanceItemSubmissions).where(eq(checklistInstanceItemSubmissions.itemId, uniform!.id))
        const base = "/checklist-instance-item-submissions"
        for (const person of await people()) {
            await call("worker", "patch", `${base}/${person.id}/accessories`).send({ accessories: [{ name: "Shirt", checked: true }, { name: "Badge", checked: person.userId !== ids.worker }] })
            await call("worker", "post", `${base}/${person.id}/images`).field("captureMethod", "GALLERY").attach("images", photoFile, { filename: "uniform.jpg", contentType: "image/jpeg" })
            expect((await call("worker", "patch", `${base}/${person.id}`).send({ isDone: true })).status).toBe(200)
        }
        const submit = () => call("worker", "patch", `/checklist-instances/${run.id}/submit`)
        expect((await submit()).status).toBe(200)

        const missing = (await people()).find((p) => p.userId === ids.worker)!
        const sendBack = (submissionIds: string[]) => call("admin", "patch", `/checklist-instances/${run.id}/send-back`).send({ itemIds: [uniform!.id], note: "Get the badge", submissionIds })
        expect((await sendBack([missing.id, "someone-else"])).status).toBe(400)
        expect((await sendBack([missing.id])).status).toBe(200)
        expect((await itemsOf(run.id))[0]!.isDone).toBe(false)
        expect((await people()).map((p) => [p.userId, p.isDone]).sort()).toEqual([[ids.worker, false], [ids.admin, true]].sort())

        // Only that person has to be checked again before it can go in.
        expect((await submit()).status).toBe(400)
        expect((await call("worker", "patch", `${base}/${missing.id}`).send({ isDone: true })).status).toBe(200)
        expect((await submit()).status).toBe(200)
        expect((await runOf(id)).verificationStatus).toBe("PENDING_APPROVAL")
    })

    it("finishes a uniform audit on its marks when nobody checked has anything missing", async () => {
        const id = await create({
            scoringMode: "POINTS",
            items: [{ label: "Uniform", itemType: "AUDIT", auditUserIds: [ids.worker, ids.admin], accessories: ["Shirt", "Badge"] }],
        })
        const run = await runOf(id)
        const [uniform] = await itemsOf(run.id)
        const people = await db.select().from(checklistInstanceItemSubmissions).where(eq(checklistInstanceItemSubmissions.itemId, uniform!.id))
        const [present, absent] = [people.find((p) => p.userId === ids.worker)!, people.find((p) => p.userId === ids.admin)!]
        const base = "/checklist-instance-item-submissions"
        await call("worker", "patch", `${base}/${present.id}/accessories`).send({ accessories: [{ name: "Shirt", checked: true }, { name: "Badge", checked: true }] })
        await call("worker", "post", `${base}/${present.id}/images`).field("captureMethod", "GALLERY").attach("images", photoFile, { filename: "uniform.jpg", contentType: "image/jpeg" })
        expect((await call("worker", "patch", `${base}/${present.id}`).send({ isDone: true })).status).toBe(200)
        // Someone absent has nothing ticked, and that is not a missing item.
        expect((await call("worker", "patch", `${base}/${absent.id}`).send({ isDone: true, notApplicable: true, remarks: "On leave" })).status).toBe(200)
        expect((await call("worker", "patch", `/checklist-instances/${run.id}/submit`)).status).toBe(200)
        expect(await runOf(id)).toMatchObject({ verificationStatus: "APPROVED", verifiedBy: null, verifiedAt: null })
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
    it("keeps audits in a history of their own, with the figures and filters by marks", async () => {
        const full = await fill(await create({ name: "Full audit", scoringMode: "POINTS" }), ["YES", "YES", "NO"])
        const cut = await fill(await create({ name: "Cut audit", scoringMode: "POINTS" }), ["YES", "NO", "NO"])
        const checklist = await fill(await create({ name: "Plain list" }), ["YES", "YES", "YES"])

        const audits = async (query = "") => (await call("admin", "get", `/checklist-instances/audits?storeId=${storeId}&from=${today}&to=${today}${query}`)).body as
            { data: { id: string }[]; meta: { total: number }; figures: Record<string, number | null>; audits: { name: string }[] }
        const ids = (runs: { id: string }[]) => runs.map((r) => r.id)

        const all = await audits("&sort=low")
        expect(ids(all.data)).toEqual(expect.arrayContaining([full, cut]))
        expect(ids(all.data)).not.toContain(checklist)
        expect(ids(all.data).indexOf(cut)).toBeLessThan(ids(all.data).indexOf(full))
        expect(all.audits.map((a) => a.name)).toEqual(expect.arrayContaining(["Cut audit", "Full audit"]))

        const some = await audits("&q=ut audit&status=COMPLETED&marks=cut")
        expect(ids(some.data)).toEqual([cut])
        expect(some.figures).toMatchObject({ total: 1, finished: 1, due: 0, overdue: 0, averagePct: 66.7 })
        expect(ids((await audits("&q=Full audit&marks=full")).data)).toEqual([full])
        expect((await audits("&q=Full audit&marks=cut")).figures).toMatchObject({ total: 1, averagePct: 100 })

        const board = async (query: string) => (await call("admin", "get", `/checklist-instances/audits/board?storeId=${storeId}&from=${today}&to=${today}&${query}`)).body.data as Record<string, unknown>[]
        expect(await board("q=Cut audit")).toEqual([expect.objectContaining({ name: "Cut audit", storeId, total: 1, filled: 1, open: 0, missed: 0, scored: 1, averagePct: 66.7 })])
        expect(await board("q=Cut audit&marks=full")).toEqual([])
        expect((await board("")).map((entry) => entry.name)).not.toContain("Plain list")

        const listed = async (query: string) => ids((await call("admin", "get", `/checklist-instances?storeId=${storeId}&from=${today}&to=${today}&limit=200&${query}`)).body.data as { id: string }[])
        for (const query of ["withoutAudits=1", "cadence=DAILY"]) {
            const runs = await listed(query)
            expect(runs).toContain(checklist)
            expect(runs).not.toContain(full)
        }
        expect(await listed("")).toEqual(expect.arrayContaining([checklist, full]))
    })

    it("lists only the audits among the recurring checklists, and counts them", async () => {
        const name = `Pick ${createId().slice(0, 6)}`
        const running = await create({ name: `${name} audit`, scoringMode: "POINTS" })
        const paused = await create({ name: `${name} paused audit`, scoringMode: "POINTS" })
        const plain = await create({ name: `${name} list` })
        expect((await call("admin", "patch", `/checklist-definitions/${paused}/active`).send({ isActive: false })).status).toBe(200)

        const listed = async (query: string) => ((await call("pc", "get", `/checklist-definitions?search=${name}&${query}`)).body.data as { id: string }[]).map((d) => d.id).sort()
        expect(await listed("audit=true")).toEqual([running, paused].sort())
        expect(await listed("audit=false")).toEqual([plain])
        const weekly = await create({ name: `${name} weekly`, recurrence: "WEEKLY" })
        expect(await listed("recurrence=WEEKLY")).toEqual([weekly])
        expect((await call("pc", "get", `/checklist-definitions/summary?search=${name}`)).body.data).toEqual({
            total: 4, active: 3, draft: 0, paused: 1, audit: 2,
            repeats: {
                DAILY: { total: 3, active: 2, draft: 0, paused: 1, audit: 2 },
                WEEKLY: { total: 1, active: 1, draft: 0, paused: 0, audit: 0 },
            },
        })
    })

    it("shows staff their own audits in the history and nobody else's, whoever they ask for", async () => {
        const mine = await fill(await create({ name: "Mine to fill", scoringMode: "POINTS" }), ["YES", "NO", "NO"])
        const theirs = await runOf(await create({ name: "Someone else's", scoringMode: "POINTS", assigneeIds: [ids.admin] }))
        const days = `from=${today}&to=${today}`
        for (const query of [days, `${days}&assigneeId=${ids.admin}`, `${days}&storeId=${storeId}&departmentId=${departmentId}`]) {
            const { data, audits } = (await call("worker", "get", `/checklist-instances/audits?${query}&limit=100`)).body as { data: { id: string }[]; audits: { name: string }[] }
            expect(data.map((run) => run.id)).toContain(mine)
            expect(data.map((run) => run.id)).not.toContain(theirs.id)
            expect(audits.map((audit) => audit.name)).not.toContain("Someone else's")
            const board = (await call("worker", "get", `/checklist-instances/audits/board?${query}`)).body.data as { name: string }[]
            expect(board.map((entry) => entry.name)).toContain("Mine to fill")
            expect(board.map((entry) => entry.name)).not.toContain("Someone else's")
        }
        expect((await call("worker", "get", `/checklist-instances/${mine}`)).status).toBe(200)
        expect((await call("worker", "get", `/checklist-instances/${theirs.id}`)).status).toBe(403)
        expect((await call("worker", "get", "/checklist-instances/audit-history")).status).toBe(403)
    })

    it("shows an audit in the history from the day it was filled, even before its due day", async () => {
        const run = await fill(await create({ name: "Early audit", scoringMode: "POINTS" }), ["YES", "YES", "NO"])
        await db.update(checklistInstances).set({ periodStart: new Date(`${addDays(today, 3)}T00:00:00.000Z`), periodEnd: new Date(`${addDays(today, 4)}T00:00:00.000Z`) }).where(eq(checklistInstances.id, run))
        const on = async (day: string) => (await call("admin", "get", `/checklist-instances/audits/board?storeId=${storeId}&from=${day}&to=${day}&q=Early audit`)).body.data as { latestDay: string }[]
        expect((await on(today)).map((entry) => entry.latestDay)).toEqual([`${today}T00:00:00.000Z`])
        expect(await on(addDays(today, 3))).toEqual([])
        expect(await on(addDays(today, -1))).toEqual([])
    })

    it("takes an audit off the person's own list the day after it was filled or missed", async () => {
        const mine = async () => ((await call("worker", "get", "/checklist-instances/mine?current=1&limit=200")).body.data as { id: string }[]).map((r) => r.id)
        const runOf = async (definitionId: string) => (await db.select({ id: checklistInstances.id }).from(checklistInstances).where(eq(checklistInstances.definitionId, definitionId)))[0]!.id
        const filled = await fill(await create({ scoringMode: "POINTS" }), ["YES", "YES", "NO"])
        const checklist = await fill(await create(), ["YES", "YES", "NO"])
        const missed = await runOf(await create({ scoringMode: "POINTS" }))
        expect(await mine()).toEqual(expect.arrayContaining([filled, checklist, missed]))

        const dayAgo = new Date(Date.now() - 86_400_000)
        await db.update(checklistInstances).set({ submittedAt: dayAgo, completedFirstAt: dayAgo }).where(inArray(checklistInstances.id, [filled, checklist]))
        await db.update(checklistInstances).set({ periodStart: new Date(`${addDays(today, -1)}T00:00:00.000Z`), periodEnd: new Date(`${today}T00:00:00.000Z`) }).where(eq(checklistInstances.id, missed))
        const later = await mine()
        expect(later).toContain(checklist)
        expect(later).not.toContain(filled)
        expect(later).not.toContain(missed)

        const month = `from=${addDays(today, -1)}&to=${today}`
        const listed = async (status: string) => ((await call("worker", "get", `/checklist-instances/mine?status=${status}&${month}&limit=200`)).body.data as { id: string }[]).map((r) => r.id)
        expect(await listed("FILLABLE")).not.toContain(missed)
        expect(await listed("OVERDUE")).toContain(missed)
        // Yesterday can be a Sunday, when nothing is missed.
        const monday = new Date(`${today}T00:00:00.000Z`).getUTCDay() === 1
        expect(await listed("MISSED")).toEqual(monday ? [] : [missed])
        const { pending, fillable } = (await call("worker", "get", `/checklist-instances/summary?mine=1&${month}`)).body.data as { pending: number; fillable: number }
        expect(pending - fillable).toBe(1)
    })

    it("takes a missed run off the list, shows it as missed for one day, and after that only to Admin and PC", async () => {
        const definitionId = await create()
        const [run] = await db.select({ id: checklistInstances.id }).from(checklistInstances).where(eq(checklistInstances.definitionId, definitionId))
        const listed = async (status: string) => ((await call("worker", "get", `/checklist-instances/mine?status=${status}&limit=200`)).body.data as { id: string }[]).map((r) => r.id)
        const mine = async () => ((await call("worker", "get", "/checklist-instances/mine?current=1&limit=200")).body.data as { id: string }[]).map((r) => r.id)
        const closeAt = (msAgo: number, day: string) => {
            const closing = new Date(Date.now() + 330 * 60_000 - msAgo)
            return db.update(checklistInstances).set({ periodStart: new Date(`${day}T00:00:00.000Z`), periodEnd: closing, cutoffTime: null }).where(eq(checklistInstances.id, run!.id))
        }
        expect(await mine()).toContain(run!.id)
        expect(await listed("JUST_MISSED")).not.toContain(run!.id)
        // A Sunday is a day off, when nothing is missed.
        const workday = [2, 3, 4].map((n) => addDays(today, -n)).find((day) => new Date(`${day}T00:00:00.000Z`).getUTCDay() !== 0)!
        await closeAt(0, workday)
        expect(await mine()).not.toContain(run!.id)
        expect(await listed("JUST_MISSED")).toContain(run!.id)
        expect(await listed("MISSED")).toContain(run!.id)
        expect((await call("worker", "get", `/checklist-instances/${run!.id}`)).status).toBe(200)
        await closeAt(2 * 86_400_000, workday)
        const everything = async () => ((await call("worker", "get", "/checklist-instances/mine?limit=200")).body.data as { id: string }[]).map((r) => r.id)
        expect(await everything()).not.toContain(run!.id)
        await db.update(checklistInstances).set({ recurrence: "WEEKLY" }).where(eq(checklistInstances.id, run!.id))
        expect(await everything()).not.toContain(run!.id)
        expect(await listed("JUST_MISSED")).not.toContain(run!.id)
        expect(await listed("MISSED")).not.toContain(run!.id)
        expect((await call("worker", "get", `/checklist-instances/${run!.id}`)).status).toBe(403)

        await db.insert(checklistInstanceAssignees).values({ instanceId: run!.id, userId: ids.pc })
        const openTo = async (who: Parameters<typeof call>[0]) => (await call(who, "get", `/checklist-instances/${run!.id}`)).status
        expect(await openTo("pc")).toBe(200)
        expect(await openTo("admin")).toBe(200)
        expect(((await call("pc", "get", "/checklist-instances/mine?status=MISSED&limit=200")).body.data as { id: string }[]).map((r) => r.id)).toContain(run!.id)
    })

    describe("a missed audit", () => {
        const holiday = `Audit holiday ${createId()}`
        const place = (runId: string, day: string) => db.update(checklistInstances)
            .set({ periodStart: new Date(`${day}T00:00:00.000Z`), periodEnd: new Date(`${addDays(day, 1)}T00:00:00.000Z`), periodKey: day })
            .where(eq(checklistInstances.id, runId))
        const history = async (query: Record<string, string>) => {
            const read = async (path: string) => (await call("admin", "get", `/checklist-instances/audits${path}?${new URLSearchParams({ storeId, sort: "low", ...query }).toString()}`)).body
            const list = await read("") as { data: { id: string; scoresZero: boolean }[]; figures: Record<string, number | null> }
            const board = (await read("/board")).data as { scored: number }[]
            return { ...list, scored: board.reduce((sum, entry) => sum + entry.scored, 0) }
        }
        afterAll(() => db.delete(holidays).where(eq(holidays.name, holiday)))

        it("scores 0 in the averages from the day missed ones count, whatever was answered, and is left out before", async () => {
            const full = await fill(await create({ scoringMode: "POINTS" }), ["YES", "YES", "NO"])
            const missed = (await runOf(await create({ scoringMode: "POINTS" }))).id
            await db.update(checklistInstanceItems).set({ isDone: true, booleanAnswer: "YES" }).where(eq(checklistInstanceItems.id, (await itemsOf(missed))[0]!.id))
            const on = async (day: string) => {
                await Promise.all([place(full, day), place(missed, day)])
                return history({ from: day, to: day })
            }

            const counted = await on(MISSED_AUDITS_COUNT_FROM)
            expect(counted.figures).toMatchObject({ total: 2, finished: 1, overdue: 1, averagePct: 50 })
            expect(counted.scored).toBe(2)
            expect(counted.data.map(({ id, scoresZero }) => ({ id, scoresZero }))).toEqual([{ id: missed, scoresZero: true }, { id: full, scoresZero: false }])

            const before = await on(addDays(MISSED_AUDITS_COUNT_FROM, -1))
            expect(before.figures).toMatchObject({ total: 2, finished: 1, overdue: 1, averagePct: 100 })
            expect(before.scored).toBe(1)
            expect(before.data.map((r) => r.scoresZero)).toEqual([false, false])
        })

        it("leaves the history of its own person after a day, while the averages keep counting it", async () => {
            const name = `Kept average ${createId()}`
            const full = await fill(await create({ name, scoringMode: "POINTS" }), ["YES", "YES", "NO"])
            const missed = (await runOf(await create({ name, scoringMode: "POINTS" }))).id
            const day = MISSED_AUDITS_COUNT_FROM
            await Promise.all([place(full, day), place(missed, day)])
            const read = async (who: "worker" | "pc", path = "") => (await call(who, "get", `/checklist-instances/audits${path}?${new URLSearchParams({ storeId, q: name, from: day, to: day }).toString()}`)).body
            const closeAgo = (days: number) => db.update(checklistInstances).set({ periodEnd: new Date(Date.now() + 330 * 60_000 - days * 86_400_000 - 60_000) }).where(eq(checklistInstances.id, missed))
            const ids = (body: { data: { id: string }[] }) => body.data.map((r) => r.id).sort()

            await closeAgo(0)
            expect(ids(await read("worker"))).toEqual([full, missed].sort())

            await closeAgo(1)
            const own = await read("worker")
            expect(ids(own)).toEqual([full])
            expect(own.audits).toHaveLength(1)
            expect(own.figures).toEqual({ total: 1, finished: 1, due: 0, overdue: 0, averagePct: 50 })
            expect((await read("worker", "/board")).data).toEqual([expect.objectContaining({ total: 1, filled: 1, missed: 0, averagePct: 100 })])
            expect((await call("worker", "get", `/checklist-instances/${missed}`)).status).toBe(403)

            const all = await read("pc")
            expect(ids(all)).toEqual([full, missed].sort())
            expect(all.figures).toMatchObject({ total: 2, finished: 1, overdue: 1, averagePct: 50 })
            expect((await call("pc", "get", `/checklist-instances/${missed}`)).status).toBe(200)
        })

        it("is not one that can still be filled, or one that fell on a holiday", async () => {
            const definitionId = await create({ scoringMode: "POINTS" })
            const run = await runOf(definitionId)
            const average = async () => (await history({ definitionId })).figures.averagePct
            expect(await average()).toBeNull()
            await place(run.id, addDays(MISSED_AUDITS_COUNT_FROM, 1))
            expect(await average()).toBe(0)
            await db.insert(holidays).values({ date: addDays(MISSED_AUDITS_COUNT_FROM, 1), name: holiday, createdBy: ids.admin })
            expect(await average()).toBeNull()
        })
    })
})

describe("a PC on audits", () => {
    const answer = (who: keyof typeof ids, itemId: string, payload: Record<string, unknown>) => call(who, "patch", `/checklist-instance-items/${itemId}`).send(payload)
    const yes = { isDone: true, booleanAnswer: "YES" }
    const submitAs = (who: keyof typeof ids, runId: string) => call(who, "patch", `/checklist-instances/${runId}/submit`)

    it("changes answers, submits for the people on it and corrects it after, like an admin", async () => {
        const run = await runOf(await create({ scoringMode: "POINTS" }))
        const items = await itemsOf(run.id)
        for (const item of items) expect((await answer("worker", item.id, yes)).status).toBe(200)
        expect((await answer("pc", items[0]!.id, { isDone: false })).status).toBe(200)
        expect((await answer("pc", items[0]!.id, yes)).status).toBe(200)
        expect((await submitAs("pc", run.id)).status).toBe(200)

        expect((await answer("worker", items[0]!.id, { isDone: true, booleanAnswer: "NO" })).status).toBe(403)
        expect((await answer("pc", items[0]!.id, { isDone: true, booleanAnswer: "NO" })).status).toBe(200)
        expect((await itemsOf(run.id))[0]).toMatchObject({ booleanAnswer: "NO", isDone: true })
    })

    it("leaves a checklist, and an audit a PC fills, to others", async () => {
        const checklist = await runOf(await create())
        for (const item of await itemsOf(checklist.id)) expect((await answer("worker", item.id, yes)).status).toBe(200)
        expect((await submitAs("pc", checklist.id)).status).toBe(403)

        const own = await runOf(await create({ scoringMode: "POINTS", assigneeIds: [ids.pc] }))
        const [first, ...rest] = await itemsOf(own.id)
        for (const item of [first!, ...rest]) expect((await answer("pc", item.id, yes)).status).toBe(200)
        expect((await submitAs("pc", own.id)).status).toBe(200)
        expect((await answer("pc", first!.id, { isDone: true, booleanAnswer: "NO" })).status).toBe(403)
    })

    it("removes old audits but never a checklist, and an admin can bring them back", async () => {
        const [auditId, checklistId] = [await create({ scoringMode: "POINTS" }), await create()]
        const [audit, checklist] = [await runOf(auditId), await runOf(checklistId)]
        const filter = { definitionIds: [auditId, checklistId], kind: "checklists" }

        const listed = async (who: "admin" | "pc", kind = "") => ((await call(who, "get", `/checklist-instances/admin/test-runs/checklists${kind}`)).body.data as { id: string }[]).map((c) => c.id).filter((id) => filter.definitionIds.includes(id))
        expect((await listed("admin")).sort()).toEqual([auditId, checklistId].sort())
        expect(await listed("admin", "?kind=audits")).toEqual([auditId])
        expect(await listed("pc", "?kind=checklists")).toEqual([auditId])

        expect((await call("worker", "post", "/checklist-instances/admin/test-runs/preview").send(filter)).status).toBe(403)
        expect((await call("admin", "post", "/checklist-instances/admin/test-runs/preview").send(filter)).body.data).toMatchObject({ total: 1 })
        const preview = (await call("pc", "post", "/checklist-instances/admin/test-runs/preview").send(filter)).body.data as { total: number; sample: { id: string }[] }
        expect(preview.sample.map((r) => r.id)).toEqual([audit.id])
        expect((await call("pc", "post", "/checklist-instances/admin/test-runs/delete").send({ ...filter, expectedCount: 1, reason: "Test audits" })).status).toBe(200)
        expect(await runOf(auditId)).toBeUndefined()
        expect((await runOf(checklistId)).id).toBe(checklist.id)

        expect((await call("pc", "post", `/checklist-instances/${audit.id}/restore`)).status).toBe(403)
        expect((await call("admin", "post", `/checklist-instances/${audit.id}/restore`)).status).toBe(200)
        expect((await call("pc", "delete", `/checklist-instances/${checklist.id}`).send({ reason: "Not mine" })).status).toBe(403)
        expect((await call("pc", "delete", `/checklist-instances/${audit.id}`).send({ reason: "Filled twice" })).status).toBe(200)
    })
})

describe("the missed list", () => {
    const missedOn = async (day: string, extra: Record<string, unknown>) => {
        const run = await runOf(await create(extra))
        const at = new Date(`${day}T00:00:00.000Z`)
        await db.update(checklistInstances).set({ periodStart: at, periodEnd: new Date(at.getTime() + 86_400_000), periodKey: day }).where(eq(checklistInstances.id, run.id))
        return run
    }
    // Two workdays in one month, far enough back to have closed.
    const [older, newer] = ["2026-09-08", "2026-09-10"]
    const read = async (who: keyof typeof ids, from: string, to: string) => call(who, "get", `/checklist-instances/missed?from=${from}&to=${to}&limit=100`)

    it("shows Admin and PC what nobody filled, by due day, and nothing that was filled", async () => {
        const audit = await missedOn(newer, { scoringMode: "POINTS", recurrence: "WEEKLY" })
        const checklist = await missedOn(older, {})
        const filled = await missedOn(newer, { scoringMode: "POINTS" })
        await db.update(checklistInstanceItems).set({ isDone: true }).where(eq(checklistInstanceItems.instanceId, filled.id))
        await db.update(checklistInstances).set({ verificationStatus: "APPROVED", submittedAt: new Date(`${newer}T06:00:00Z`) }).where(eq(checklistInstances.id, filled.id))

        const { data, meta } = (await read("pc", "2026-09-01", "2026-09-30")).body as { data: { id: string; assigneeNames: string[]; doneItems: number; totalItems: number }[]; meta: { days: { day: string; missed: number }[] } }
        const mine = data.filter((run) => [audit.id, checklist.id, filled.id].includes(run.id))
        expect(mine.map((run) => run.id)).toEqual([audit.id, checklist.id])
        expect(mine[0]).toMatchObject({ scoringMode: "POINTS", assigneeNames: ["worker"], doneItems: 0, totalItems: 3 })
        expect(meta.days.map((d) => d.day)).toEqual([newer, older])
        expect((await read("admin", older, older)).body.meta.days).toEqual([{ day: older, missed: 1 }])
        expect((await read("worker", older, newer)).status).toBe(403)
        expect((await read("admin", "2026-01-01", "2026-09-30")).status).toBe(400)
    })

    it("shows it under one checklist's responses to those who see every store", async () => {
        const run = await missedOn(orgLocalDate(Date.now() - 8 * 86_400_000), { scoringMode: "POINTS", recurrence: "WEEKLY" })
        const path = `/checklist-instances/approvals/checklists/${run.definitionId}?storeId=${storeId}&days=30&status=missed`
        const seen = (await call("pc", "get", path)).body
        expect(seen.meta).toMatchObject({ total: 1, counts: { total: 0, missed: 1 } })
        expect(seen.data.map((r: { id: string }) => r.id)).toEqual([run.id])
        expect((await call("worker", "get", path)).body).toMatchObject({ data: [], meta: { total: 0 } })
    })
})
