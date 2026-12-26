import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createId } from "@paralleldrive/cuid2"
import { eq, inArray } from "drizzle-orm"
import { db } from "../../config/db.js"
import { auditLogs, departments, notifications, stores, users, type Role } from "../../db/schema/core.js"
import { checklistDefinitions } from "../../db/schema/checklistDefinition.js"
import { checklistInstanceAssignees, checklistInstanceItems, checklistInstances } from "../../db/schema/checklistInstance.js"
import { tickets } from "../../db/schema/ticket.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { bootApp, createTestUsers, removeTestUsers } from "../../test/integrationHarness.js"
import { verify } from "../checklistInstances/checklistInstanceActions.js"
import { getById, pendingApprovalPreview } from "../checklistInstances/checklistInstanceQueries.js"
import { headDepartmentIdsOf, headLooksAfterRunSql } from "../checklistInstances/checklistHeadDepartments.js"
import { firstApprovalStage } from "../checklistInstances/checklistApprovalStage.js"
import { checklistReportService as monthlyReports } from "../checklistInstances/checklistReport.service.js"
import { periodDepartmentScores } from "../checklistInstances/checklistInstanceReports.js"
import { scoreExplorerService } from "../scores/scoreExplorer.service.js"
import { scoreService } from "../scores/score.service.js"
import { userService } from "../users/user.service.js"
import { departmentService } from "./department.service.js"

const tag = createId().slice(0, 8)
const [rohru, solan] = [{ id: createId(), name: `Rohru ${tag}` }, { id: createId(), name: `Solan ${tag}` }]
const definitionId = createId()
const [solanRun, rohruRun, cashRun] = [createId(), createId(), createId()]
const ticketIds = [createId(), createId()]
const DAY = "2025-03-04"
const PEOPLE: Role[] = ["ADMIN", "MANAGER", "USER", "USER", "MANAGER", "USER"]
const made: string[] = []
const ids: string[] = []
let main: { id: string; name: string }
let branch: { id: string; name: string }
let cash: { id: string; name: string }
const asUser = (index: number, role: Role, departmentId?: string): AccessTokenPayload => ({ sub: ids[index]!, role, departmentId })
const admin = () => asUser(0, "ADMIN")
const solanHead = () => asUser(1, "MANAGER", main.id)
const otherHead = () => asUser(4, "MANAGER", createId())

const make = async (name: string, storeId: string, parentId?: string) => {
    const department = await departmentService.create({ name, storeId, parentId }, ids[0]!)
    made.push(department.id)
    return department
}

const addRun = async (id: string, userId: string, storeId: string, { done = true, isCritical = false } = {}) => {
    const answeredAt = new Date(`${DAY}T08:00:00Z`)
    await db.insert(checklistInstances).values({
        id, definitionId, title: "Cash count", recurrence: "DAILY", storeId, periodKey: id, scopeKey: id, isCritical,
        periodStart: new Date(`${DAY}T00:00:00Z`), periodEnd: new Date("2025-03-05T00:00:00Z"),
        verificationStatus: done ? "PENDING_APPROVAL" : "NOT_SUBMITTED", approvalStage: done ? "HOD" : null, submittedAt: done ? answeredAt : null,
    })
    await db.insert(checklistInstanceAssignees).values({ instanceId: id, userId })
    await db.insert(checklistInstanceItems).values({
        instanceId: id, label: "Counted?", itemType: "YES_NO", acceptableAnswers: ["YES"],
        ...(done ? { isDone: true, completedAt: answeredAt, completedBy: userId, booleanAnswer: "YES" as const } : {}),
    })
}

beforeAll(async () => {
    await bootApp()
    for (const role of PEOPLE) ids.push(...(await createTestUsers([role])).map((u) => u.id))
    await db.insert(stores).values([rohru, solan])
    main = await make("Accounts", solan.id)
    branch = await make("Accounts", rohru.id)
    cash = await make("Cash", rohru.id, branch.id)
    for (const [index, departmentId] of [[1, main.id], [2, main.id], [3, branch.id], [5, cash.id]] as const) {
        await db.update(users).set({ departmentId }).where(eq(users.id, ids[index]!))
    }
    await db.insert(checklistDefinitions).values({ id: definitionId, name: "Cash count", recurrence: "DAILY", startDate: new Date("2025-03-01T00:00:00Z"), createdBy: ids[0]! })
    await addRun(solanRun, ids[2]!, solan.id, { done: false })
    await addRun(rohruRun, ids[3]!, rohru.id)
    await addRun(cashRun, ids[5]!, rohru.id, { isCritical: true })
    await db.insert(tickets).values([[2, main.id, solan.id], [3, branch.id, rohru.id]].map(([index, departmentId, storeId], i) => ({
        id: ticketIds[i]!, title: "Tally the book", description: "Tally", userId: ids[0]!, assigneeId: ids[index as number]!,
        departmentId: departmentId as string, storeId: storeId as string, status: "OPEN" as const, tatDueAt: new Date(`${DAY}T10:00:00Z`),
    })))
})

afterAll(async () => {
    await db.delete(tickets).where(inArray(tickets.id, ticketIds))
    await db.delete(notifications).where(inArray(notifications.recipientId, ids))
    await db.delete(auditLogs).where(inArray(auditLogs.entityId, [...made, solanRun, rohruRun, cashRun]))
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, ids))
    await db.delete(checklistDefinitions).where(eq(checklistDefinitions.id, definitionId))
    await removeTestUsers(ids)
    await db.update(departments).set({ parentId: null, reportsToId: null }).where(inArray(departments.id, made))
    await db.delete(departments).where(inArray(departments.id, made))
    await db.delete(stores).where(inArray(stores.id, [rohru.id, solan.id]))
})

const runsFor = async (departmentId: string) =>
    (await db.select({ id: checklistInstances.id }).from(checklistInstances).where(headLooksAfterRunSql(departmentId))).map((r) => r.id).sort()

describe("a department that reports to one in another store", () => {
    it("stands on its own until it is linked", async () => {
        expect(await runsFor(main.id)).toEqual([solanRun])
        expect(await firstApprovalStage(rohruRun, [ids[3]!], await headDepartmentIdsOf({ isCritical: false }, [ids[3]!]))).toBe("PC")
        const { departments: rows } = await scoreService.collect(admin(), DAY, DAY, true)
        expect(rows.filter((r) => made.includes(r.id)).map((r) => r.id).sort()).toEqual([main.id, branch.id, cash.id].sort())
    })

    it("allows one level, between main departments, and keeps the link safe", async () => {
        const link = (id: string, reportsToId: string | null) => departmentService.update(id, { reportsToId }, ids[0]!)
        await expect(link(branch.id, branch.id)).rejects.toThrow("report to itself")
        await expect(link(main.id, cash.id)).rejects.toThrow("is a sub-department")
        expect(await link(branch.id, main.id)).toMatchObject({ reportsToId: main.id, name: `Accounts · ${rohru.name}`, storeId: rohru.id })
        expect((await departmentService.update(branch.id, { headOptional: true }, ids[0]!)).reportsToId).toBe(main.id)
        expect(await link(cash.id, main.id)).toMatchObject({ reportsToId: null })

        const theog = await make("Audit", rohru.id)
        await expect(link(theog.id, branch.id)).rejects.toThrow("reports to another department itself")
        await expect(link(main.id, theog.id)).rejects.toThrow(`Accounts · ${rohru.name} reports to Accounts`)
        await expect(departmentService.update(main.id, { isActive: false }, ids[0]!)).rejects.toThrow("Change that first")
        await expect(departmentService.remove(main.id, ids[0]!)).rejects.toThrow("1 department that reports to it")
    })

    it("brings its checklists to the head it reports to, critical ones of its sub-departments too", async () => {
        expect(await runsFor(main.id)).toEqual([solanRun, rohruRun, cashRun].sort())
        const rohruHeads = await headDepartmentIdsOf({ isCritical: false }, [ids[3]!])
        expect(rohruHeads).toEqual(new Set([branch.id, main.id]))
        expect(await headDepartmentIdsOf({ isCritical: true }, [ids[5]!])).toEqual(new Set([cash.id, branch.id, main.id]))
        expect(await headDepartmentIdsOf({ isCritical: false }, [ids[5]!])).toEqual(new Set([cash.id]))
        expect(await firstApprovalStage(rohruRun, [ids[3]!], rohruHeads)).toBe("HOD")

        const waiting = await pendingApprovalPreview(solanHead())
        expect(waiting.meta.total).toBe(2)
        await expect(getById(rohruRun, otherHead())).rejects.toThrow()
        expect((await getById(rohruRun, solanHead())).id).toBe(rohruRun)
        await expect(verify(rohruRun, { action: "APPROVE" }, otherHead())).rejects.toThrow()
        await verify(rohruRun, { action: "APPROVE" }, solanHead())
        const [after] = await db.select({ stage: checklistInstances.approvalStage }).from(checklistInstances).where(eq(checklistInstances.id, rohruRun))
        expect(after!.stage).toBe("PC")
    })

    it("lets that head see its people by name", async () => {
        const seen = await userService.listAssignable(solanHead())
        expect(seen.map((u) => u.id)).toEqual(expect.arrayContaining([ids[2], ids[3]]))
        const byWorker = await userService.listAssignable(asUser(2, "USER", main.id))
        expect(byWorker.map((u) => u.id)).not.toContain(ids[3])
    })

    it("counts its score in that department once, while its people keep their own department", async () => {
        const all = await scoreService.collect(admin(), DAY, DAY, true)
        const row = all.departments.find((r) => r.id === main.id)!
        expect(all.departments.some((r) => r.id === branch.id)).toBe(false)
        expect(row).toMatchObject({ name: main.name, checklist: { due: 2 }, ticket: { due: 2 } })
        expect(all.people.find((p) => p.id === ids[3])).toMatchObject({ department: branch.name, departmentId: branch.id })

        const team = await scoreService.collect(solanHead(), DAY, DAY, false)
        expect(team.departments.map((r) => r.id)).toEqual([main.id])
        expect(team.total).toMatchObject({ checklist: { due: 2 }, ticket: { due: 2 }, overall: row.overall })
        expect(team.people.map((p) => p.department).sort()).toEqual([branch.name, main.name].sort())
        expect(await scoreService.forScope(admin(), "department", main.id, DAY, DAY)).toMatchObject({ overall: row.overall, totalDue: 4 })
        expect(await scoreService.forScope(solanHead(), "person", ids[3]!, DAY, DAY)).toMatchObject({ totalDue: 2 })
        await expect(scoreService.forScope(otherHead(), "person", ids[3]!, DAY, DAY)).rejects.toThrow()
    })

    it("shows a head their own department only, never another one to compare", async () => {
        const explore = (viewer: AccessTokenPayload, parentId?: string) => scoreExplorerService.explorer(viewer, { from: DAY, to: DAY, view: parentId ? "person" : "department", parentId })
        for (const role of ["MANAGER", "SENIOR"] as const) {
            const viewer = asUser(1, role, main.id)
            const { rows, total } = await explore(viewer)
            expect(rows.map((r) => r.id)).toEqual([main.id])
            expect(total.totalDue).toBe(4)
            expect((await scoreService.forScope(viewer, "department", main.id, DAY, DAY)).totalDue).toBe(4)
            await expect(scoreService.forScope(viewer, "department", cash.id, DAY, DAY)).rejects.toThrow()
            await expect(explore(viewer, cash.id)).rejects.toThrow()
        }
        expect((await explore(otherHead())).rows).toEqual([])
        expect((await explore(admin())).rows.map((r) => r.id)).toEqual(expect.arrayContaining([main.id, cash.id]))
    })

    it("still shows its own work when it or its store is picked", async () => {
        const own = await scoreService.collect(admin(), DAY, DAY, true, { departmentId: branch.id })
        expect(own.departments).toMatchObject([{ id: branch.id, name: branch.name, checklist: { due: 1 }, ticket: { due: 1 } }])
        const store = await scoreService.collect(admin(), DAY, DAY, true, { storeId: rohru.id })
        expect(store.departments.map((r) => r.id).sort()).toEqual([branch.id, cash.id].sort())
    })

    it("folds the checklist reports the same way", async () => {
        const period = await periodDepartmentScores(admin(), DAY, DAY)
        expect(period.some((r) => r.departmentId === branch.id)).toBe(false)
        expect(period.find((r) => r.departmentId === main.id)).toMatchObject({ due: 2, completed: 1 })
        const monthly = async (scope: { departmentId?: string; storeId?: string }) =>
            (await monthlyReports.departmentMonthlyReport(scope, { from: DAY, to: DAY })).filter((r) => made.includes(r.departmentId)).map((r) => [r.departmentId, r.dueRuns])
        expect(new Map(await monthly({}) as [string, number][])).toEqual(new Map([[main.id, 2], [cash.id, 1]]))
        expect(await monthly({ departmentId: main.id })).toEqual([[main.id, 2]])
        expect(await monthly({ departmentId: branch.id })).toEqual([[branch.id, 1]])
        expect(new Map(await monthly({ storeId: rohru.id }) as [string, number][])).toEqual(new Map([[branch.id, 1], [cash.id, 1]]))
    })
})
