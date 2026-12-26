import { and, desc, eq, gte, inArray, or, sql, type SQL } from "drizzle-orm"
import { db } from "../../config/db.js"
import { checklistDefinitions, checklistInstanceReviewers, checklistInstances, stores } from "../../db/schema/index.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { isAdminOrPc } from "../../utils/roles.js"
import { approvalCoverService } from "../approvalCover/approvalCover.service.js"
import { headLooksAfterRunSql } from "./checklistHeadDepartments.js"
import { buildMeta, countInstances, dayStartUtc, hydrateInstances, isHod, notAuditExpr, paginate, parentNotDeletedExpr, pendingApprovalScope } from "./checklistInstanceShared.js"
import { addDays, orgLocalDate } from "./checklistReportRange.js"

export type ApprovalResponseStatus = "pending" | "approved" | "sent_back"

export interface ApprovalCounts {
    total: number
    pending: number
    approved: number
    sentBack: number
}

const RESPONDED = ["PENDING_APPROVAL", "APPROVED", "REJECTED"] as const

/** Every run this person may open because they approve it or look after its people: the same rule as assertCanView. */
const viewScope = async (user: AccessTokenPayload): Promise<SQL | undefined> => {
    const covers = await approvalCoverService.activeCoversFor(user.sub)
    const everyRun = [user, ...covers].some((person) => isAdminOrPc(person.role)) || user.role === "APPROVAL_MANAGER"
    if (everyRun) return undefined
    const reviewerIds = [user.sub, ...covers.map((cover) => cover.id)]
    const headDepartmentIds = [...new Set([user, ...covers].filter(isHod).map((person) => person.departmentId).filter((id): id is string => !!id))]
    return or(
        sql`EXISTS (
            SELECT 1 FROM ${checklistInstanceReviewers} r
            WHERE r.instanceId = ${checklistInstances.id} AND r.userId IN (${sql.join(reviewerIds.map((id) => sql`${id}`), sql`, `)})
        )`,
        ...headDepartmentIds.map((id) => headLooksAfterRunSql(id)),
    )
}

/** The runs sent in over the last `days` days. One still waiting shows however old it is, so it is never lost. */
const scopeOf = async (user: AccessTokenPayload, days: number) => {
    const [mine, visible] = await Promise.all([pendingApprovalScope(user), viewScope(user)])
    const from = dayStartUtc(addDays(orgLocalDate(Date.now()), 1 - days))
    const waiting = and(eq(checklistInstances.verificationStatus, "PENDING_APPROVAL"), mine)!
    const responded = and(
        // An audit finishes on its marks, so only one sent in for approval before that belongs here.
        or(notAuditExpr, waiting),
        inArray(checklistInstances.verificationStatus, [...RESPONDED]),
        parentNotDeletedExpr,
        or(gte(checklistInstances.periodStart, from), gte(checklistInstances.submittedAt, from), waiting),
        visible && or(visible, waiting),
    )
    return { waiting, responded }
}

const countsOf = (waiting: SQL) => ({
    total: sql`COUNT(*)`.mapWith(Number),
    pending: sql`COALESCE(SUM(CASE WHEN ${waiting} THEN 1 ELSE 0 END), 0)`.mapWith(Number),
    approved: sql`COALESCE(SUM(CASE WHEN ${checklistInstances.verificationStatus} = 'APPROVED' THEN 1 ELSE 0 END), 0)`.mapWith(Number),
    sentBack: sql`COALESCE(SUM(CASE WHEN ${checklistInstances.verificationStatus} = 'REJECTED' THEN 1 ELSE 0 END), 0)`.mapWith(Number),
})

/** One entry per checklist and store, with how many responses came in and how many still wait for this person. */
export const approvalBoard = async (user: AccessTokenPayload, { days }: { days: number }) => {
    const { waiting, responded } = await scopeOf(user, days)
    return db.select({
        definitionId: checklistInstances.definitionId,
        storeId: checklistInstances.storeId,
        name: checklistDefinitions.name,
        storeName: stores.name,
        latestDay: sql`MAX(${checklistInstances.periodStart})`.mapWith(checklistInstances.periodStart),
        ...countsOf(waiting),
    })
        .from(checklistInstances)
        .innerJoin(checklistDefinitions, eq(checklistDefinitions.id, checklistInstances.definitionId))
        .innerJoin(stores, eq(stores.id, checklistInstances.storeId))
        .where(responded)
        .groupBy(checklistInstances.definitionId, checklistInstances.storeId, checklistDefinitions.name, stores.name)
}

interface ResponsesQuery {
    storeId: string
    days: number
    status?: ApprovalResponseStatus
    page?: number
    limit?: number
}

/** One checklist's responses at one store, latest date first. The counts always cover every status. */
export const approvalResponses = async (user: AccessTokenPayload, definitionId: string, { storeId, days, status, page, limit }: ResponsesQuery) => {
    const paging = paginate(page, limit)
    const { waiting, responded } = await scopeOf(user, days)
    const all = and(responded, eq(checklistInstances.definitionId, definitionId), eq(checklistInstances.storeId, storeId))
    const byStatus: Record<ApprovalResponseStatus, SQL> = {
        pending: waiting,
        approved: eq(checklistInstances.verificationStatus, "APPROVED"),
        sent_back: eq(checklistInstances.verificationStatus, "REJECTED"),
    }
    const where = status ? and(all, byStatus[status]) : all

    const [[counts], [checklist], total, rows] = await Promise.all([
        db.select(countsOf(waiting)).from(checklistInstances).where(all),
        db.select({ name: checklistDefinitions.name, storeName: stores.name })
            .from(checklistDefinitions)
            .innerJoin(checklistInstances, and(eq(checklistInstances.definitionId, checklistDefinitions.id), all))
            .innerJoin(stores, eq(stores.id, checklistInstances.storeId))
            .limit(1),
        countInstances(where),
        db.select().from(checklistInstances).where(where)
            .orderBy(desc(checklistInstances.periodStart), desc(checklistInstances.submittedAt), desc(checklistInstances.id))
            .limit(paging.limit).offset(paging.offset),
    ])

    const ids = rows.map((row) => row.id)
    const [runs, mine] = await Promise.all([
        hydrateInstances(rows),
        ids.length ? db.select({ id: checklistInstances.id }).from(checklistInstances).where(and(inArray(checklistInstances.id, ids), waiting)) : [],
    ])
    const mineIds = new Set(mine.map((row) => row.id))
    return {
        data: runs.map((run) => ({ ...run, canDecide: mineIds.has(run.id) })),
        meta: { ...buildMeta(paging, total), checklist: checklist ?? null, counts: counts satisfies ApprovalCounts | undefined },
    }
}
